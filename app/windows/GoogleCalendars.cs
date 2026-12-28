using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;

namespace WarmModern
{
    internal sealed class CalendarAccount : GoogleGrant
    {
        public string name { get; set; }
        public string issue { get; set; }
        public bool editAccess { get; set; }
        public Dictionary<string, string> recipients { get; set; }
        // One entry holds every private calendar link. It has no Google sign-in.
        public bool link { get; set; }
        public List<CalendarSource> calendars { get; set; }
    }

    internal sealed class CalendarSource
    {
        public string key { get; set; }
        public string id { get; set; }
        public string name { get; set; }
        public string role { get; set; }
        public bool primary { get; set; }
        public string issue { get; set; }
        public bool selected { get; set; }
        public bool familyDefault { get; set; }
        public bool allowEdits { get; set; }
        public string personId { get; set; }
        public string[] memberIds { get; set; }
        public string lastSync { get; set; }
        public List<GoogleEvent> events { get; set; }
        // Only for a calendar link. The address is a secret.
        public string address { get; set; }
        public string feed { get; set; }
        // Event ID to family member IDs. An empty list explicitly means
        // Everyone. No entry means match the title at display time.
        public Dictionary<string, string[]> labels { get; set; }
    }

    internal sealed partial class GoogleService
    {
        const string CalendarApi = "https://www.googleapis.com/calendar/v3/";
        const string ListScope = Scope + "calendar.calendarlist.readonly";
        const string EventScope = Scope + "calendar.events";

        sealed class CalendarListPage
        {
            public string nextPageToken { get; set; }
            public List<Entry> items { get; set; }
            public sealed class Entry
            {
                public string id { get; set; }
                public string summary { get; set; }
                public string summaryOverride { get; set; }
                public string accessRole { get; set; }
                public bool primary { get; set; }
                public string backgroundColor { get; set; }
                public string etag { get; set; }
            }
        }

        static string Key() { return Guid.NewGuid().ToString("N"); }

        List<CalendarSource> ListCalendars(string token, CancellationToken cancel,
            List<CalendarListPage.Entry> colors = null)
        {
            string next = null;
            var seen = new HashSet<string>();
            var calendars = new List<CalendarSource>();
            do
            {
                string url = CalendarApi + "users/me/calendarList?maxResults=250&minAccessRole=reader&showHidden=true" +
                    "&fields=" + Q(colors == null ? "nextPageToken,items(id,primary,summary,summaryOverride,accessRole)" :
                        "nextPageToken,items(id,primary,accessRole,backgroundColor,etag)") +
                    (next == null ? "" : "&pageToken=" + Q(next));
                var page = Decode<CalendarListPage>(Send("GET", url, token, null, cancel));
                if (page.items == null || !seen.Add(next) || seen.Count > 20)
                    throw new GoogleFailure(0, "Google returned an incomplete calendar list. Try again.");
                foreach (var item in page.items)
                {
                    if (item == null || String.IsNullOrWhiteSpace(item.id) || String.IsNullOrWhiteSpace(item.accessRole))
                        throw new GoogleFailure(0, "Google returned an incomplete calendar list. Try again.");
                    if (!CanEdit(item.accessRole) && item.accessRole != "reader") continue;
                    if (colors != null) { colors.Add(item); continue; }
                    calendars.Add(new CalendarSource {
                        key = Key(), id = item.id, role = item.accessRole, primary = item.primary,
                        name = item.summaryOverride ?? item.summary ?? item.id
                    });
                }
                next = page.nextPageToken;
            } while (!String.IsNullOrEmpty(next));
            return calendars.OrderByDescending(c => c.primary).ThenBy(c => c.name).ToList();
        }

        sealed class AccessGrant
        {
            public string Token;
            public DateTime Expiry;
        }
        readonly Dictionary<string,AccessGrant> access = new Dictionary<string,AccessGrant>();

        string Remember(GoogleGrant account, Tokens grant)
        {
            access[account.key] = new AccessGrant {
                Token = grant.access_token, Expiry = DateTime.UtcNow.AddSeconds(Math.Min(grant.expires_in, 3600) - 60)
            };
            return grant.access_token;
        }

        string Access(GoogleData data, GoogleGrant account, CancellationToken cancel)
        {
            AccessGrant currentGrant;
            if (access.TryGetValue(account.key, out currentGrant) && currentGrant.Expiry > DateTime.UtcNow)
                return currentGrant.Token;
            var tokens = Exchange(account.webClient ?? Desktop(data), new Dictionary<string,string> {
                {"grant_type", "refresh_token"}, {"refresh_token", account.refreshToken}
            }, cancel);
            if (!String.IsNullOrEmpty(tokens.refresh_token)) account.refreshToken = tokens.refresh_token;
            return Remember(account, tokens);
        }

        T Authorized<T>(GoogleData data, GoogleGrant account, CancellationToken cancel, Func<string, T> request)
        {
            var token = Access(data, account, cancel);
            try { return request(token); }
            catch (GoogleFailure ex)
            {
                // Retry only an explicit rejection of the access token. A
                // transport failure on a write may already have taken effect.
                if (ex.Status != 401) throw;
                access.Remove(account.key);
                return request(Access(data, account, cancel));
            }
        }

        void Connect(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var existing = data.accounts.FirstOrDefault(a => a.key == command.key);
            if (command.key != null && existing == null) throw new InvalidDataException("Account no longer available.");
            if (existing != null && existing.webClient != null)
                throw new InvalidDataException("Reconnect this account from the phone.");
            bool editAccess = existing == null ? command.editable : existing.editAccess;
            string eventsScope = editAccess ? EventScope : EventScope + ".readonly";
            var grant = SignIn(Desktop(data), ListScope + " " + eventsScope, cancel);
            var scopes = (grant.scope ?? "").Split(' ');
            if (!scopes.Contains(ListScope) || (!scopes.Contains(EventScope) && !scopes.Contains(EventScope + ".readonly")))
                throw new GoogleFailure(403, "Allow Google to show the calendar list and events, then connect again.");
            if (String.IsNullOrWhiteSpace(grant.refresh_token))
                throw new GoogleFailure(401, "Google did not grant background access. Reconnect to refresh your calendars.");
            var choices = ListCalendars(grant.access_token, cancel);
            var primary = choices.FirstOrDefault(c => c.primary);
            if (primary == null) throw new GoogleFailure(0, "No primary Google calendar was available. Check your account.");
            if (existing != null)
            {
                if (existing.name != primary.id)
                    throw new InvalidDataException("Choose the same Google account you connected before.");
                existing.refreshToken = grant.refresh_token;
                existing.editAccess = editAccess && scopes.Contains(EventScope);
                Remember(existing, grant);
                Refresh(data, cancel);
                return;
            }
            if (data.accounts.Any(a => a.name == primary.id))
                throw new GoogleFailure(0, "This account is already connected.");
            data.accounts.Add(new CalendarAccount {
                key = Key(), name = primary.id, refreshToken = grant.refresh_token,
                editAccess = editAccess && scopes.Contains(EventScope), calendars = choices
            });
            Save(data);
            Remember(data.accounts.Last(), grant);
        }

        void Hide(GoogleData data, string key)
        {
            var source = data.accounts.SelectMany(a => a.calendars).FirstOrDefault(c => c.key == key);
            if (source == null) return;
            var links = data.accounts.FirstOrDefault(a => a.link && a.calendars.Contains(source));
            if (links != null)
            {
                RemoveLink(data, links, source);
                Save(data);
                return;
            }
            ForgetEvents(source);
            source.selected = false;
            source.familyDefault = false;
            source.personId = null;
            source.memberIds = null;
            source.issue = null;
            Save(data);
        }

        void ForgetGrant(CalendarAccount account, string reason)
        {
            account.issue = reason;
            access.Remove(account.key);
            foreach (var source in account.calendars) ForgetEvents(source);
        }

        static void ForgetEvents(CalendarSource source)
        {
            source.events = null;
            source.feed = null;
            source.labels = null;
            source.lastSync = null;
            source.allowEdits = false;
        }

        // Reconcile by stable calendar ID. A complete remote list is authoritative
        // on removals and access downgrades. A network failure is not a removal.
        void Refresh(GoogleData data, CancellationToken cancel)
        {
            foreach (var account in data.accounts)
            {
                cancel.ThrowIfCancellationRequested();
                if (account.link) { RefreshLinks(account, cancel); continue; }
                try
                {
                    var choices = Authorized(data, account, cancel, token => ListCalendars(token, cancel));
                    if (!choices.Any(c => c.primary && c.id == account.name))
                        throw new GoogleFailure(401, "Sign in to this Google account again.");
                    // A phone grant authorizes a specific set for display. A subsequent
                    // refresh must never expose new or unselected calendar names.
                    if (account.webClient != null)
                        choices.RemoveAll(c => !account.calendars.Any(old => old.id == c.id));
                    for (int i = 0; i < choices.Count; i++)
                    {
                        var choice = choices[i];
                        var previous = account.calendars.FirstOrDefault(c => c.id == choice.id);
                        if (previous == null) continue;
                        previous.name = choice.name;
                        previous.role = choice.role;
                        if (!account.editAccess || !CanEdit(choice.role)) previous.allowEdits = false;
                        choices[i] = previous;
                    }
                    account.calendars = choices;
                    account.issue = null;
                    foreach (var source in account.calendars.Where(c => c.selected))
                    {
                        try { Authorized(data, account, cancel, token => Download(source, token, cancel)); }
                        catch (GoogleFailure ex)
                        {
                            if (ex.Status == 401) throw;
                            if (ex.Status == 403 || ex.Status == 404 || ex.Status == 410) ForgetEvents(source);
                            source.issue = ex.Message;
                        }
                    }
                }
                catch (GoogleFailure ex)
                {
                    if (ex.Status == 401 || ex.Status == 403) ForgetGrant(account, ex.Message);
                    else account.issue = ex.Message;
                }
            }
            if (data.accounts.Count > 0) Save(data);
        }

        object Connections(GoogleData data, string changeError = null, string warning = null, object calendarAccess = null)
        {
            var selected = new HashSet<string>(data.accounts.SelectMany(a => a.calendars).Where(c => c.selected).Select(c => c.id));
            return new {
                changeError, warning, calendarAccess, photos = data.photos,
                colorAccounts = data.colorAccounts.Select(a => new {
                    a.key, a.name, a.lastSync, a.matched, a.issue, a.reconnect
                }).ToArray(),
                configured = Desktop(data) != null, included = included != null, ownClient = data.client != null,
                driveKey = data.drive == null ? null : data.drive.key,
                driveFromPhone = data.drive != null && data.drive.webClient != null,
                shoppingSheet = data.drive == null ? null : data.drive.shoppingSheet,
                personal = data.drive == null ? null : data.drive.personal.Select(p => new { p.sheet, p.member, p.meals, p.code }).ToArray(),
                accounts = data.accounts.Select(a => new {
                    a.key, a.name, a.editAccess, a.issue, a.recipients, fromPhone = a.webClient != null, a.link,
                    calendars = a.calendars.Select(c => new {
                        c.key, c.name, c.role, c.primary, c.selected, c.familyDefault, memberIds = CalendarMembers(c), editPreference = c.allowEdits,
                        moveTargets = MoveTargets(data, a, c),
                        allowEdits = c.allowEdits && a.issue == null && c.issue == null,
                        issue = c.issue ?? a.issue, c.lastSync, c.events, c.feed, c.labels, elsewhere = !c.selected && selected.Contains(c.id)
                    }).ToArray()
                }).ToArray()
            };
        }
    }
}

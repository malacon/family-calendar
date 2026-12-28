using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace WarmModern
{
    internal sealed partial class GoogleService
    {
        // Setup is a separate online grant, never a replacement for the
        // account's normal refresh token. Only one setup dialog can be open.
        AccessGrant setupGrant;
        string setupSession, setupAccount, setupScope;

        CalendarAccount SetupAccount(GoogleData data, GoogleCommand command)
        {
            var account = data.accounts.FirstOrDefault(a => a.key == command.key);
            if (account == null || account.link || account.webClient != null || account.issue != null ||
                String.IsNullOrEmpty(command.session))
                throw new InvalidDataException("Connect the Google account on this display first.");
            return account;
        }

        string SetupToken(GoogleData data, CalendarAccount account, string session, string scope,
            CancellationToken cancel, string newCalendar = null)
        {
            var grant = setupGrant;
            if (grant == null || grant.Expiry <= DateTime.UtcNow || setupSession != session ||
                setupAccount != account.key || setupScope != scope)
            {
                var consent = SignIn(Desktop(data), ListScope + " " + scope, cancel, false);
                var scopes = (consent.scope ?? "").Split(' ');
                if (!scopes.Contains(ListScope) || !scopes.Contains(scope))
                    throw new InvalidDataException("Allow both requested permissions to continue setup.");
                grant = new AccessGrant {
                    Token = consent.access_token, Expiry = DateTime.UtcNow.AddSeconds(Math.Min(600, consent.expires_in - 60))
                };
            }
            else if (newCalendar == null) return grant.Token;
            // A previous creation may have reached Google even if its reply
            // never arrived here. Check the live list before every insert.
            var calendars = ListCalendars(grant.Token, cancel);
            if (!calendars.Any(c => c.primary && c.id == account.name))
                throw new InvalidDataException("Choose the same Google account you connected on this display.");
            if (newCalendar != null && calendars.Concat(account.calendars).Any(c =>
                String.Equals(newCalendar, c.name, StringComparison.OrdinalIgnoreCase)))
                throw new InvalidDataException("A calendar already has that name. Refresh Google calendars and choose it, or use a different name.");
            setupAccount = account.key;
            setupSession = session;
            setupScope = scope;
            setupGrant = grant;
            return grant.Token;
        }

        StringContent CalendarJson(object value)
        {
            return new StringContent(json.Serialize(value), Encoding.UTF8, "application/json");
        }

        sealed class Rule
        {
            public string id { get; set; }
            public string etag { get; set; }
            public string role { get; set; }
            public Recipient scope { get; set; }
        }
        sealed class Recipient
        {
            public string type { get; set; }
            public string value { get; set; }
        }
        sealed class RulesPage
        {
            public string nextPageToken { get; set; }
            public Rule[] items { get; set; }
        }

        // Only direct user rules are editable. Never infer a rule ID from an
        // email or treat a missing page as permission to insert a new rule.
        Rule DirectRule(string url, string email, string token, CancellationToken cancel)
        {
            var seen = new HashSet<string>();
            string next = null;
            do
            {
                var failed = new InvalidDataException("Google returned incomplete sharing details. Check access again.");
                if (!seen.Add(next) || seen.Count > 20) throw failed;
                string query = "?maxResults=250&fields=" + Q("nextPageToken,items(id,etag,role,scope(type,value))") +
                    (next == null ? "" : "&pageToken=" + Q(next));
                var page = Decode<RulesPage>(Send("GET", url + query, token, null, cancel));
                if (page.items == null) throw failed;
                foreach (var rule in page.items)
                {
                    if (rule == null || rule.scope == null || String.IsNullOrEmpty(rule.scope.type)) throw failed;
                    if (rule.scope.type != "user") continue;
                    if (String.IsNullOrEmpty(rule.scope.value)) throw failed;
                    if (!String.Equals(rule.scope.value, email, StringComparison.OrdinalIgnoreCase)) continue;
                    if (String.IsNullOrEmpty(rule.id) || String.IsNullOrEmpty(rule.etag) || String.IsNullOrEmpty(rule.role)) throw failed;
                    return rule;
                }
                next = page.nextPageToken;
            } while (!String.IsNullOrEmpty(next));
            return null;
        }

        object CalendarAccess(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var account = SetupAccount(data, command);
            var person = CheckedMembers(new[] { command.personId })[0];
            string email = (command.email ?? "").Trim();
            if (email.Length > 254 || !Regex.IsMatch(email, @"\A[^\s@,;<>]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\z"))
                throw new InvalidDataException("Enter one Google email address.");
            var calendars = account.calendars.Where(c => c.selected && c.familyDefault && !c.primary &&
                c.role == "owner" && c.issue == null && (command.sourceKey == null || command.sourceKey == c.key)).ToList();
            if (calendars.Count == 0 || (command.sourceKey == null) != (command.role == null))
                throw new InvalidDataException("Choose a family calendar that you manage.");
            bool self = String.Equals(account.name, email, StringComparison.OrdinalIgnoreCase);
            var token = SetupToken(data, account, command.session, Scope + "calendar.acls", cancel);
            var results = new List<object>();
            foreach (var source in calendars)
            {
                var url = CalendarApi + "calendars/" + Q(source.id) + "/acl";
                var rule = DirectRule(url, email, token, cancel);
                if (command.role != null)
                {
                    if (self || (rule != null && rule.role != "reader" && rule.role != "writer") ||
                        (rule == null ? null : rule.etag) != command.version)
                        throw new InvalidDataException("Sharing changed or is managed at Google. Check access again.");
                    if (rule != null) url += "/" + Q(rule.id);
                    if (command.role == "none" && rule != null)
                    {
                        Send("DELETE", url, token, null, cancel, rule.etag);
                        rule = null;
                    }
                    else if (command.role == "reader" || command.role == "writer")
                    {
                        var body = CalendarJson(new { command.role, scope = new { type = "user", value = email } });
                        rule = Decode<Rule>(Send(rule == null ? "POST" : "PUT", url + "?sendNotifications=true",
                            token, body, cancel, rule == null ? null : rule.etag));
                        if (rule.role != command.role || rule.scope == null || rule.scope.type != "user" ||
                            !String.Equals(rule.scope.value, email, StringComparison.OrdinalIgnoreCase) ||
                            String.IsNullOrEmpty(rule.etag))
                            throw new InvalidDataException("Check sharing in Google Calendar before making another change.");
                    }
                    else throw new InvalidDataException("Choose a sharing permission.");
                }
                results.Add(new { source.key, role = self ? "owner" : rule == null ? "none" : rule.role,
                    version = rule == null ? null : rule.etag });
            }
            if (command.role == null)
            {
                if (account.recipients == null) account.recipients = new Dictionary<string, string>();
                account.recipients[person] = email;
                Save(data);
            }
            return Connections(data, calendarAccess: results);
        }

        void CreateCalendar(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var account = SetupAccount(data, command);
            var ids = CheckedMembers(command.memberIds);
            var name = (command.name ?? "").Trim();
            if (name.Length == 0 || name.Length > 80 || ids.Length > 1 ||
                String.IsNullOrEmpty(command.timeZone) || command.timeZone.Length > 128)
                throw new InvalidDataException("Check the calendar name, person and time zone.");
            var token = SetupToken(data, account, command.session, Scope + "calendar.app.created", cancel, name);
            CalendarListPage.Entry result;
            try
            {
                result = Decode<CalendarListPage.Entry>(Send("POST", CalendarApi + "calendars", token,
                    CalendarJson(new { summary = name, command.timeZone }), cancel));
                if (String.IsNullOrWhiteSpace(result.id)) throw new GoogleFailure(0, "Missing calendar ID.");
            }
            catch (OperationCanceledException)
            {
                throw new InvalidDataException("Google may have created the calendar. Refresh Google calendars before trying again.");
            }
            catch (GoogleFailure ex)
            {
                setupGrant = null;
                if (ex.Status != 0 && ex.Status < 500) throw;
                throw new InvalidDataException("Google may have created the calendar. Refresh Google calendars before trying again.");
            }
            var source = new CalendarSource {
                key = Key(), id = result.id, name = result.summary ?? name, role = "owner",
                selected = true, allowEdits = command.editable && account.editAccess
            };
            SetCalendarMembers(source, ids);
            SetFamilyDefault(data, source, true);
            account.calendars.Add(source);
            // A confirmed creation must survive a failed first download.
            source.issue = "Calendar created. Refresh to download its events.";
            try
            {
                Save(data);
                try { Authorized(data, account, cancel, t => Download(source, t, cancel)); }
                catch (GoogleFailure ex) { source.issue = ex.Message; return; }
                catch (OperationCanceledException) { return; }
                Save(data);
            }
            catch (InvalidDataException)
            {
                throw new InvalidDataException("Google created the calendar, but Windows could not save setup. Check disk space, refresh and choose the existing calendar.");
            }
        }
    }
}

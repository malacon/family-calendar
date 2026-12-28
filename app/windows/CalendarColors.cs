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
    // An independent grant lets someone match colors without sharing their events.
    internal sealed class ColorAccount : GoogleGrant
    {
        public string name { get; set; }
        public string lastSync { get; set; }
        public Dictionary<string,string> matched { get; set; }
        public string issue { get; set; }
        public bool reconnect { get; set; }
    }

    internal sealed partial class GoogleService
    {
        const string ColorScope = Scope + "calendar.calendarlist";

        List<CalendarListPage.Entry> ReadColors(string token, string email, CancellationToken cancel)
        {
            var entries = new List<CalendarListPage.Entry>();
            ListCalendars(token, cancel, entries);
            if (!entries.Any(e => e.primary && String.Equals(e.id, email, StringComparison.OrdinalIgnoreCase)))
                throw new GoogleFailure(401, "Choose the same Google account as the email shown.");
            return entries;
        }

        static string ColorEmail(GoogleCommand command)
        {
            var email = (command.email ?? "").Trim();
            if (email.Length > 254 || !Regex.IsMatch(email, @"\A[^\s@]+@[^\s@]+\z"))
                throw new InvalidDataException("Enter the Google email used on the phone.");
            return email;
        }

        void ConnectColors(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var email = ColorEmail(command);
            var consent = SignIn(Desktop(data), ColorScope, cancel);
            if (!(consent.scope ?? "").Split(' ').Contains(ColorScope) || String.IsNullOrEmpty(consent.refresh_token))
                throw new InvalidDataException("Allow calendar list access for automatic color syncing.");
            var entries = ReadColors(consent.access_token, email, cancel);
            var account = SaveColorAccount(data, entries.First(e => e.primary).id, consent, null);
            ApplyColors(data, account, command.colors, entries, cancel);
            Save(data);
        }

        ColorAccount SaveColorAccount(GoogleData data, string name, Tokens consent, GoogleClient webClient)
        {
            var account = data.colorAccounts.FirstOrDefault(a => a.name == name);
            if (account == null)
            {
                account = new ColorAccount { key = Key(), name = name };
                data.colorAccounts.Add(account);
            }
            account.refreshToken = consent.refresh_token;
            account.webClient = webClient;
            account.reconnect = false;
            Save(data);
            Remember(account, consent);
            return account;
        }

        void SyncColors(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            foreach (var account in data.colorAccounts.Where(a => !a.reconnect))
                ApplyColors(data, account, command.colors, null, cancel);
            if (data.colorAccounts.Count > 0) Save(data);
        }

        void ApplyColors(GoogleData data, ColorAccount account, Dictionary<string,string> colors,
            List<CalendarListPage.Entry> entries, CancellationToken cancel)
        {
            var matched = new Dictionary<string,string>();
            account.issue = null;
            account.lastSync = null;
            try
            {
                if (entries == null)
                    entries = Authorized(data, account, cancel, token => ReadColors(token, account.name, cancel));
                foreach (var source in data.accounts.Where(a => !a.link).SelectMany(a => a.calendars.Where(c => c.selected)))
                {
                    var members = CalendarMembers(source);
                    if (members.Length > 1 || !(source.familyDefault || (source.primary && members.Length == 1))) continue;
                    string color;
                    if (colors == null || !colors.TryGetValue(source.key, out color) ||
                        !Regex.IsMatch(color ?? "", @"\A#[0-9a-fA-F]{6}\z")) continue;
                    // A shared calendar may be listed through a different Google account.
                    // Never subscribe the viewer or change an unrelated calendar by name.
                    var entry = entries.FirstOrDefault(e => e.id == source.id);
                    if (entry == null) continue;
                    if (!String.Equals(color, entry.backgroundColor, StringComparison.OrdinalIgnoreCase))
                    {
                        var url = CalendarApi + "users/me/calendarList/" + Q(entry.id) +
                            "?colorRgbFormat=true&fields=id,backgroundColor";
                        var body = json.Serialize(new { backgroundColor = color });
                        try
                        {
                            var updated = Decode<CalendarListPage.Entry>(Authorized(data, account, cancel, token =>
                                Send("PATCH", url, token, new StringContent(body, Encoding.UTF8, "application/json"), cancel, entry.etag)));
                            if (updated.id != entry.id || !String.Equals(updated.backgroundColor, color, StringComparison.OrdinalIgnoreCase))
                                throw new GoogleFailure(0, "Google did not confirm the color.");
                        }
                        catch (GoogleFailure ex)
                        {
                            if (ex.Status != 403 && ex.Status != 404 && ex.Status != 412) throw;
                            account.issue = "Some colors could not be updated. Check access and sync again.";
                            continue;
                        }
                    }
                    matched[source.key] = color;
                }
                account.lastSync = DateTime.UtcNow.ToString("o");
            }
            catch (GoogleFailure ex)
            {
                account.reconnect = ex.Status == 401 || ex.Status == 403;
                account.issue = account.reconnect ? "Sign in again to sync colors." : "Could not finish syncing. Will retry on refresh.";
                if (account.reconnect) access.Remove(account.key);
            }
            account.matched = matched;
        }
    }
}

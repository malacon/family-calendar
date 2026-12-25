using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace WarmModern
{
    // A calendar link is a private iCalendar address from Google, iCloud or
    // Outlook. Anyone who has it can read the calendar, so it stays in the
    // protected file and never returns to the dashboard or a phone.
    internal sealed partial class GoogleService
    {
        const string LinkAccount = "links";
        const int MaxLinks = 12, MaxFeed = 3 * 512 * 1024;
        static readonly HashSet<string> LinkFields = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            "UID", "DTSTART", "DTEND", "DURATION", "RRULE", "RDATE", "EXDATE", "RECURRENCE-ID",
            "SUMMARY", "LOCATION", "DESCRIPTION", "STATUS"
        };

        static Uri LinkAddress(string text)
        {
            text = (text ?? "").Trim();
            if (text.StartsWith("webcal://", StringComparison.OrdinalIgnoreCase)) text = "https://" + text.Substring(9);
            Uri uri;
            if (text.Length > 2000 || !Uri.TryCreate(text, UriKind.Absolute, out uri) || uri.Scheme != Uri.UriSchemeHttps ||
                !uri.IsDefaultPort || uri.UserInfo.Length > 0 || uri.HostNameType != UriHostNameType.Dns || !uri.Host.Contains("."))
                throw new InvalidDataException("Paste the calendar’s private iCal link. It starts with https:// or webcal://.");
            return uri;
        }

        string FetchLink(string address, CancellationToken cancel)
        {
            var uri = LinkAddress(address);
            try
            {
                for (int hop = 0; hop < 5; hop++)
                {
                    using (var response = http.GetAsync(Destination(uri.AbsoluteUri), cancel).GetAwaiter().GetResult())
                    {
                        int status = (int)response.StatusCode;
                        if (status >= 300 && status < 400 && response.Headers.Location != null)
                        {
                            uri = LinkAddress(new Uri(uri, response.Headers.Location).AbsoluteUri);
                            continue;
                        }
                        if (status == 401 || status == 403 || status == 404 || status == 410)
                            throw new GoogleFailure(status, "This link no longer works. Remove it, then add the calendar’s new link.");
                        if (!response.IsSuccessStatusCode)
                            throw new GoogleFailure(0, "The calendar service is unavailable. Try again later.");
                        return Encoding.UTF8.GetString(response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult());
                    }
                }
            }
            catch (HttpRequestException) { throw new GoogleFailure(0, "Could not reach this calendar. Check the internet connection."); }
            catch (OperationCanceledException)
            {
                if (cancel.IsCancellationRequested) throw;
                throw new GoogleFailure(0, "The calendar took too long to answer. Try again later.");
            }
            throw new GoogleFailure(0, "This calendar link redirects too many times.");
        }

        // Keep only what the dashboard shows. Guests, meeting links, alarms and
        // long-past events never reach the disk. The dashboard expands repeats.
        static string TrimFeed(string text, DateTime today, out string name)
        {
            name = null;
            var lines = Regex.Replace(text.TrimStart('\uFEFF'), @"\r?\n[ \t]", "").Split('\n').Select(line => line.TrimEnd('\r')).ToArray();
            if (!lines[0].Equals("BEGIN:VCALENDAR", StringComparison.OrdinalIgnoreCase) ||
                !lines.Any(line => line.Equals("END:VCALENDAR", StringComparison.OrdinalIgnoreCase)))
                throw new InvalidDataException("This link did not return a calendar. Copy the private iCal link and try again.");
            string cutoff = today.AddMonths(-13).ToString("yyyyMMdd", CultureInfo.InvariantCulture);
            var kept = new StringBuilder("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Family Calendar//EN\r\n");
            var parents = new Stack<string>();
            StringBuilder item = null;
            string last = null;
            bool repeats = false;
            foreach (var line in lines)
            {
                // A parameter can quote a colon, as in TZID="tzone://Microsoft/Custom".
                var start = Regex.Match(line, "^[A-Za-z0-9-]+(?:;[A-Za-z0-9-]+=(?:\"[^\"]*\"|[^\":;]*))*:");
                if (!start.Success) continue;
                int colon = start.Length - 1;
                string field = line.Substring(0, colon).Split(';')[0].ToUpperInvariant();
                string value = line.Substring(colon + 1);
                if (field == "BEGIN")
                {
                    parents.Push(value.ToUpperInvariant());
                    if (parents.Count == 2) { item = new StringBuilder(); last = null; repeats = false; }
                }
                if (parents.Count == 0) continue;
                string component = parents.Count > 1 ? parents.ElementAt(parents.Count - 2) : null;
                if (component == null && field == "X-WR-CALNAME") name = value.Replace("\\,", ",").Replace("\\;", ";").Replace("\\\\", "\\").Trim();
                if (component == null && field == "X-WR-TIMEZONE") kept.Append("X-WR-TIMEZONE:").Append(value).Append("\r\n");
                if (component == "VTIMEZONE" || (component == "VEVENT" && parents.Count == 2 &&
                    (field == "BEGIN" || field == "END" || LinkFields.Contains(field))))
                    item.Append(field == "UID" ? "UID:" + value : line).Append("\r\n");
                if (component == "VEVENT" && parents.Count == 2)
                {
                    if (field == "RRULE" || field == "RDATE" || field == "RECURRENCE-ID") repeats = true;
                    if ((field == "DTSTART" || field == "DTEND") && value.Length >= 8 &&
                        String.CompareOrdinal(value.Substring(0, 8), last) > 0) last = value.Substring(0, 8);
                }
                if (field != "END") continue;
                parents.Pop();
                if (parents.Count != 1) continue;
                if (component == "VTIMEZONE" || (component == "VEVENT" && (repeats || last == null || String.CompareOrdinal(last, cutoff) >= 0)))
                    kept.Append(item);
                item = null;
                if (kept.Length > MaxFeed) throw new GoogleFailure(0, "This calendar is too large to show from a link.");
            }
            return kept.Append("END:VCALENDAR\r\n").ToString();
        }

        void ReadLink(CalendarSource source, CancellationToken cancel, out string name)
        {
            var feed = TrimFeed(FetchLink(source.address, cancel), Today(), out name);
            source.feed = feed;
            source.issue = null;
            source.lastSync = DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture);
            if (source.labels == null) return;
            foreach (var id in source.labels.Keys.ToArray())
                if (!HasLinkedEvent(source, id)) source.labels.Remove(id);
        }

        // The dashboard names an occurrence by its series and original start.
        static string LinkedSeries(string id)
        {
            int split = (id ?? "").LastIndexOf('#');
            return split < 1 ? null : id.Substring(0, split);
        }

        static bool HasLinkedEvent(CalendarSource source, string id)
        {
            if (String.IsNullOrEmpty(id) || id.Length > 1100 || source.feed == null || id.IndexOfAny(new[] { '\r', '\n' }) >= 0) return false;
            var series = LinkedSeries(id);
            return source.feed.Contains("\nUID:" + id + "\r\n") || (series != null && source.feed.Contains("\nUID:" + series + "\r\n"));
        }

        void AddLink(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var address = LinkAddress(command.content).AbsoluteUri;
            var account = data.accounts.FirstOrDefault(a => a.link);
            if (account != null && account.calendars.Count >= MaxLinks) throw new InvalidDataException("Remove a calendar link before adding another.");
            if (account != null && account.calendars.Any(c => c.address == address)) throw new InvalidDataException("This calendar is already shown.");
            var source = new CalendarSource { key = Key(), address = address, role = "reader", selected = true };
            source.id = "link:" + source.key;
            SetCalendarMembers(source, command.memberIds ?? new string[0]);
            string found;
            ReadLink(source, cancel, out found);
            var chosen = String.IsNullOrWhiteSpace(command.name) ? found : command.name.Trim();
            source.name = String.IsNullOrWhiteSpace(chosen) ? "Calendar" : chosen.Length > 80 ? chosen.Substring(0, 80) : chosen;
            if (account == null)
            {
                account = new CalendarAccount { key = LinkAccount, name = "Calendar links", link = true, calendars = new List<CalendarSource>() };
                data.accounts.Add(account);
            }
            account.calendars.Add(source);
            Save(data);
        }

        static void RemoveLink(GoogleData data, CalendarAccount account, CalendarSource source)
        {
            account.calendars.Remove(source);
            if (account.calendars.Count == 0) data.accounts.Remove(account);
        }

        void RefreshLinks(CalendarAccount account, CancellationToken cancel)
        {
            foreach (var source in account.calendars)
            {
                cancel.ThrowIfCancellationRequested();
                try
                {
                    string ignored;
                    ReadLink(source, cancel, out ignored);
                }
                catch (GoogleFailure ex)
                {
                    // A withdrawn link also withdraws the offline copy.
                    if (ex.Status != 0) ForgetEvents(source);
                    source.issue = ex.Message;
                }
                catch (InvalidDataException) { source.issue = "The calendar service sent an unreadable calendar. Try again later."; }
            }
        }
    }
}

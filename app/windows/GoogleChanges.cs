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
    internal sealed class GoogleChange
    {
        public string id { get; set; }
        public string etag { get; set; }
        public string recurrence { get; set; }
        public string recurrenceEnd { get; set; }
        public string timeZone { get; set; }
        public bool reschedule { get; set; }
        public string title { get; set; }
        public string location { get; set; }
        public string notes { get; set; }
        public string start { get; set; }
        public string end { get; set; }
        public bool allDay { get; set; }
    }

    internal sealed partial class GoogleService
    {
        const string WeekdayCode = "(?:MO|TU|WE|TH|FR|SA|SU)";
        const string RuleEnd = @"(?:COUNT=[1-9][0-9]{0,9}|UNTIL=[0-9]{8}(?:T[0-9]{6}Z)?)";
        const string RepeatRule = @"\ARRULE:FREQ=(?:DAILY|WEEKLY|MONTHLY|YEARLY)(?:;INTERVAL=[1-9][0-9]{0,9})?" +
            "(?:;BYDAY=(?:[1-5]|-1)?" + WeekdayCode + "(?:," + WeekdayCode + "){0,6})?(?:;WKST=" + WeekdayCode + ")?(?:;" + RuleEnd + @")?\z";

        static void EditRecurrence(Dictionary<string, object> body, GoogleSeries series, GoogleChange change)
        {
            if (change.recurrence == null && change.recurrenceEnd == null) return;
            // Google's PATCH replaces arrays. Keep the original RDATE/EXDATE lines,
            // even for rules beyond the dashboard's pattern controls.
            var lines = series.recurrence.ToList();
            var rules = lines.Where(line => line.StartsWith("RRULE:", StringComparison.OrdinalIgnoreCase)).ToArray();
            if (change.recurrence != null)
            {
                if (!Regex.IsMatch(change.recurrence, RepeatRule))
                    throw new InvalidDataException("Choose a valid repeat pattern.");
                int at = rules.Length == 0 ? 0 : lines.IndexOf(rules[0]);
                lines.RemoveAll(line => rules.Contains(line));
                lines.Insert(at, change.recurrence);
            }
            else
            {
                string end = change.recurrenceEnd;
                if (rules.Length != 1 || (end.Length > 0 && !Regex.IsMatch(end, @"\A" + RuleEnd + @"\z")))
                    throw new InvalidDataException("Choose a repeat pattern and ending.");
                var parts = rules[0].Substring(6).Split(';').Where(value =>
                    !value.StartsWith("COUNT=", StringComparison.OrdinalIgnoreCase) &&
                    !value.StartsWith("UNTIL=", StringComparison.OrdinalIgnoreCase));
                lines[lines.IndexOf(rules[0])] = "RRULE:" + String.Join(";", parts) + (end.Length == 0 ? "" : ";" + end);
            }
            body["recurrence"] = lines.ToArray();
        }

        static Dictionary<string,object> EventBody(GoogleChange change, bool includeTimes)
        {
            if (String.IsNullOrWhiteSpace(change.title) || change.title.Length > 1024 ||
                change.location == null || change.location.Length > 4096 || change.notes == null || change.notes.Length > 65536)
                throw new InvalidDataException("Check the event name, location and notes.");
            var body = new Dictionary<string,object> {
                { "summary", change.title.Trim() }, { "location", change.location }, { "description", change.notes }
            };
            if (!includeTimes) return body;
            DateTime start, end;
            string format = change.allDay ? "yyyy-MM-dd" : "yyyy-MM-dd'T'HH:mm:ss.fff'Z'";
            if (!DateTime.TryParseExact(change.start, format, CultureInfo.InvariantCulture, DateTimeStyles.None, out start) ||
                !DateTime.TryParseExact(change.end, format, CultureInfo.InvariantCulture, DateTimeStyles.None, out end) || end <= start)
                throw new InvalidDataException("Choose an end after the start.");
            string field = change.allDay ? "date" : "dateTime";
            body["start"] = new Dictionary<string,string> { { field, change.start } };
            body["end"] = new Dictionary<string,string> { { field, change.end } };
            return body;
        }

        object SubmitChange(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            string warning;
            try
            {
                if (!ChangeEvent(data, command, cancel, out warning)) return Connections(data);
            }
            catch (GoogleFailure ex)
            {
                if (ex.Status == 0 || ex.Status >= 500 || ex.Status == 429)
                    throw new InvalidDataException("Google did not confirm this change. Check your connection and retry here. Nothing will be sent in the background.");
                if (ex.Status == 401)
                {
                    var account = data.accounts.First(a => a.calendars.Any(c => c.key == command.key));
                    ForgetGrant(account, ex.Message);
                    Save(data);
                    return Connections(data, ex.Message);
                }
                if (ex.Status == 403)
                {
                    // A writer may have become a reader, or lost access entirely.
                    Refresh(data, cancel);
                    return Connections(data, "Google did not allow this change. Check calendar permissions.");
                }
                if (ex.Status != 412 && ex.Status != 404 && ex.Status != 410 && ex.Status != 409) throw;
                Refresh(data, cancel);
                return Connections(data, ex.Status == 409 ?
                    "Google already has an event for this save. Check the calendar before making another one." :
                    "This event changed or was deleted in Google Calendar. Cancel and reopen it to review the latest version.");
            }

            // Google has accepted the write. A local disk failure must never
            // turn it back into an unsent draft.
            try { Save(data); }
            catch (InvalidDataException)
            {
                return Connections(data, warning: "Google confirmed the change, but Windows could not save the offline copy. Check disk space and refresh. Do not submit this change again.");
            }
            return Connections(data, warning: warning);
        }

        static bool Editable(CalendarAccount account, CalendarSource source)
        {
            return account.editAccess && source.selected && source.allowEdits && source.issue == null &&
                account.issue == null && CanEdit(source.role);
        }

        static CalendarSource EditableSource(GoogleData data, string key, out CalendarAccount account)
        {
            account = data.accounts.FirstOrDefault(a => a.calendars.Any(c => c.key == key));
            if (account == null) throw new InvalidDataException("Choose a Google calendar.");
            var source = account.calendars.First(c => c.key == key);
            if (!Editable(account, source))
                throw new InvalidDataException("This calendar is view only.");
            return source;
        }

        // Google's move is one request. One of the two connected accounts must
        // be able to write both calendars, even when displayed under different logins.
        static CalendarAccount MoveAccount(CalendarAccount from, CalendarSource source,
            CalendarAccount to, CalendarSource destination)
        {
            if (source.id == destination.id || !Editable(from, source) || !Editable(to, destination)) return null;
            if (from == to || from.calendars.Any(c => c.id == destination.id && CanEdit(c.role))) return from;
            return to.calendars.Any(c => c.id == source.id && CanEdit(c.role)) ? to : null;
        }

        static string[] MoveTargets(GoogleData data, CalendarAccount from, CalendarSource source)
        {
            if (!Editable(from, source)) return null;
            return data.accounts.SelectMany(to => to.calendars
                .Where(c => MoveAccount(from, source, to, c) != null).Select(c => c.key)).ToArray();
        }

        object MoveEvent(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            CalendarAccount from, to;
            var source = EditableSource(data, command.key, out from);
            var destination = EditableSource(data, command.destinationKey, out to);
            var actor = MoveAccount(from, source, to, destination);
            if (actor == null) throw new InvalidDataException("Choose two different calendars that one account can edit.");
            if (command.changeLabel && command.memberIds != null) CheckedMembers(command.memberIds);
            var change = command.change;
            var current = source.events.FirstOrDefault(e => e.id == command.eventId);
            RequireEditable(current);
            if (change == null || command.series != !String.IsNullOrEmpty(current.recurringEventId) ||
                change.id != (command.series ? current.recurringEventId : current.id))
                throw new InvalidDataException("Use Edit series to move a repeating event.");
            try
            {
                var original = command.series ? FetchSeries(data, from, source, current.id, cancel) : current;
                if (original.id != change.id || original.etag != change.etag)
                    throw new GoogleFailure(412, "The event changed.");
                string url = EventsEndpoint(source) + "/" + Q(original.id) + "/move?destination=" +
                    Q(destination.id) + "&sendUpdates=all&fields=id";
                // A successful move can return the cancelled source record.
                var reply = Decode<GoogleEvent>(Authorized(data, actor, cancel, token =>
                    Send("POST", url, token, null, cancel, original.etag)));
                if (reply.id != original.id) throw new GoogleFailure(0, "Unconfirmed move.");
            }
            catch (GoogleFailure ex)
            {
                if (ex.Status == 400)
                    throw new InvalidDataException(command.series
                        ? "Google declined this series move. A series split into separate schedules may need to be moved in Google Calendar."
                        : "Google declined this move. Check the organizer and event type in Google Calendar.");
                Refresh(data, cancel);
                return Connections(data, ex.Status == 403 || ex.Status == 401
                    ? "Google denied the move. Check editing access to both calendars."
                    : ex.Status == 412 || ex.Status == 404 || ex.Status == 410
                        ? "The event changed or was removed. Reopen it to check the latest version."
                        : "Google did not confirm the move. Check both calendars before trying again.");
            }

            // Keep explicit wall assignments (including individual exceptions).
            // Automatic assignments use the destination's defaults.
            var ids = new HashSet<string>(source.events.Where(e => e.recurringEventId == change.id).Select(e => e.id));
            ids.Add(change.id);
            source.events.RemoveAll(e => ids.Contains(e.id));
            if (source.labels != null)
                foreach (string id in ids.Where(source.labels.ContainsKey))
                {
                    SetLabel(destination, id, source.labels[id]);
                    source.labels.Remove(id);
                }
            if (command.changeLabel) SetLabel(destination, change.id, command.memberIds);
            string warning = null;
            try
            {
                Authorized(data, to, cancel, token => Download(destination, token, cancel));
                if (!destination.events.Any(e => e.id == change.id || e.recurringEventId == change.id))
                    warning = "Google accepted the move. Refresh to check the destination calendar.";
            }
            catch (GoogleFailure ex)
            {
                if (ex.Status == 401) ForgetGrant(to, ex.Message);
                else if (ex.Status == 403 || ex.Status == 404 || ex.Status == 410) ForgetEvents(destination);
                destination.issue = ex.Message;
                warning = "Google accepted the move. Refresh the destination when the connection is back.";
            }
            try { Save(data); }
            catch (InvalidDataException) { warning = "Google accepted the move. Refresh the offline copy before editing again."; }
            return Connections(data, warning: warning);
        }

        static void RequireEditable(GoogleEvent original)
        {
            if (original == null || String.IsNullOrEmpty(original.etag) || original.status == "cancelled")
                throw new InvalidDataException("The event changed. Reopen it to review the current version.");
            if (original.locked || (original.eventType != null && original.eventType != "default") ||
                (original.organizer != null && !original.organizer.self))
                throw new InvalidDataException("This event is view only.");
        }

        GoogleSeries ReadSeries(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            CalendarAccount account;
            var source = EditableSource(data, command.key, out account);
            return FetchSeries(data, account, source, command.eventId, cancel);
        }

        GoogleSeries FetchSeries(GoogleData data, CalendarAccount account, CalendarSource source,
            string occurrenceId, CancellationToken cancel)
        {
            // Derive the parent from the protected, selected occurrence. An exception can
            // have a different title, time, guests and version from the series itself.
            var occurrence = source.events == null ? null : source.events.FirstOrDefault(e => e.id == occurrenceId);
            RequireEditable(occurrence);
            string id = occurrence.recurringEventId;
            if (String.IsNullOrWhiteSpace(id)) throw new InvalidDataException("Choose a repeating event.");
            string url = EventsEndpoint(source) + "/" + Q(id) + "?fields=" + Q(SeriesFields);
            var series = Decode<GoogleSeries>(Authorized(data, account, cancel, token =>
                Send("GET", url, token, null, cancel)));
            RequireEditable(series);
            if (series.id != id || !String.IsNullOrEmpty(series.recurringEventId) ||
                series.recurrence == null || series.recurrence.Length == 0 || !ValidTimeRange(series))
                throw new InvalidDataException("Google did not return the full series. Refresh the calendar and try again.");
            return series;
        }

        bool ChangeEvent(GoogleData data, GoogleCommand command, CancellationToken cancel, out string warning)
        {
            warning = null;
            var change = command.change;
            if (change == null) throw new InvalidDataException("Choose a Google event.");
            CalendarAccount account;
            var source = EditableSource(data, command.key, out account);
            bool create = command.action == "create";
            bool series = command.action == "updateSeries";
            // The display label belongs only to the local copy. Validate before
            // writing, then commit it only after the Google change is confirmed.
            if (command.changeLabel && command.memberIds != null) CheckedMembers(command.memberIds);
            string etag = null;
            string url = EventsEndpoint(source);
            var body = command.action == "delete" ? null : EventBody(change, create || change.reschedule);
            if (create)
            {
                if (change.id == null || !Regex.IsMatch(change.id, @"\A[0-9a-f]{32}\z"))
                    throw new InvalidDataException("Reopen the event to try again.");
                body.Add("id", change.id);
                if (change.recurrence != null)
                {
                    if (!Regex.IsMatch(change.recurrence, RepeatRule))
                        throw new InvalidDataException("Choose a valid repeat pattern.");
                    body.Add("recurrence", new string[] { change.recurrence });
                }
            }
            else
            {
                var original = series ? FetchSeries(data, account, source, command.eventId, cancel)
                    : source.events.FirstOrDefault(e => e.id == change.id);
                RequireEditable(original);
                if (original.id != change.id || original.etag != change.etag)
                    throw new GoogleFailure(412, "The event changed. Reopen it to review the current version.");
                etag = original.etag;
                if (series && !String.IsNullOrEmpty(original.start.timeZone))
                    change.timeZone = original.start.timeZone;
                if (series) EditRecurrence(body, (GoogleSeries)original, change);
                url += "/" + Q(original.id);
                if (command.action == "delete")
                {
                    Authorized(data, account, cancel, token => Send("DELETE", url + "?sendUpdates=all", token, null, cancel, etag));
                    source.events.Remove(original);
                    if (source.labels != null) source.labels.Remove(original.id);
                    return true;
                }
                // A title-only edit must not rewrite the time zone, precision,
                // description formatting or a series' daylight-saving behavior.
                string title = String.IsNullOrWhiteSpace(original.summary) ? "(No title)" : original.summary.Trim();
                if (title == change.title.Trim()) body.Remove("summary");
                if ((original.location ?? "") == change.location) body.Remove("location");
                if ((original.description ?? "") == change.notes) body.Remove("description");
                if (body.Count == 0)
                {
                    if (command.changeLabel)
                    {
                        SetLabel(source, original.id, command.memberIds);
                        Save(data);
                    }
                    return false;
                }
            }
            if ((series || (create && change.recurrence != null)) && !change.allDay && body.ContainsKey("start"))
            {
                if (String.IsNullOrEmpty(change.timeZone) || change.timeZone.Length > 128)
                    throw new InvalidDataException("Check the calendar time zone.");
                foreach (string field in new[] { "start", "end" })
                    ((Dictionary<string,string>)body[field]).Add("timeZone", change.timeZone);
            }
            string content = json.Serialize(body);
            url += "?sendUpdates=all&fields=" + Q(EventFields);
            var confirmed = Decode<GoogleEvent>(Authorized(data, account, cancel, token =>
                Send(create ? "POST" : "PATCH", url, token, new StringContent(content, Encoding.UTF8, "application/json"), cancel, etag)));
            if (confirmed.id != change.id || !ValidTimeRange(confirmed))
                throw new GoogleFailure(0, "Could not confirm the event. Refresh the calendar before trying again.");
            if (series || (create && change.recurrence != null))
            {
                // The confirmed resource is a series master. Only the expanded
                // Google occurrences belong on the wall, including exceptions.
                try { Authorized(data, account, cancel, token => Download(source, token, cancel)); }
                catch (GoogleFailure ex)
                {
                    if (ex.Status == 401) ForgetGrant(account, ex.Message);
                    else if (ex.Status == 403 || ex.Status == 404 || ex.Status == 410) ForgetEvents(source);
                    source.issue = ex.Message;
                    warning = "Google confirmed the change, but the display could not refresh the series. Check the connection and refresh. Do not submit this change again.";
                }
            }
            else
            {
                source.events.RemoveAll(e => e.id == confirmed.id);
                source.events.Add(confirmed);
            }
            if (command.changeLabel && source.events != null) SetLabel(source, confirmed.id, command.memberIds);
            return true;
        }
    }
}

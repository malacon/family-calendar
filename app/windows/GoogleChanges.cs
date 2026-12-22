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
            try
            {
                if (!ChangeEvent(data, command, cancel)) return Connections(data);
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
            return Connections(data);
        }

        bool ChangeEvent(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var change = command.change;
            var account = data.accounts.FirstOrDefault(a => a.calendars.Any(c => c.key == command.key));
            if (account == null || change == null) throw new InvalidDataException("Choose a Google calendar.");
            var source = account.calendars.First(c => c.key == command.key);
            if (!account.editAccess || !source.selected || !source.allowEdits || source.issue != null || account.issue != null || !CanEdit(source.role))
                throw new InvalidDataException("This calendar is view only.");
            bool create = command.action == "create";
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
                    if (!Regex.IsMatch(change.recurrence, @"\ARRULE:FREQ=(DAILY|WEEKLY(;BYDAY=MO,TU,WE,TH,FR)?|MONTHLY|YEARLY)(;UNTIL=[0-9]{8}(T[0-9]{6}Z)?)?\z"))
                        throw new InvalidDataException("Choose a valid repeat pattern.");
                    body.Add("recurrence", new string[] { change.recurrence });
                    if (!change.allDay)
                    {
                        if (String.IsNullOrEmpty(change.timeZone) || change.timeZone.Length > 128)
                            throw new InvalidDataException("Check the Windows time zone.");
                        foreach (string field in new[] { "start", "end" })
                            ((Dictionary<string,string>)body[field]).Add("timeZone", change.timeZone);
                    }
                }
            }
            else
            {
                var original = source.events.FirstOrDefault(e => e.id == change.id);
                if (original == null || String.IsNullOrEmpty(original.etag) || original.etag != change.etag)
                    throw new InvalidDataException("The event changed. Reopen it to review the current version.");
                if (original.locked || (original.eventType != null && original.eventType != "default") ||
                    (original.organizer != null && !original.organizer.self))
                    throw new InvalidDataException("This event is view only.");
                etag = original.etag;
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
                if ((original.summary ?? "(No title)").Trim() == change.title.Trim()) body.Remove("summary");
                if ((original.location ?? "") == change.location) body.Remove("location");
                if ((original.description ?? "") == change.notes) body.Remove("description");
                if (body.Count == 0) return false;
            }
            string content = json.Serialize(body);
            url += "?sendUpdates=all&fields=" + Q(EventFields);
            var confirmed = Decode<GoogleEvent>(Authorized(data, account, cancel, token =>
                Send(create ? "POST" : "PATCH", url, token, new StringContent(content, Encoding.UTF8, "application/json"), cancel, etag)));
            if (confirmed.id != change.id || !ValidTimeRange(confirmed))
                throw new GoogleFailure(0, "Could not confirm the event. Refresh the calendar before trying again.");
            if (create && change.recurrence != null)
            {
                // The confirmed resource is a series master. Only the expanded
                // Google occurrences belong on the wall, including exceptions.
                try { Authorized(data, account, cancel, token => Download(source, token, cancel)); }
                catch (GoogleFailure ex) { source.issue = ex.Message; }
            }
            else
            {
                source.events.RemoveAll(e => e.id == confirmed.id);
                source.events.Add(confirmed);
            }
            return true;
        }
    }
}

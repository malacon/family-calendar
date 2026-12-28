using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Threading;

namespace WarmModern
{
    // Store only fields the dashboard shows or needs to edit an individual
    // occurrence. Keep participant names, online meeting links and attachments out.
    internal sealed class EventTime
    {
        public string date { get; set; }
        public string dateTime { get; set; }
        public string timeZone { get; set; }
    }

    internal class GoogleEvent
    {
        public string id { get; set; }
        public string etag { get; set; }
        public string summary { get; set; }
        public string location { get; set; }
        public string description { get; set; }
        public EventTime start { get; set; }
        public EventTime end { get; set; }
        public string recurringEventId { get; set; }
        public string eventType { get; set; }
        public bool locked { get; set; }
        public string status { get; set; }
        public Participant organizer { get; set; }
        public Participant[] attendees { get; set; }
        public sealed class Participant
        {
            public bool self { get; set; }
            public string responseStatus { get; set; }
        }
    }

    internal sealed class GoogleSeries : GoogleEvent
    {
        public string[] recurrence { get; set; }
    }

    internal sealed partial class GoogleService
    {
        const string EventDetails = "id,etag,status,eventType,summary,location,description," +
            "locked,recurringEventId,organizer(self),attendees(self,responseStatus)";
        const string EventFields = EventDetails + ",start(date,dateTime),end(date,dateTime)";
        const string SeriesFields = EventDetails + ",start,end,recurrence";

        sealed class EventsPage
        {
            public string nextPageToken { get; set; }
            public string accessRole { get; set; }
            public List<GoogleEvent> items { get; set; }
        }

        static string EventsEndpoint(CalendarSource calendar)
        {
            return CalendarApi + "calendars/" + Q(calendar.id) + "/events";
        }

        static bool ValidTimeRange(GoogleEvent item)
        {
            if (item.start == null || item.end == null) return false;
            if (item.start.date != null || item.end.date != null)
            {
                DateTime start, end;
                return item.start.dateTime == null && item.end.dateTime == null &&
                    DateTime.TryParseExact(item.start.date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out start) &&
                    DateTime.TryParseExact(item.end.date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out end) &&
                    end > start;
            }
            DateTimeOffset first, last;
            return GoogleInstant(item.start.dateTime, out first) && GoogleInstant(item.end.dateTime, out last) && last >= first;
        }

        static bool GoogleInstant(string value, out DateTimeOffset instant)
        {
            instant = default(DateTimeOffset);
            return value != null && System.Text.RegularExpressions.Regex.IsMatch(value,
                @"\A\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)\z") &&
                DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out instant);
        }

        DateTime Today()
        {
#if TEST_BUILD
            // Use the same interval as a test that advances the display clock.
            string dayFile = Path.Combine(root, "google-test.day");
            if (File.Exists(dayFile))
                return DateTime.ParseExact(File.ReadAllText(dayFile), "yyyy-MM-dd", CultureInfo.InvariantCulture);
#endif
            return DateTime.UtcNow.Date;
        }

        CalendarSource Download(CalendarSource source, string token, CancellationToken cancel)
        {
            DateTime today = Today();
            string from = today.AddMonths(-12).AddDays(-1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            string until = today.AddMonths(18).AddDays(2).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            string url = EventsEndpoint(source) + "?singleEvents=true&showDeleted=false&orderBy=startTime&timeZone=UTC" +
                "&maxResults=500&timeMin=" + from + "T00:00:00Z&timeMax=" + until + "T00:00:00Z" +
                "&fields=" + Q("nextPageToken,accessRole,items(" + EventFields + ")");
            string pageToken = null;
            var pages = new HashSet<string>();
            var events = new Dictionary<string,GoogleEvent>();
            string role = source.role;
            do
            {
                if (!pages.Add(pageToken) || pages.Count > 100)
                    throw new GoogleFailure(0, "The calendar is too large to refresh completely.");
                var page = Decode<EventsPage>(Send("GET", url + (pageToken == null ? "" : "&pageToken=" + Q(pageToken)),
                    token, null, cancel));
                if (page.items == null) throw new GoogleFailure(0, "Google returned an incomplete schedule.");
                if (page.accessRole != null) role = page.accessRole;
                if (role != "owner" && role != "writer" && role != "reader")
                    throw new GoogleFailure(403, "You no longer have access to this calendar.");
                foreach (var item in page.items)
                {
                    if (item == null) throw new GoogleFailure(0, "Google returned an incomplete event.");
                    if (item.status == "cancelled" || (item.attendees != null &&
                        item.attendees.Any(person => person.self && person.responseStatus == "declined"))) continue;
                    if (String.IsNullOrWhiteSpace(item.id) || !ValidTimeRange(item))
                        throw new GoogleFailure(0, "Google returned an incomplete event.");
                    events[item.id] = item;
                }
                pageToken = page.nextPageToken;
            } while (!String.IsNullOrEmpty(pageToken));

            // Commit to the snapshot only after every page arrived.
            source.events = events.Values.ToList();
            if (source.labels != null && source.labels.Count != 0)
            {
                // Google expands a series into instances, so its id never appears as an event row.
                var parents = new HashSet<string>(source.events.Select(e => e.recurringEventId));
                foreach (var id in source.labels.Keys.Where(id => !events.ContainsKey(id) && !parents.Contains(id)).ToArray())
                    source.labels.Remove(id);
            }
            source.issue = null;
            source.role = role;
            source.lastSync = DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture);
            if (!CanEdit(role)) source.allowEdits = false;
            return source;
        }

        static bool CanEdit(string role) { return role == "owner" || role == "writer"; }

        // Previously each calendar had just one default. Read existing offline copies in place.
        static string[] CalendarMembers(CalendarSource source)
        {
            return source.memberIds ?? (String.IsNullOrEmpty(source.personId) ? new string[0] : new[] { source.personId });
        }

        static string[] CheckedMembers(string[] ids)
        {
            if (ids == null || ids.Length > 12 || ids.Any(id => !System.Text.RegularExpressions.Regex.IsMatch(id ?? "", @"\A[A-Za-z0-9_-]{1,64}\z")))
                throw new InvalidDataException("Choose a family member.");
            return ids.Distinct().ToArray();
        }

        static void SetCalendarMembers(CalendarSource source, string[] ids)
        {
            source.memberIds = CheckedMembers(ids);
            source.personId = source.memberIds.FirstOrDefault();
        }

        void LabelEvent(GoogleData data, GoogleCommand command)
        {
            var source = data.accounts.SelectMany(a => a.calendars).FirstOrDefault(c => c.key == command.sourceKey && c.selected);
            if (source != null && source.address != null)
            {
                string linked = command.series ? LinkedSeries(command.eventId) : command.eventId;
                if (!HasLinkedEvent(source, linked)) throw new InvalidDataException("This event is no longer on the display.");
                SetLabel(source, linked, command.memberIds);
                Save(data);
                return;
            }
            var item = source == null || source.events == null ? null : source.events.FirstOrDefault(e => e.id == command.eventId);
            if (item == null || (command.series && String.IsNullOrEmpty(item.recurringEventId)))
                throw new InvalidDataException("This event is no longer on the display.");
            SetLabel(source, command.series ? item.recurringEventId : item.id, command.memberIds);
            Save(data);
        }

        static void SetLabel(CalendarSource source, string id, string[] ids)
        {
            if (source.labels == null) source.labels = new Dictionary<string, string[]>();
            if (ids == null) source.labels.Remove(id);
            else source.labels[id] = CheckedMembers(ids);
        }

        static void Reassign(CalendarSource source, string from, string to)
        {
            if (CalendarMembers(source).Contains(from)) source.familyDefault = false;
            SetCalendarMembers(source, CalendarMembers(source).Select(id => id == from ? to : id).ToArray());
            if (source.labels != null)
                foreach (var id in source.labels.Keys.ToArray())
                    source.labels[id] = source.labels[id].Select(person => person == from ? to : person).Distinct().ToArray();
        }

        // A family default also supplies the destination for new appointments.
        // Other sources may still label events for the same people.
        static void SetFamilyDefault(GoogleData data, CalendarSource source, bool enabled)
        {
            if (enabled)
            {
                var ids = CalendarMembers(source);
                if (ids.Length > 1 || source.address != null)
                    throw new InvalidDataException("Choose one person or Everyone for this Google calendar.");
                foreach (var other in data.accounts.SelectMany(a => a.calendars))
                    if (other.familyDefault && CalendarMembers(other).SequenceEqual(ids)) other.familyDefault = false;
            }
            source.familyDefault = enabled;
        }

        void Show(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var account = data.accounts.FirstOrDefault(a => a.calendars.Any(c => c.key == command.key));
            if (account == null) throw new InvalidDataException("Choose a connected Google calendar.");
            var source = account.calendars.First(c => c.key == command.key);
            if (data.accounts.SelectMany(a => a.calendars).Any(c => c.id == source.id && c.key != source.key && c.selected))
                throw new InvalidDataException("This calendar is already shown.");
            source.allowEdits = command.editable && account.editAccess && CanEdit(source.role);
            var previous = CalendarMembers(source);
            SetCalendarMembers(source, command.memberIds);
            if (!previous.SequenceEqual(CalendarMembers(source))) source.familyDefault = false;
            if (command.familyDefault.HasValue) SetFamilyDefault(data, source, command.familyDefault.Value);
            if (account.link && !String.IsNullOrWhiteSpace(command.name) && command.name.Length <= 80) source.name = command.name.Trim();
            if (!source.selected) Authorized(data, account, cancel, token => Download(source, token, cancel));
            source.selected = true;
            Save(data);
        }
    }
}

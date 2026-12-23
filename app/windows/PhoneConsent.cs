using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.IO;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace WarmModern
{
    // A web client is separate from the desktop client. The phone brings its
    // export directly to this listener once. Nothing from that file, the code
    // exchange or the saved grant is sent through the dashboard WebView.
    internal sealed partial class GoogleService
    {
        sealed class WebFile
        {
            public string ticket { get; set; }
            public WebClient web { get; set; }
        }
        sealed class WebClient
        {
            public string client_id { get; set; }
            public string client_secret { get; set; }
            public string[] redirect_uris { get; set; }
        }

        sealed class Consent
        {
            public string Session, Ticket, Redirect, State, Cookie, Code, Verifier, Purpose;
            public GoogleClient Client;
            public DateTime Until;
            public Tokens Grant;
            public List<CalendarSource> Choices;
            public int PhotoLimit, PhotoSkipped;
            public Session Picker;
            public PendingSelection Photos;
            public DateTime CheckAfter, PickerEnd;
            public Timer Expiry;
            public bool Canceled;
            public bool Current { get { return DateTime.UtcNow < Until; } }
        }

        readonly object phoneLock = new object();
        Consent consent;

        public void StopConsent(string session = null)
        {
            lock (phoneLock)
            {
                if (consent == null || (session != null && session != consent.Session)) return;
                consent.Expiry.Dispose();
                var pending = consent.Photos;
                if (pending != null) System.Threading.Tasks.Task.Run(() => ClosePicker(pending));
                consent = null;
            }
        }

        object ReserveConsent(GoogleData data, GoogleCommand command)
        {
            if ((command.content != "calendars" && command.content != "drive" && command.content != "photos") ||
                (command.content == "photos" && (command.index < 1 || command.index > MaxPhotos)) ||
                (command.content == "drive" && data.drive != null && data.drive.webClient == null) ||
                String.IsNullOrEmpty(command.key) ||
                command.limit <= 0 || command.limit > 600000 || String.IsNullOrEmpty(command.file))
                throw new InvalidDataException("Check the phone setup session.");
            var pending = new Consent {
                Session = command.key, Purpose = command.content, Ticket = Nonce(), PhotoLimit = command.index,
                Redirect = command.file + "/google-return", Until = DateTime.UtcNow.AddMilliseconds(command.limit),
                Client = data.accounts.Select(a => a.webClient).FirstOrDefault(c => c != null) ??
                    (data.drive == null ? null : data.drive.webClient)
            };
            lock (phoneLock)
            {
                StopConsent();
                consent = pending;
                pending.Expiry = new Timer(_ => {
                    lock (phoneLock) { if (consent == pending) StopConsent(); }
                }, null, command.limit, Timeout.Infinite);
                return new { status = "googleReserved", ticket = pending.Ticket, needsClient = pending.Client == null };
            }
        }

        // The return address comes from the live HTTPS listener. Never use URLs
        // or endpoints from an uploaded client file to send credentials.
        public string StartConsent(string input, HttpListenerResponse response, bool secure)
        {
            var parser = new JavaScriptSerializer { MaxJsonLength = 65536, RecursionLimit = 8 };
            WebFile file;
            try { file = parser.Deserialize<WebFile>(input); }
            catch (Exception) { return null; }
            lock (phoneLock)
            {
                var flow = consent;
                if (flow == null || !flow.Current || file == null || String.IsNullOrEmpty(flow.Ticket) ||
                    file.ticket != flow.Ticket) return null;
                if (flow.Client == null)
                {
                    var web = file.web;
                    if (web == null || web.redirect_uris == null || !web.redirect_uris.Contains(flow.Redirect)) return null;
                    var client = new GoogleClient { client_id = web.client_id, client_secret = web.client_secret };
                    if (!ValidClient(client)) return null;
                    flow.Client = client;
                }
                else if (file.web != null) return null;
                flow.Ticket = null;
                flow.Verifier = Nonce();
                flow.State = Nonce();
                flow.Cookie = Nonce();
                response.AppendHeader("Set-Cookie", "family-consent=" + flow.Cookie +
                    "; Path=/google-return; Max-Age=600; HttpOnly; SameSite=Lax" + (secure ? "; Secure" : ""));
                string challenge;
                using (var hash = SHA256.Create())
                    challenge = Base64Url(hash.ComputeHash(Encoding.ASCII.GetBytes(flow.Verifier)));
                return parser.Serialize(new {
                    url = "https://accounts.google.com/o/oauth2/v2/auth?client_id=" + Q(flow.Client.client_id) +
                    "&response_type=code&redirect_uri=" + Q(flow.Redirect) +
                    "&scope=" + Q(flow.Purpose == "photos" ? PhotosScope :
                        flow.Purpose == "drive" ? DriveScope : ListScope + " " + EventScope + ".readonly") +
                    "&access_type=" + (flow.Purpose == "photos" ? "online" : "offline") +
                    "&prompt=consent%20select_account&state=" + flow.State +
                    "&code_challenge_method=S256&code_challenge=" + challenge
                });
            }
        }

        public bool ReturnConsent(NameValueCollection query, Cookie browser)
        {
            lock (phoneLock)
            {
                var flow = consent;
                if (flow == null || !flow.Current || browser == null || browser.Value != flow.Cookie ||
                    String.IsNullOrEmpty(flow.State) || query["state"] != flow.State) return false;
                flow.State = flow.Cookie = null;
                flow.Code = query["code"];
                flow.Canceled = query["error"] != null || String.IsNullOrEmpty(flow.Code) || flow.Code.Length > 4096;
                return true;
            }
        }

        Consent PendingConsent(string session)
        {
            lock (phoneLock)
            {
                if (consent == null || !consent.Current || consent.Session != session || consent.Canceled)
                    throw new InvalidDataException("Phone sign-in expired or was canceled.");
                return consent;
            }
        }

        object ReviewConsent(GoogleData data, string session, CancellationToken cancel)
        {
            var flow = PendingConsent(session);
            if (flow.Grant == null)
            {
                if (String.IsNullOrEmpty(flow.Code)) throw new InvalidDataException("Complete phone sign-in first.");
                var code = flow.Code;
                flow.Code = null;
                var grant = Exchange(flow.Client, new Dictionary<string,string> {
                    {"code", code}, {"code_verifier", flow.Verifier}, {"grant_type", "authorization_code"},
                    {"redirect_uri", flow.Redirect}
                }, cancel);
                flow.Verifier = null;
                var scopes = (grant.scope ?? "").Split(' ');
                if (flow.Purpose == "photos" ? !scopes.Contains(PhotosScope) :
                    String.IsNullOrWhiteSpace(grant.refresh_token) || (flow.Purpose == "drive" ?
                    !scopes.Contains(DriveScope) : !scopes.Contains(ListScope) || !scopes.Contains(EventScope + ".readonly")))
                    throw new InvalidDataException("Check the requested permissions and sign in again.");
                flow.Grant = grant;
            }
            if (flow.Purpose == "photos") return ReviewPhotos(flow, cancel);
            if (flow.Purpose == "drive")
                return new { status = "googleOptions", purpose = "drive", choices = new string[0],
                    hasSheet = data.drive != null && data.drive.shoppingSheet != null };
            if (flow.Choices == null) flow.Choices = ListCalendars(flow.Grant.access_token, cancel);
            if (flow != PendingConsent(session) || !flow.Choices.Any(c => c.primary))
                throw new InvalidDataException("Check the sign-in session.");
            return new {
                status = "googleOptions", purpose = flow.Purpose,
                choices = flow.Choices.Select(c => new { c.key, c.name }).ToArray()
            };
        }

        void WaitForPicker(Consent flow, Session response)
        {
            var schedule = response.pollingConfig ?? new Session.Polling();
            double delay = Math.Max(0.25, Seconds(schedule.pollInterval, 5));
            flow.CheckAfter = DateTime.UtcNow.AddSeconds(delay);
            var end = DateTime.UtcNow.AddSeconds(Seconds(schedule.timeoutIn, 600));
            flow.PickerEnd = end < flow.Until ? end : flow.Until;
        }

        // Google gives the phone its own picker URL. The selected media URLs,
        // credentials and image bytes stay on the display during this import.
        object ReviewPhotos(Consent flow, CancellationToken cancel)
        {
            if (flow.Picker == null)
            {
                Session session;
                var opened = OpenSelection(flow.PhotoLimit, flow.Grant, cancel, out session);
                try
                {
                    PickerAddress(session);
                    lock (phoneLock)
                    {
                        if (flow != PendingConsent(flow.Session)) throw new InvalidDataException("Check the setup session.");
                        WaitForPicker(flow, session);
                        flow.Photos = opened;
                        flow.Picker = session;
                    }
                }
                catch { ClosePicker(opened); throw; }
            }
            var photos = flow.Photos;
            if (photos == null || DateTime.UtcNow >= flow.PickerEnd)
                throw new InvalidDataException("Start a new selection.");
            if (photos.Images.Count == 0 && DateTime.UtcNow >= flow.CheckAfter)
            {
                var check = Decode<Session>(Send("GET", photos.Url, photos.Token, null, cancel));
                if (check.id != flow.Picker.id) throw new InvalidDataException("Check the photo selection.");
                if (check.mediaItemsSet)
                    flow.PhotoSkipped = ReadSelectedPhotos(photos, check.id, flow.PhotoLimit, cancel);
                else WaitForPicker(flow, check);
            }
            if (flow != PendingConsent(flow.Session)) throw new InvalidDataException("Check the setup session.");
            return new { status = "googleOptions", purpose = "photos", choices = new string[0],
                picker = photos.Images.Count == 0 ? PickerAddress(flow.Picker) : null,
                delay = (int)Math.Max(750, (flow.CheckAfter - DateTime.UtcNow).TotalMilliseconds),
                count = photos.Images.Count, skipped = flow.PhotoSkipped };
        }

        object ClaimPhonePhotos(GoogleCommand command)
        {
            lock (phoneLock)
            {
                var flow = PendingConsent(command.key);
                if (flow.Purpose != "photos" || flow.Photos == null || selection != null ||
                    flow.Photos.Images.Count == 0 || flow.Photos.Images.Count > command.limit)
                    throw new InvalidDataException("Check available album space and the photo selection.");
                selection = flow.Photos;
                selection.PhoneGrant = command.key;
                flow.Photos = null;
                return new { count = selection.Images.Count, skipped = flow.PhotoSkipped };
            }
        }

        void FinishPhonePhotos(GoogleData data, GoogleCommand command)
        {
            lock (phoneLock)
            {
                if (PendingConsent(command.key).Purpose != "photos" || command.replace)
                    throw new InvalidDataException("Check the setup session.");
                CommitPhotos(data, command);
                StopConsent(command.key);
            }
        }

        void ShareDrive(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var flow = PendingConsent(command.key);
            if (flow.Purpose != "drive" || flow.Grant == null || (data.drive != null && data.drive.webClient == null))
                throw new InvalidDataException("Confirm access to the owner's Drive first.");
            if (command.file != null)
            {
                if (data.drive != null && data.drive.shoppingSheet != null)
                    throw new InvalidDataException("This display already has a shopping sheet.");
                var range = OwnedRange(command.file, flow.Grant.access_token, cancel);
                ReadShoppingRows(range, flow.Grant.access_token, cancel);
            }
            if (flow != PendingConsent(command.key)) throw new InvalidDataException("Phone sign-in expired.");
            PrepareDrive(data, flow.Grant, cancel);
            data.drive.webClient = flow.Client;
            if (command.file != null) data.drive.shoppingSheet = command.file;
            cancel.ThrowIfCancellationRequested();
            lock (phoneLock)
            {
                if (flow != PendingConsent(command.key)) throw new InvalidDataException("Phone sign-in expired.");
                Save(data);
                Remember(data.drive, flow.Grant);
                StopConsent();
            }
        }

        void ShareConsent(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var flow = PendingConsent(command.key);
            if (flow.Grant == null || flow.Choices == null || command.keys == null || command.keys.Length == 0)
                throw new InvalidDataException("Choose calendars first.");
            var primary = flow.Choices.First(c => c.primary).id;
            var previous = data.accounts.FirstOrDefault(a => a.name == primary);
            if (previous != null && previous.webClient == null)
                throw new InvalidDataException("Use Windows to manage this account.");
            var choices = flow.Choices.Where(c => command.keys.Contains(c.key)).ToList();
            if (choices.Count != command.keys.Length || choices.Any(c =>
                data.accounts.Where(a => a != previous).SelectMany(a => a.calendars).Any(s => s.selected && s.id == c.id)))
                throw new InvalidDataException("Check the selected calendars.");
            var account = new CalendarAccount {
                key = previous == null ? Key() : previous.key, name = primary, editAccess = false,
                webClient = flow.Client, refreshToken = flow.Grant.refresh_token, calendars = new List<CalendarSource>()
            };
            foreach (var source in choices)
            {
                var old = previous == null ? null : previous.calendars.FirstOrDefault(c => c.id == source.id);
                var chosen = old ?? source;
                chosen.selected = true;
                chosen.allowEdits = false;
                account.calendars.Add(chosen);
            }
            if (previous != null) data.accounts.Remove(previous);
            data.accounts.Add(account);
            cancel.ThrowIfCancellationRequested();
            lock (phoneLock)
            {
                if (flow != PendingConsent(command.key)) throw new InvalidDataException("Phone sign-in expired.");
                Save(data);
                Remember(account, flow.Grant);
                StopConsent();
            }
        }
    }
}

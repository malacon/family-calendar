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
    // A web client is separate from the desktop client. The paired phone
    // or the native PC file picker supplies the export. The file, code
    // exchange and saved grant stay outside the dashboard WebView.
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
            public string ColorLink, Email;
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

        // A display can be provisioned before any person has authorized Google.
        // Never use a different Windows user's file or a previous home address.
        GoogleClient ReadColorClient(string selected, string redirect)
        {
            WebClient web = null;
            try
            {
                var source = new FileInfo(selected ?? Path.Combine(root, "Google", "phone-colors.bin"));
                if (source.Exists && source.Length <= 65536)
                {
                    var content = selected != null ? File.ReadAllText(selected) :
                        Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(source.FullName),
                            null, DataProtectionScope.CurrentUser));
                    web = json.Deserialize<WebFile>(content).web;
                }
            }
            catch (Exception) { /* No file names or client secrets in errors. */ }
            if (web == null || web.redirect_uris == null || !web.redirect_uris.Contains(redirect))
            {
                if (selected == null) return null;
                throw new InvalidDataException("Choose a Web application JSON registered for the exact redirect URI shown here.");
            }
            var client = new GoogleClient { client_id = web.client_id, client_secret = web.client_secret };
            if (ValidClient(client)) return client;
            if (selected == null) return null;
            throw new InvalidDataException("Choose the downloaded Google Web application JSON.");
        }

        // Scanning this link can only start consent for the account chosen at
        // the wall. It is not a pairing or a grant to administer the household.
        object BeginPhoneColors(GoogleData data, GoogleCommand command, string clientFile)
        {
            var email = ColorEmail(command);
            if (String.IsNullOrEmpty(command.key) || String.IsNullOrEmpty(command.file))
                throw new InvalidDataException("Start private phone sharing first.");
            var redirect = command.file + "/google-return";
            var client = data.colorAccounts.Select(a => a.webClient).FirstOrDefault(c => c != null) ??
                data.accounts.Select(a => a.webClient).FirstOrDefault(c => c != null) ??
                (data.drive == null ? null : data.drive.webClient);
            if (clientFile != null || client == null) client = ReadColorClient(clientFile, redirect);
            lock (phoneLock)
            {
                if (consent != null && consent.Current && consent.Session != command.key)
                    throw new InvalidDataException("Finish the other phone sign-in first.");
                StopConsent();
                if (client == null) return new { redirect };
                var flow = new Consent {
                    Session = command.key, Purpose = "colors", Client = client, Email = email,
                    Redirect = redirect, Until = DateTime.UtcNow.AddMinutes(10), ColorLink = Nonce()
                };
                consent = flow;
                flow.Expiry = new Timer(_ => {
                    lock (phoneLock) { if (consent == flow) StopConsent(); }
                }, null, 600000, Timeout.Infinite);
                return new { redirect, url = command.file + "/google-colors/" + flow.ColorLink };
            }
        }

        public string PhoneColorStatus(string session)
        {
            lock (phoneLock)
            {
                if (consent == null || !consent.Current || consent.Session != session || consent.Purpose != "colors")
                    return "expired";
                if (consent.Canceled) return "canceled";
                return consent.Code != null ? "ready" : "waiting";
            }
        }

        // Separate, script-free landing page. Link previews cannot consume the
        // sign-in and this browser never opens the companion or sees its data.
        public byte[] PhoneColorPage(string path, HttpListenerResponse response, bool secure)
        {
            string title, detail, action = "";
            response.StatusCode = 200;
            if (path == "/google-colors/returned" || path == "/google-colors/canceled")
            {
                bool canceled = path == "/google-colors/canceled";
                title = canceled ? "Sign-in canceled" : "Return to the display";
                detail = canceled ? "Scan a new code to try again." : "Check the calendar color sync status there. You can close this tab.";
            }
            else
            {
                lock (phoneLock)
                {
                    var flow = consent;
                    string link = flow == null ? null : flow.ColorLink;
                    if (String.IsNullOrEmpty(link) || !flow.Current ||
                        (path != "/google-colors/" + link && path != "/google-colors/" + link + "/start"))
                    {
                        response.StatusCode = 410;
                        title = "Code no longer available";
                        detail = "Start a new phone sign-in on the display.";
                    }
                    else if (path.EndsWith("/start", StringComparison.Ordinal))
                    {
                        flow.ColorLink = null;
                        response.StatusCode = 303;
                        response.RedirectLocation = ConsentUrl(flow, response, secure);
                        return null;
                    }
                    else
                    {
                        title = "Match calendar colors";
                        detail = "Choose the account shown on your family display. Google asks to manage your calendar list. The display saves this permission and replaces colors on matching calendars. This does not share your events or pair this phone.";
                        action = "<a class=\"color-continue\" href=\"/google-colors/" + link + "/start\">Continue to Google</a>";
                    }
                }
            }
            return Encoding.UTF8.GetBytes("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
                "<title>Family Calendar</title><link rel=\"stylesheet\" href=\"/phone.css\"><main id=\"phone\"><section class=\"checklist\">" +
                "<div class=\"eyebrow\">Family Calendar</div><h1>" + title + "</h1><p>" + detail + "</p>" + action + "</section></main></html>");
        }

        void FinishPhoneColors(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var flow = PendingConsent(command.key);
            if (flow.Purpose != "colors") throw new InvalidDataException("Start color setup first.");
            ExchangeConsent(flow, cancel);
            var entries = ReadColors(flow.Grant.access_token, flow.Email, cancel);
            ColorAccount account;
            lock (phoneLock)
            {
                cancel.ThrowIfCancellationRequested();
                if (flow != PendingConsent(command.key)) throw new InvalidDataException("Color sign-in expired.");
                account = SaveColorAccount(data, entries.First(e => e.primary).id, flow.Grant, flow.Client);
                StopConsent();
            }
            ApplyColors(data, account, command.colors, entries, cancel);
            Save(data);
        }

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
                return parser.Serialize(new { url = ConsentUrl(flow, response, secure) });
            }
        }

        static string ConsentUrl(Consent flow, HttpListenerResponse response, bool secure)
        {
            flow.Verifier = Nonce();
            flow.State = Nonce();
            flow.Cookie = Nonce();
            response.AppendHeader("Set-Cookie", "family-consent=" + flow.Cookie +
                "; Path=/google-return; Max-Age=600; HttpOnly; SameSite=Lax" + (secure ? "; Secure" : ""));
            string challenge;
            using (var hash = SHA256.Create())
                challenge = Base64Url(hash.ComputeHash(Encoding.ASCII.GetBytes(flow.Verifier)));
            return "https://accounts.google.com/o/oauth2/v2/auth?client_id=" + Q(flow.Client.client_id) +
                "&response_type=code&redirect_uri=" + Q(flow.Redirect) +
                "&scope=" + Q(flow.Purpose == "photos" ? PhotosScope :
                    flow.Purpose == "colors" ? ColorScope :
                    flow.Purpose == "drive" ? DriveScope : ListScope + " " + EventScope + ".readonly") +
                "&access_type=" + (flow.Purpose == "photos" ? "online" : "offline") +
                "&prompt=consent%20select_account&state=" + flow.State +
                "&code_challenge_method=S256&code_challenge=" + challenge;
        }

        public bool ReturnConsent(NameValueCollection query, Cookie browser, out string landing)
        {
            landing = "/#google";
            lock (phoneLock)
            {
                var flow = consent;
                if (flow == null || !flow.Current || browser == null || browser.Value != flow.Cookie ||
                    String.IsNullOrEmpty(flow.State) || query["state"] != flow.State) return false;
                flow.State = flow.Cookie = null;
                flow.Code = query["code"];
                flow.Canceled = query["error"] != null || String.IsNullOrEmpty(flow.Code) || flow.Code.Length > 4096;
                if (flow.Purpose == "colors") landing = flow.Canceled ? "/google-colors/canceled" : "/google-colors/returned";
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

        void ExchangeConsent(Consent flow, CancellationToken cancel)
        {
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
                    !scopes.Contains(DriveScope) : flow.Purpose == "colors" ? !scopes.Contains(ColorScope) :
                    !scopes.Contains(ListScope) || !scopes.Contains(EventScope + ".readonly")))
                    throw new InvalidDataException("Check the requested permissions and sign in again.");
                flow.Grant = grant;
            }
        }

        object ReviewConsent(GoogleData data, string session, CancellationToken cancel)
        {
            var flow = PendingConsent(session);
            if (flow.Purpose == "colors") throw new InvalidDataException("Finish color setup on the display.");
            ExchangeConsent(flow, cancel);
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

using System;
using System.Collections.Generic;
using System.Threading;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace WarmModern
{
    internal sealed class GoogleCommand
    {
        public GoogleChange change { get; set; }
        public string sourceKey { get; set; }
        public string destinationKey { get; set; }
        public Dictionary<string, string> colors { get; set; }
        public string file { get; set; }
        public string eventId { get; set; }
        public string[] memberIds { get; set; }
        public bool series { get; set; }
        public bool changeLabel { get; set; }
        public bool replace { get; set; }
        public string[] keys { get; set; }
        public int index { get; set; }
        public int limit { get; set; }
        public string content { get; set; }
        public string name { get; set; }
        public string key { get; set; }
        public string personId { get; set; }
        public bool meals { get; set; }
        public bool editable { get; set; }
        public bool? familyDefault { get; set; }
        public string session { get; set; }
        public string email { get; set; }
        public string role { get; set; }
        public string version { get; set; }
        public string timeZone { get; set; }
        public string action { get; set; }
    }

    internal sealed class GoogleClient
    {
        public string client_id { get; set; }
        public string client_secret { get; set; }
    }

    internal class GoogleGrant
    {
        public string key { get; set; }
        public string refreshToken { get; set; }
        public GoogleClient webClient { get; set; }
    }

    internal sealed class GoogleData
    {
        public List<CalendarAccount> accounts { get; set; }
        public List<ColorAccount> colorAccounts { get; set; }
        public List<AlbumPhoto> photos { get; set; }
        public GoogleData() { accounts = new List<CalendarAccount>(); photos = new List<AlbumPhoto>(); colorAccounts = new List<ColorAccount>(); }
        public GoogleClient client { get; set; }
        public DriveGrant drive { get; set; }
    }

    // Only the native host can read the desktop client and the account grants.
    // Keep these files outside Data so backups and recovery never contain them.
    internal sealed partial class GoogleService
    {
        readonly string root;
        readonly string file;
        readonly object gate = new object();
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 24 * 1024 * 1024 };

        // Released builds carry Family Calendar's own desktop client, so a
        // household only signs in. A client the household chose itself wins,
        // because its saved sign-ins belong to that client.
        // https://developers.google.com/identity/protocols/oauth2/native-app
        const string ClientResource = "GoogleClient.json";
        readonly GoogleClient included;

        GoogleClient Desktop(GoogleData data) { return data.client ?? included; }

        GoogleClient ReadIncluded()
        {
#if TEST_BUILD
            string path = Path.Combine(root, "google-included.json");
            return File.Exists(path) ? ReadClient(path) : null;
#else
            using (var source = typeof(GoogleService).Assembly.GetManifestResourceStream(ClientResource))
            {
                if (source == null) return null;
                using (var reader = new StreamReader(source))
                {
                    var client = json.Deserialize<DesktopFile>(reader.ReadToEnd()).installed;
                    return ValidClient(client) ? client : null;
                }
            }
#endif
        }

        public GoogleService(string root)
        {
            this.root = root;
            file = Path.Combine(root, "Google", "connections.bin");
            included = ReadIncluded();
        }

        sealed class DesktopFile { public GoogleClient installed { get; set; } }

        static bool ValidClient(GoogleClient client)
        {
            return client != null && client.client_id != null &&
                Regex.IsMatch(client.client_id, @"\A[A-Za-z0-9_-]{1,200}\.apps\.googleusercontent\.com\z") &&
                !String.IsNullOrWhiteSpace(client.client_secret) && client.client_secret.Length <= 512;
        }

        GoogleClient ReadClient(string path)
        {
            try
            {
                var info = new FileInfo(path);
                if (info.Exists && info.Length <= 65536)
                {
                    var client = json.Deserialize<DesktopFile>(File.ReadAllText(path)).installed;
                    if (ValidClient(client)) return client;
                }
            }
            catch (Exception) { /* Do not echo a path, JSON or secret in an error. */ }
            throw new InvalidDataException("Choose the JSON file for a Google OAuth client of type Desktop app.");
        }

        GoogleData Read()
        {
            if (!File.Exists(file)) return new GoogleData();
            try
            {
                if (new FileInfo(file).Length > 32 * 1024 * 1024) throw new InvalidDataException();
                var bytes = ProtectedData.Unprotect(File.ReadAllBytes(file), null, DataProtectionScope.CurrentUser);
                return json.Deserialize<GoogleData>(Encoding.UTF8.GetString(bytes));
            }
            catch (Exception)
            {
                throw new InvalidDataException("Windows could not unlock the saved calendars. Check your Windows account.");
            }
        }

        void Save(GoogleData data)
        {
            try
            {
                var plain = Encoding.UTF8.GetBytes(json.Serialize(data));
                if (plain.Length > 24 * 1024 * 1024) throw new InvalidDataException();
                var bytes = ProtectedData.Protect(plain, null, DataProtectionScope.CurrentUser);
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                LocalStore.Replace(file, null, output => output.Write(bytes, 0, bytes.Length));
            }
            catch (Exception)
            {
                throw new InvalidDataException("Windows could not save the protected Google data. Check disk space and try again.");
            }
        }

        CancellationTokenSource current;
        public void Cancel()
        {
            var active = Interlocked.CompareExchange(ref current, null, null);
            try { if (active != null) active.Cancel(); } catch (ObjectDisposedException) {}
        }

        public object Run(GoogleCommand command, string clientFile)
        {
            lock (gate)
            using (var stop = new CancellationTokenSource())
            {
                Interlocked.Exchange(ref current, stop);
                try { return Execute(command, clientFile, stop.Token); }
                catch (GoogleFailure) { throw; }
                catch (InvalidDataException) { throw; }
                catch (OperationCanceledException) { throw new InvalidDataException("Google connection canceled."); }
                catch (Exception) { throw new InvalidDataException("Google could not connect. Check your settings and try again."); }
                finally { Interlocked.Exchange(ref current, null); }
            }
        }

        static void RequireUnusedClient(GoogleData data)
        {
            if (data.colorAccounts.Count > 0) throw new InvalidDataException("Stop calendar color syncing before changing the desktop client.");
            if (data.drive != null && data.drive.webClient == null) throw new InvalidDataException("Disconnect Google Drive before changing the desktop client.");
            if (data.accounts.Exists(a => a.webClient == null && !a.link)) throw new InvalidDataException("Disconnect your accounts first.");
        }

        object Execute(GoogleCommand command, string clientFile, CancellationToken cancel)
        {
            if (command.action == "downloadGooglePhoto") return DownloadPhoto(command.index, cancel);
            if (command.action == "stageGooglePhoto") return StagePhoto(command.content);
            var data = Read();
            switch (command.action)
            {
                case "beginGoogle": return ReserveConsent(data, command);
                case "beginPhoneColors": return BeginPhoneColors(data, command, clientFile);
                case "finishPhoneColors": FinishPhoneColors(data, command, cancel); break;
                case "reviewGoogle": return ReviewConsent(data, command.key, cancel);
                case "shareDrive": ShareDrive(data, command, cancel); break;
                case "shareGoogle": ShareConsent(data, command, cancel); break;
                case "status": ReconcilePhotos(data); break;
                case "connectDrive": ConnectDrive(data, cancel, false); break;
                case "reconnectDrive": ConnectDrive(data, cancel, true); break;
                case "disconnectDrive":
                    if (data.drive != null)
                    {
                        access.Remove(data.drive.key);
                        driveFiles.Clear();
                        data.drive = null;
                        Save(data);
                    }
                    break;
                case "openDrive":
                    if (data.drive == null) throw new InvalidDataException("Connect Drive first.");
                    OpenBrowser("https://drive.google.com/drive/folders/" + Q(data.drive.folder));
                    break;
                case "createPersonal":
                case "openPersonal":
                case "unlinkPersonal": PersonalRequest(data, command, cancel); break;
                case "personalRead":
                case "personalPublish": return PersonalRequest(data, command, cancel);
                case "linkShopping":
                case "unlinkShopping": ShoppingRequest(data, command, cancel); break;
                case "shoppingRead":
                case "shoppingAppend": return ShoppingRequest(data, command, cancel);
                case "driveList":
                case "driveRead":
                case "driveAppend":
                case "drivePublish": return DriveRequest(data, command, cancel);
                case "setupPage": OpenGoogleHelp(command.key); break;
                case "claimPhonePhotos": return ClaimPhonePhotos(command);
                case "finishPhonePhotos": FinishPhonePhotos(data, command); break;
                case "pickGooglePhotos": return PickPhotos(data, command.limit, cancel);
                case "captionPhoto":
                case "removePhoto": EditPhoto(data, command); break;
                case "finishPhotos":
                    if (command.key != null) throw new InvalidDataException("Use this display's selection.");
                    CommitPhotos(data, command); break;
                case "endGooglePhotos": EndSelection(data); return null;
                case "refresh": Refresh(data, cancel); break;
                case "connectColors": ConnectColors(data, command, cancel); break;
                case "syncColors": SyncColors(data, command, cancel); break;
                case "stopColors":
                    if (data.colorAccounts.RemoveAll(a => a.key == command.key) > 0) access.Remove(command.key);
                    Save(data);
                    break;
                case "createCalendar": CreateCalendar(data, command, cancel); break;
                case "calendarAccess": return CalendarAccess(data, command, cancel);
                case "forgetRecipient":
                    var owner = SetupAccount(data, command);
                    if (owner.recipients != null) owner.recipients.Remove(command.personId);
                    Save(data);
                    break;
                case "endCalendarSetup":
                    if (setupSession == command.session) setupGrant = null;
                    break;
                case "readSeries": return ReadSeries(data, command, cancel);
                case "move": return MoveEvent(data, command, cancel);
                case "updateSeries":
                case "delete":
                case "update":
                case "create": return SubmitChange(data, command, cancel);
                case "disconnect":
                    if (setupAccount == command.key) setupGrant = null;
                    var removed = data.accounts.FirstOrDefault(a => a.key == command.key);
                    if (removed != null) {
                        foreach (var colors in data.colorAccounts.Where(a => a.name == removed.name)) access.Remove(colors.key);
                        data.colorAccounts.RemoveAll(a => a.name == removed.name);
                    }
                    data.accounts.RemoveAll(a => a.key == command.key);
                    Save(data);
                    access.Remove(command.key);
                    break;
                case "labelEvent": LabelEvent(data, command); break;
                case "reassign":
                    foreach (var account in data.accounts)
                    {
                        if (account.recipients != null) account.recipients.Remove(command.key);
                        foreach (var source in account.calendars)
                            if (source.selected) Reassign(source, command.key, command.personId);
                    }
                    Save(data);
                    break;
                case "hide": Hide(data, command.key); break;
                case "show": Show(data, command, cancel); break;
                case "addLink": AddLink(data, command, cancel); break;
                case "connect": Connect(data, command, cancel); break;
                case "configure":
                    RequireUnusedClient(data);
                    if (clientFile != null)
                    {
                        data.client = ReadClient(clientFile);
                        Save(data);
                    }
                    break;
                case "useIncluded":
                    if (included == null) throw new InvalidDataException("This build has no Google sign-in of its own.");
                    RequireUnusedClient(data);
                    data.client = null;
                    Save(data);
                    break;
                default: throw new InvalidDataException("Unknown Google action.");
            }
            return Connections(data);
        }
    }
}

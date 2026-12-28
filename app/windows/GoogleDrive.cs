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
    internal sealed class DriveGrant : GoogleGrant
    {
        public string folder { get; set; }
        public string shoppingSheet { get; set; }
        public List<PersonalLink> personal { get; set; }
        public DriveGrant() { personal = new List<PersonalLink>(); }
        public string report { get; set; }
        public string pendingReport { get; set; }
    }

    // The WebView has no general Drive requests. It can list a single folder,
    // read listed batches, append new ones and replace one generated report.
    internal sealed partial class GoogleService
    {
        const string DriveScope = Scope + "drive.file";
        const string DriveApi = "https://www.googleapis.com/drive/v3/files";
        const string DriveUpload = "https://www.googleapis.com/upload/drive/v3/files";
        const string FolderType = "application/vnd.google-apps.folder";
        const string Report = "Groceries.md";
        static readonly Regex BatchName = new Regex(@"\Achanges-[a-zA-Z0-9_-]{1,64}-[0-9]{1,16}-[0-9]{1,16}\.json\z");
        static readonly Regex FileId = new Regex(@"\A[a-zA-Z0-9_-]{1,256}\z");
        readonly HashSet<string> driveFiles = new HashSet<string>();
        string listedDrive, driveMarkdown;

        sealed class DriveFile
        {
            public string id { get; set; }
            public string name { get; set; }
            public string version { get; set; }
            public string mimeType { get; set; }
            public string[] parents { get; set; }
            public bool trashed { get; set; }
            public bool ownedByMe { get; set; }
        }
        sealed class ReservedIds
        {
            public string[] ids { get; set; }
        }
        sealed class FileList
        {
            public string nextPageToken { get; set; }
            public bool incompleteSearch { get; set; }
            public DriveFile[] files { get; set; }
        }

        HttpContent DriveJson(object data)
        {
            return new StringContent(json.Serialize(data), Encoding.UTF8, "application/json");
        }

        void ConnectDrive(GoogleData data, CancellationToken cancel, bool reconnect)
        {
            if (reconnect != (data.drive != null)) throw new InvalidDataException("Check the current Drive connection and try again.");
            if (data.drive != null && data.drive.webClient != null)
                throw new InvalidDataException("Reconnect this Drive from the phone.");
            Tokens grant = SignIn(Desktop(data), DriveScope, cancel);
            PrepareDrive(data, grant, cancel);
            Save(data);
            Remember(data.drive, grant);
        }

        void PrepareDrive(GoogleData data, Tokens grant, CancellationToken cancel)
        {
            if (!(grant.scope ?? "").Split(' ').Contains(DriveScope) || String.IsNullOrEmpty(grant.refresh_token))
                throw new InvalidDataException("Google Drive needs permission to create and reopen its own files.");
            if (data.drive != null)
            {
                // A shared link or editor role doesn't make someone the household owner.
                // Keep the existing grant untouched until the original folder is verified.
                try { CheckOwner(data.drive, grant.access_token, cancel); }
                catch (GoogleFailure ex)
                {
                    if (ex.Status == 404 || ex.Status == 403)
                        throw new InvalidDataException("Sign in as the owner of the original Drive folder and check that it still exists.");
                    throw;
                }
                data.drive.refreshToken = grant.refresh_token;
                return;
            }
            var content = DriveJson(new { name = "Family Calendar - Groceries", mimeType = FolderType });
            var folder = Decode<DriveFile>(Send("POST", DriveApi + "?fields=id,mimeType", grant.access_token, content, cancel));
            if (!FileId.IsMatch(folder.id ?? "") || folder.mimeType != FolderType)
                throw new InvalidDataException("Google Drive did not confirm the new folder.");
            data.drive = new DriveGrant { key = Key(), refreshToken = grant.refresh_token, folder = folder.id };
        }

        object DriveRequest(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var drive = data.drive;
            if (drive == null || drive.key != command.key)
                throw new InvalidDataException("This household is not linked to the active Drive folder.");
            var previous = drive.refreshToken;
            var previousReport = drive.report;
            try
            {
                return Authorized<object>(data, drive, cancel, token => {
                    if (command.action == "driveList") return ListBatches(drive, token, cancel);
                    if (listedDrive != drive.key) throw new InvalidDataException("Open this Drive folder again.");
                    if (command.action == "driveRead")
                    {
                        if (!driveFiles.Contains(command.file)) throw new InvalidDataException("This change file is not in the household folder.");
                        var bytes = Send("GET", DriveApi + "/" + Q(command.file) + "?alt=media", token, null, cancel);
                        if (bytes.Length > 512 * 1024) throw new InvalidDataException("A change file is too large.");
                        return new UTF8Encoding(false, true).GetString(bytes);
                    }
                    if (command.action == "drivePublish" && drive.report == null && drive.pendingReport == null)
                    {
                        // Reserve and durably record the identity before creating the report.
                        // A lost upload reply can then be recovered without adopting a namesake.
                        var reserved = Decode<ReservedIds>(Send("GET", DriveApi + "/generateIds?count=1&space=drive", token, null, cancel));
                        if (reserved.ids == null || reserved.ids.Length != 1 || !FileId.IsMatch(reserved.ids[0] ?? ""))
                            throw new InvalidDataException("Drive could not reserve a shopping list file. Try again.");
                        drive.pendingReport = reserved.ids[0];
                        Save(data);
                    }
                    return WriteDrive(drive, command, token, cancel);
                });
            }
            catch (GoogleFailure ex)
            {
                if (ex.Status == 404) throw new InvalidDataException("The Drive folder or a change file is missing. Restore it or check the account.");
                throw;
            }
            finally
            {
                if (previous != drive.refreshToken || previousReport != drive.report) Save(data);
            }
        }

        void CheckOwner(DriveGrant drive, string token, CancellationToken cancel)
        {
            var folder = Decode<DriveFile>(Send("GET", DriveApi + "/" + Q(drive.folder) + "?fields=id,mimeType,trashed,ownedByMe", token, null, cancel));
            if (folder.id != drive.folder || folder.mimeType != FolderType || folder.trashed)
                throw new InvalidDataException("Check the Google Drive folder. Local changes have been kept.");
            if (!folder.ownedByMe)
                throw new InvalidDataException("Sign in as the owner of the original Google Drive folder.");
        }

        object ListBatches(DriveGrant drive, string token, CancellationToken cancel)
        {
            listedDrive = null;
            CheckOwner(drive, token, cancel);
            string query = "'" + drive.folder + "' in parents and trashed = false";
            string url = DriveApi + "?spaces=drive&pageSize=1000&q=" + Q(query)
                + "&fields=" + Q("nextPageToken,incompleteSearch,files(id,name,mimeType,version,parents,trashed)");
            string next = null;
            var tokens = new HashSet<string>();
            var batches = new List<object>();
            driveFiles.Clear();
            driveMarkdown = null;
            do
            {
                var page = Decode<FileList>(Send("GET", url + (next == null ? "" : "&pageToken=" + Q(next)), token, null, cancel));
                if (page.incompleteSearch || page.files == null)
                    throw new InvalidDataException("Drive returned an incomplete folder. Try again.");
                foreach (var file in page.files)
                {
                    if (file == null || file.trashed || !FileId.IsMatch(file.id ?? "") ||
                        file.parents == null || !file.parents.Contains(drive.folder) || String.IsNullOrEmpty(file.version))
                        throw new InvalidDataException("Drive could not confirm the household folder contents.");
                    if (file.name == Report)
                    {
                        if (driveMarkdown != null || file.mimeType != "text/markdown")
                            throw new InvalidDataException("Check for duplicate or replaced Groceries.md files in the Drive folder.");
                        driveMarkdown = file.id;
                    }
                    else if (BatchName.IsMatch(file.name ?? ""))
                    {
                        if (file.mimeType != "application/json" || !driveFiles.Add(file.id))
                            throw new InvalidDataException("Check for invalid or duplicate change files.");
                        batches.Add(new { file.id, file.version });
                    }
                }
                next = page.nextPageToken;
                if (next != null && (!tokens.Add(next) || tokens.Count > 100))
                    throw new InvalidDataException("Google Drive did not finish listing this folder.");
            } while (!String.IsNullOrEmpty(next));
            // A name is not an identity. Never patch a different document
            // that happens to have the same name, even after a restart.
            if (drive.report == null && driveMarkdown != null && driveMarkdown == drive.pendingReport)
            {
                drive.report = driveMarkdown;
                drive.pendingReport = null;
            }
            if (driveMarkdown != drive.report)
                throw new InvalidDataException("Check the original Groceries.md in your Drive folder. Restore its name and location or disconnect and start a new folder.");
            listedDrive = drive.key;
            return batches.ToArray();
        }

        object WriteDrive(DriveGrant drive, GoogleCommand command, string token, CancellationToken cancel)
        {
            bool report = command.action == "drivePublish";
            if (!report && (command.action != "driveAppend" || !BatchName.IsMatch(command.file ?? "")))
                throw new InvalidDataException("Invalid change file name.");
            string name = report ? Report : command.file;
            string mimeType = report ? "text/markdown" : "application/json";
            if (String.IsNullOrEmpty(command.content) || Encoding.UTF8.GetByteCount(command.content) > (report ? 5 * 1024 * 1024 : 512 * 1024))
                throw new InvalidDataException("This Drive file exceeds the supported size.");
            var content = new StringContent(command.content, Encoding.UTF8, mimeType);
            byte[] result;
            const string fields = "&fields=id,version";
            if (report && driveMarkdown != null)
                result = Send("PATCH", DriveUpload + "/" + Q(driveMarkdown) + "?uploadType=media" + fields, token, content, cancel);
            else
            {
                var body = new MultipartContent("related");
                if (report)
                    body.Add(DriveJson(new { id = drive.pendingReport, name, mimeType, parents = new[] { drive.folder } }));
                else
                    body.Add(DriveJson(new { name, mimeType, parents = new[] { drive.folder } }));
                body.Add(content);
                result = Send("POST", DriveUpload + "?uploadType=multipart" + fields, token, body, cancel);
            }
            var file = Decode<DriveFile>(result);
            if (!FileId.IsMatch(file.id ?? "") || String.IsNullOrEmpty(file.version))
                throw new InvalidDataException("Google Drive has not confirmed this upload. Try again.");
            if (report)
            {
                if (file.id != (drive.report ?? drive.pendingReport))
                    throw new InvalidDataException("Google Drive could not confirm the original Groceries.md.");
                drive.report = driveMarkdown = file.id;
                drive.pendingReport = null;
            }
            else driveFiles.Add(file.id);
            return new { file.id, file.version };
        }
    }
}

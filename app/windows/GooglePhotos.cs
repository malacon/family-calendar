using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace WarmModern
{
    internal sealed class AlbumPhoto
    {
        public string id { get; set; }
        public string caption { get; set; }
    }

    internal sealed partial class GoogleService
    {
        const string PhotosScope = Scope + "photospicker.mediaitems.readonly";
        const string Picker = "https://photospicker.googleapis.com/v1/";
        const int MaxPhotos = 100;
        static readonly Regex PictureKey = new Regex(@"\A[a-f0-9]{64}\z");

        sealed class Session
        {
            public string id { get; set; }
            public string pickerUri { get; set; }
            public bool mediaItemsSet { get; set; }
            public Polling pollingConfig { get; set; }
            public sealed class Polling
            {
                public string pollInterval { get; set; }
                public string timeoutIn { get; set; }
            }
        }

        sealed class MediaPage
        {
            public string nextPageToken { get; set; }
            public MediaItem[] mediaItems { get; set; }
            public sealed class MediaItem
            {
                public string type { get; set; }
                public MediaFile mediaFile { get; set; }
            }
            public sealed class MediaFile { public string baseUrl { get; set; } }
        }

        // The picker URL, media URLs and bearer token live only for this import.
        sealed class PendingSelection
        {
            public string Url;
            public string PhoneGrant;
            public string Token;
            public readonly List<string> Images = new List<string>();
            public readonly HashSet<string> Staged = new HashSet<string>();
        }
        PendingSelection selection;

        static double Seconds(string value, double fallback)
        {
            double seconds;
            if (String.IsNullOrEmpty(value)) return fallback;
            if (!value.EndsWith("s", StringComparison.Ordinal) ||
                !Double.TryParse(value.Substring(0, value.Length-1), NumberStyles.AllowDecimalPoint,
                    CultureInfo.InvariantCulture, out seconds))
                throw new GoogleFailure(0, "Invalid waiting time from Google Photos.");
            return seconds;
        }

        static string PickerAddress(Session session)
        {
            Uri picker;
            if (!Uri.TryCreate(session.pickerUri, UriKind.Absolute, out picker) ||
                picker.Scheme != Uri.UriSchemeHttps || !picker.IsDefaultPort || picker.UserInfo.Length != 0 ||
                (picker.Host != "photos.google.com" && picker.Host != "picker.google.com" &&
                 picker.Host != "photospicker.google.com"))
                throw new GoogleFailure(0, "Google returned an unexpected photo picker address.");
            return picker.AbsoluteUri;
        }

        void AwaitSelection(Session session, CancellationToken cancel)
        {
            OpenBrowser(PickerAddress(session));
            var elapsed = Stopwatch.StartNew();
            double end = 900;
            while (!session.mediaItemsSet)
            {
                var schedule = session.pollingConfig ?? new Session.Polling();
                double delay = Math.Max(0.25, Seconds(schedule.pollInterval, 5));
                end = Math.Min(end, elapsed.Elapsed.TotalSeconds + Seconds(schedule.timeoutIn, end));
                if (elapsed.Elapsed.TotalSeconds + delay > end)
                    throw new GoogleFailure(0, "Google Photos timed out. Start a new selection.");
                if (cancel.WaitHandle.WaitOne(TimeSpan.FromSeconds(delay))) cancel.ThrowIfCancellationRequested();
                session = Decode<Session>(Send("GET", selection.Url, selection.Token, null, cancel));
            }
        }

        static string PhotoUrl(string address)
        {
            Uri uri;
            if (!Uri.TryCreate(address, UriKind.Absolute, out uri) || !uri.IsDefaultPort ||
                uri.Scheme != Uri.UriSchemeHttps || uri.UserInfo.Length != 0 ||
                !uri.Host.EndsWith(".googleusercontent.com", StringComparison.OrdinalIgnoreCase) ||
                uri.Query.Length != 0 || uri.Fragment.Length != 0)
                throw new GoogleFailure(0, "Google returned an unexpected photo address.");
            return uri.AbsoluteUri + "=w2300-h2300";
        }

        object PickPhotos(GoogleData data, int limit, CancellationToken cancel)
        {
            if (limit < 1 || limit > MaxPhotos) throw new InvalidDataException("Make room in the photo album first.");
            if (selection != null) EndSelection(data);
            var grant = SignIn(Desktop(data), PhotosScope, cancel, false);
            if (!(grant.scope ?? "").Split(' ').Contains(PhotosScope))
                throw new GoogleFailure(403, "Allow access to the photos you select, then try again.");
            Session session;
            selection = OpenSelection(limit, grant, cancel, out session);
            try
            {
                AwaitSelection(session, cancel);
                int skipped = ReadSelectedPhotos(selection, session.id, limit, cancel);
                return new { count = selection.Images.Count, skipped };
            }
            catch { EndSelection(data); throw; }
        }

        PendingSelection OpenSelection(int limit, Tokens grant, CancellationToken cancel, out Session session)
        {
            if (limit < 1 || limit > MaxPhotos) throw new InvalidDataException("Make room in the photo album first.");
            var config = new { pickingConfig = new { maxItemCount = limit.ToString(CultureInfo.InvariantCulture) } };
            var content = new StringContent(json.Serialize(config), Encoding.UTF8, "application/json");
            session = Decode<Session>(Send("POST", Picker + "sessions", grant.access_token, content, cancel));
            if (String.IsNullOrEmpty(session.id)) throw new GoogleFailure(0, "Could not start Google Photos.");
            return new PendingSelection { Token = grant.access_token, Url = Picker + "sessions/" + Q(session.id) };
        }

        int ReadSelectedPhotos(PendingSelection pending, string id, int limit, CancellationToken cancel)
        {
            var images = new List<string>();
            var seen = new HashSet<string>();
            string next = null;
            int skipped = 0;
            do
            {
                if (!seen.Add(next) || seen.Count > MaxPhotos)
                    throw new GoogleFailure(0, "Google returned an incomplete photo selection.");
                var list = Picker + "mediaItems?sessionId=" + Q(id) + "&pageSize=100" +
                    (next == null ? "" : "&pageToken=" + Q(next));
                var page = Decode<MediaPage>(Send("GET", list, pending.Token, null, cancel));
                foreach (var item in page.mediaItems ?? new MediaPage.MediaItem[0])
                {
                    if (item.type != "PHOTO" || item.mediaFile == null) { skipped++; continue; }
                    if (images.Count >= limit) throw new GoogleFailure(0, "Choose fewer photos.");
                    images.Add(PhotoUrl(item.mediaFile.baseUrl));
                }
                next = page.nextPageToken;
            } while (!String.IsNullOrEmpty(next));
            if (images.Count == 0)
                throw new GoogleFailure(0, "No still photos selected. Choose photos to add to your display.");
            pending.Images.AddRange(images);
            return skipped;
        }

        object DownloadPhoto(int index, CancellationToken cancel)
        {
            if (selection == null || index < 0 || index >= selection.Images.Count)
                throw new InvalidDataException("Start a new Google Photos selection.");
            return Convert.ToBase64String(Send("GET", selection.Images[index], selection.Token, null, cancel));
        }

        string PhotoFolder { get { return Path.Combine(root, "Google", "Pictures"); } }
        string PhotoFile(string key) { return Path.Combine(PhotoFolder, key + ".bin"); }

        // The renderer uses the same bounded, metadata-free JPEG conversion
        // used for file imports. Protect each picture before it touches disk.
        string StagePhoto(string content)
        {
            if (selection == null || selection.Staged.Count >= selection.Images.Count)
                throw new InvalidDataException("Start a new Google Photos selection.");
            byte[] jpeg = Convert.FromBase64String(content);
            string key = LocalStore.ImageKey(jpeg);
            var bytes = ProtectedData.Protect(jpeg, null, DataProtectionScope.CurrentUser);
            Directory.CreateDirectory(PhotoFolder);
            LocalStore.Replace(PhotoFile(key), null, stream => stream.Write(bytes, 0, bytes.Length));
            selection.Staged.Add(key);
            return key;
        }

        public byte[] ReadPhoto(string key)
        {
            if (!PictureKey.IsMatch(key)) return null;
            try
            {
                string path = PhotoFile(key);
                if (new FileInfo(path).Length > 5 * 1024 * 1024) return null;
                return ProtectedData.Unprotect(File.ReadAllBytes(path), null, DataProtectionScope.CurrentUser);
            }
            catch (Exception) { return null; }
        }

        void CommitPhotos(GoogleData data, GoogleCommand command)
        {
            if (selection == null || selection.PhoneGrant != command.key || command.keys == null || command.keys.Length > MaxPhotos ||
                command.keys.Any(key => !selection.Staged.Contains(key)))
                throw new InvalidDataException("Try choosing photos again.");
            var previous = data.photos;
            if (command.replace)
            {
                if (command.keys.Length == 0) throw new InvalidDataException("Choose a new selection first.");
                data.photos = new List<AlbumPhoto>();
            }
            foreach (var key in command.keys.Distinct())
            {
                if (data.photos.Any(p => p.id == key)) continue;
                data.photos.Add(previous.FirstOrDefault(p => p.id == key) ?? new AlbumPhoto { id = key, caption = "" });
            }
            if (data.photos.Count > MaxPhotos) throw new InvalidDataException("Choose fewer photos.");
            Save(data);
            foreach (var old in previous)
                if (!data.photos.Any(p => p.id == old.id)) RemovePhotoFile(old.id);
        }

        void EditPhoto(GoogleData data, GoogleCommand command)
        {
            var photo = data.photos.FirstOrDefault(p => p.id == command.key);
            if (photo == null) throw new InvalidDataException("This photo is no longer in the album.");
            if (command.action == "removePhoto")
            {
                data.photos.Remove(photo);
                Save(data);
                RemovePhotoFile(photo.id);
                return;
            }
            if (command.content == null || command.content.Length > 120)
                throw new InvalidDataException("Use a shorter caption.");
            photo.caption = command.content.Trim();
            Save(data);
        }

        void EndSelection(GoogleData data)
        {
            var pending = selection;
            selection = null;
            if (pending == null) return;
            foreach (string key in pending.Staged)
                if (!data.photos.Any(p => p.id == key)) RemovePhotoFile(key);
            ClosePicker(pending);
        }

        void ClosePicker(PendingSelection pending)
        {
            using (var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5)))
            {
                try { Send("DELETE", pending.Url, pending.Token, null, timeout.Token); }
                catch (Exception) { /* Sessions also expire at Google if cleanup cannot reach it. */ }
            }
        }

        void RemovePhotoFile(string key)
        {
            if (!PictureKey.IsMatch(key)) return;
            try { File.Delete(PhotoFile(key)); }
            catch (IOException) {}
            catch (UnauthorizedAccessException) {}
        }

        // A crash between StagePhoto and CommitPhotos bypasses EndSelection.
        // Only reconcile this app's content-addressed files after successfully
        // unlocking the saved album. Never walk links or local file imports.
        void ReconcilePhotos(GoogleData data)
        {
            if (selection != null || !File.Exists(file) || !Directory.Exists(PhotoFolder)) return;
            try
            {
                if ((File.GetAttributes(PhotoFolder) & FileAttributes.ReparsePoint) != 0) return;
                var used = new HashSet<string>(data.photos.Select(photo => photo.id));
                foreach (string path in Directory.GetFiles(PhotoFolder, "*.bin", SearchOption.TopDirectoryOnly))
                {
                    string key = Path.GetFileNameWithoutExtension(path);
                    if (PictureKey.IsMatch(key) && !used.Contains(key) &&
                        (File.GetAttributes(path) & FileAttributes.ReparsePoint) == 0)
                        RemovePhotoFile(key);
                }
            }
            catch (IOException) {}
            catch (UnauthorizedAccessException) {}
        }
    }
}

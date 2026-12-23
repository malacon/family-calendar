using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace WarmModern
{
    // Profiles are independent. A browser cache eviction or a new app build cannot remove the data.
    internal sealed class LocalStore : IDisposable
    {
        const int MaxDocumentBytes = 12 * 1024 * 1024;
        const int MaxImageBytes = 4 * 1024 * 1024;
        const int MaxMediaFiles = 250;
        static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
        static readonly Regex MediaKey = new Regex(@"\A[0-9a-f]{64}\z");
        static readonly Regex SnapshotKey = new Regex(@"\A(previous|\d{4}-\d{2}-\d{2})\z");
        readonly string data;
        readonly string snapshots;
        readonly Dictionary<string, byte[]> loadedVersions = new Dictionary<string, byte[]>();
        public readonly string Pictures;
        int wrongPins;
        DateTime retryPinAfter;
        string PinFile { get { return Path.Combine(data, "settings-pin.bin"); } }
        public bool HasPin { get { return File.Exists(PinFile); } }

        // A touch-screen guard for settings on this PC, independent of portable
        // backups and the household. Windows sign-in remains the security control.
        public void CheckPin(string pin)
        {
            if (!HasPin) return;
            if (DateTime.UtcNow < retryPinAfter)
                throw new InvalidDataException("Wait a minute before trying the PIN again.");
            var bytes = ProtectedData.Unprotect(File.ReadAllBytes(PinFile), null, DataProtectionScope.CurrentUser);
            if (Utf8.GetString(bytes) != pin)
            {
                if (++wrongPins >= 5) { wrongPins = 0; retryPinAfter = DateTime.UtcNow.AddMinutes(1); }
                throw new InvalidDataException("Check the PIN and try again.");
            }
            wrongPins = 0;
        }

        public void SetPin(string current, string next)
        {
            CheckPin(current);
            if (next == "") { File.Delete(PinFile); return; }
            if (next == null || !Regex.IsMatch(next, @"\A[0-9]{4,8}\z"))
                throw new InvalidDataException("Choose a PIN of 4 to 8 digits.");
            var bytes = ProtectedData.Protect(Utf8.GetBytes(next), null, DataProtectionScope.CurrentUser);
            Replace(PinFile, null, output => output.Write(bytes, 0, bytes.Length));
        }
        ZipArchive pendingImport;

        public LocalStore(string root)
        {
            data = Directory.CreateDirectory(Path.Combine(root, "Data")).FullName;
            snapshots = Directory.CreateDirectory(Path.Combine(data, "Recovery")).FullName;
            Pictures = Directory.CreateDirectory(Path.Combine(data, "Pictures")).FullName;
        }

        static string Profile(string name)
        {
            if (name != "demo" && name != "family")
                throw new InvalidDataException("Choose a valid calendar first.");
            return name;
        }

        string Document(string profile) { return Path.Combine(data, Profile(profile) + ".json"); }

        // The window needs its border style before the first paint, even if a
        // damaged household needs recovery. This preference belongs to this PC.
        public bool LaunchFullscreen
        {
            get { return !File.Exists(Path.Combine(data, "open-windowed")); }
            set
            {
                string path = Path.Combine(data, "open-windowed");
                if (value) { if (File.Exists(path)) File.Delete(path); }
                else if (!File.Exists(path)) Replace(path, null, stream => WriteText(stream, "windowed"));
            }
        }

        // This choice belongs to the display. A household backup cannot turn
        // on network access or choose a subscription on a different PC.
        public string CookbookReader
        {
            get
            {
                string path = Path.Combine(data, "cookbook-reader.txt");
                if (!File.Exists(path) || new FileInfo(path).Length > 16) return "off";
                string value = File.ReadAllText(path);
                return value == "openai" || value == "claude" ? value : "off";
            }
            set
            {
                string path = Path.Combine(data, "cookbook-reader.txt");
                if (value == "off") { File.Delete(path); return; }
                if (value != "openai" && value != "claude")
                    throw new InvalidDataException("Choose a cookbook reader.");
                Replace(path, null, stream => WriteText(stream, value));
            }
        }

        string Snapshot(string profile, string key)
        {
            if (key == null || !SnapshotKey.IsMatch(key)) throw new InvalidDataException("Unknown recovery copy.");
            return Path.Combine(snapshots, Profile(profile) + "-" + key + ".json");
        }

        public string Active
        {
            get
            {
                string path = Path.Combine(data, "active.txt");
                // The small profile selector is only a preference. If it was
                // damaged, favor the real household, including its recovery copies.
                if (File.Exists(path) && new FileInfo(path).Length <= 32)
                {
                    try
                    {
                        string value = File.ReadAllText(path, Utf8).Trim();
                        if (value == "family" || value == "demo") return value;
                    }
                    catch (DecoderFallbackException) { }
                }
                return Exists("family") ? "family" : "demo";
            }
            set
            {
                Replace(Path.Combine(data, "active.txt"), null, stream => WriteText(stream, Profile(value)));
            }
        }

        public bool Exists(string profile)
        {
            return File.Exists(Document(profile)) || History(profile).Length > 0;
        }

        public string Read(string profile, string key)
        {
            string path = key == null ? Document(profile) : Snapshot(profile, key);
            if (key != null)
            {
                using (FileStream source = File.OpenRead(path)) return ReadText(source);
            }
            // Opening a recovery copy must never change the version we expect
            // to find on disk for the active calendar.
            loadedVersions.Remove(profile);
            if (!File.Exists(path))
            {
                loadedVersions[profile] = null;
                if (History(profile).Length > 0)
                    throw new InvalidDataException("The calendar file is missing. A recovery copy is available.");
                return null;
            }
            using (FileStream source = File.OpenRead(path))
            {
                byte[] bytes = ReadLimited(source, MaxDocumentBytes);
                using (var sha = SHA256.Create()) loadedVersions[profile] = sha.ComputeHash(bytes);
                return Utf8.GetString(bytes).TrimStart('\uFEFF');
            }
        }

        // Another copy of the program normally activates the first window.
        // Also protect against file restores, moves and edits outside the app.
        void CheckVersion(string profile)
        {
            string path = Document(profile);
            byte[] expected;
            if (!loadedVersions.TryGetValue(profile, out expected)) return;
            if (!File.Exists(path))
            {
                if (expected == null) return;
            }
            else if (expected != null)
            {
                using (var input = File.OpenRead(path))
                using (var sha = SHA256.Create())
                    if (input.Length <= MaxDocumentBytes && sha.ComputeHash(input).SequenceEqual(expected)) return;
            }
            throw new InvalidDataException("The calendar changed outside the app. Copy any unsaved text, then reopen Family Calendar before saving or backing up.");
        }

        public object[] History(string profile)
        {
            string prefix = Profile(profile) + "-";
            return new DirectoryInfo(snapshots).GetFiles(prefix + "*.json")
                .OrderByDescending(f => f.LastWriteTimeUtc)
                .Select(f => new { key = Path.GetFileNameWithoutExtension(f.Name).Substring(prefix.Length),
                                   updated = f.LastWriteTimeUtc.ToString("o") })
                .Where(item => SnapshotKey.IsMatch(item.key))
                .ToArray();
        }

        public void Save(string profile, string content)
        {
            string target = Document(profile);
            byte[] bytes = EncodeText(content);
            CheckVersion(profile);
            // Capture the first pre-edit state of each day in addition to the immediately previous save.
            if (File.Exists(target))
            {
                string daily = Snapshot(profile, DateTime.Now.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture));
                if (!File.Exists(daily))
                {
                    File.Copy(target, daily);
                    string prefix = Profile(profile) + "-";
                    foreach (string old in Directory.GetFiles(snapshots, prefix + "????-??-??.json")
                        .OrderByDescending(path => path, StringComparer.Ordinal).Skip(7))
                    {
                        try { File.Delete(old); } catch (IOException) { } catch (UnauthorizedAccessException) { }
                    }
                }
            }
            Replace(target, Snapshot(profile, "previous"), stream => stream.Write(bytes, 0, bytes.Length));
            using (var sha = SHA256.Create()) loadedVersions[profile] = sha.ComputeHash(bytes);
        }

        internal static void Replace(string path, string previous, Action<FileStream> write)
        {
            // The temporary file and destination share a volume, including when exporting to a USB drive.
            string temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    write(output);
                    output.Flush(true);
                }
                if (File.Exists(path)) File.Replace(temp, path, previous);
                else File.Move(temp, path);
            }
            finally
            {
                if (File.Exists(temp)) File.Delete(temp);
            }
        }

        static byte[] EncodeText(string content)
        {
            if (String.IsNullOrWhiteSpace(content) || Utf8.GetByteCount(content) > MaxDocumentBytes)
                throw new InvalidDataException("The calendar is empty or too large to save.");
            return Utf8.GetBytes(content);
        }

        static void WriteText(Stream output, string content)
        {
            byte[] bytes = EncodeText(content);
            output.Write(bytes, 0, bytes.Length);
        }

        static string ReadText(Stream source)
        {
            return Utf8.GetString(ReadLimited(source, MaxDocumentBytes)).TrimStart('\uFEFF');
        }

        static byte[] ReadLimited(Stream source, int maximum)
        {
            using (var bytes = new MemoryStream())
            {
                byte[] buffer = new byte[81920];
                int count;
                while ((count = source.Read(buffer, 0, buffer.Length)) > 0)
                {
                    if (bytes.Length + count > maximum) throw new InvalidDataException("A file exceeds the size limit.");
                    bytes.Write(buffer, 0, count);
                }
                return bytes.ToArray();
            }
        }

        string Picture(string key)
        {
            if (key == null || !MediaKey.IsMatch(key)) throw new InvalidDataException("Invalid picture reference.");
            return Path.Combine(Pictures, key + ".jpg");
        }

        internal static string ImageKey(byte[] jpeg)
        {
            if (jpeg.Length < 4 || jpeg.Length > MaxImageBytes || jpeg[0] != 0xff || jpeg[1] != 0xd8)
                throw new InvalidDataException("Choose a valid JPEG picture under 4 MB.");
            using (var sha = SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(jpeg)).Replace("-", "").ToLowerInvariant();
        }

        public string ReadPicture(string key)
        {
            using (var file = File.OpenRead(Picture(key)))
            {
                var bytes = ReadLimited(file, MaxImageBytes);
                if (ImageKey(bytes) != key) throw new InvalidDataException("This picture is damaged. Select a new copy.");
                return Convert.ToBase64String(bytes);
            }
        }

        public string AddPicture(byte[] jpeg, string expected = null)
        {
            string key = ImageKey(jpeg);
            if (expected != null && key != expected) throw new InvalidDataException("A picture in this backup is damaged.");
            string path = Picture(key);
            if (File.Exists(path) && new FileInfo(path).Length == jpeg.Length)
            {
                using (var file = File.OpenRead(path))
                    if (jpeg.SequenceEqual(ReadLimited(file, MaxImageBytes))) return key;
            }
            // An explicit re-import also repairs a missing or damaged copy.
            Replace(path, null, stream => stream.Write(jpeg, 0, jpeg.Length));
            return key;
        }

        public void Export(string path, string profile, string[] keys)
        {
            if (!String.Equals(Path.GetExtension(path), ".familycalendar", StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Use the .familycalendar extension for backups.");
            CheckVersion(profile);
            string calendar;
            using (var input = File.OpenRead(Document(profile))) calendar = ReadText(input);
            if (keys == null || keys.Length > MaxMediaFiles) throw new InvalidDataException("Too many pictures.");
            Replace(path, null, stream =>
            {
                using (var archive = new ZipArchive(stream, ZipArchiveMode.Create, true))
                {
                    using (var entry = archive.CreateEntry("calendar.json").Open()) WriteText(entry, calendar);
                    using (var entry = archive.CreateEntry("workspace.txt").Open()) WriteText(entry, Profile(profile));
                    foreach (string key in keys.Distinct())
                    {
                        string sourcePath = Picture(key);
                        const string missing = "A picture is missing or damaged. Add it again or remove it from the album or recipe before backing up.";
                        if (!File.Exists(sourcePath)) throw new InvalidDataException(missing);
                        byte[] bytes;
                        try
                        {
                            using (var source = File.OpenRead(sourcePath)) bytes = ReadLimited(source, MaxImageBytes);
                            if (ImageKey(bytes) != key) throw new InvalidDataException(missing);
                        }
                        catch (InvalidDataException) { throw new InvalidDataException(missing); }
                        using (var target = archive.CreateEntry("pictures/" + key + ".jpg", CompressionLevel.NoCompression).Open())
                            target.Write(bytes, 0, bytes.Length);
                    }
                }
            });
        }

        // Preview, validate in the UI and ask before restoring. Never extract arbitrary archive paths.
        public object InspectBackup(string path)
        {
            CancelImport();
            try
            {
                var input = File.OpenRead(path);
                try { pendingImport = new ZipArchive(input, ZipArchiveMode.Read); }
                catch { input.Dispose(); throw; }
                if (pendingImport.Entries.Count > MaxMediaFiles + 2) throw new InvalidDataException("Too many files in this backup.");
                if (pendingImport.Entries.GroupBy(item => item.FullName, StringComparer.OrdinalIgnoreCase).Any(group => group.Count() > 1))
                    throw new InvalidDataException("This backup has duplicate files. Choose another backup.");
                var label = pendingImport.GetEntry("workspace.txt");
                if (label == null) throw new InvalidDataException("This backup does not identify a household or Demo calendar.");
                string workspace;
                using (var stream = label.Open()) workspace = Profile(Utf8.GetString(ReadLimited(stream, 16)));
                var entry = pendingImport.GetEntry("calendar.json");
                if (entry == null) throw new InvalidDataException("Choose a Family Calendar backup.");
                using (var stream = entry.Open()) return new { workspace = workspace, content = ReadText(stream) };
            }
            catch { CancelImport(); throw; }
        }

        public void RestorePictures(string[] keys)
        {
            if (pendingImport == null || keys == null || keys.Length > MaxMediaFiles)
                throw new InvalidDataException("Select the backup again.");
            try
            {
                // Validate every attachment before writing any pictures. An incomplete
                // archive must not leave some of its photos in the household folder.
                foreach (string key in keys.Distinct())
                {
                    Picture(key);
                    var entry = pendingImport.GetEntry("pictures/" + key + ".jpg");
                    if (entry == null) throw new InvalidDataException("A picture is missing from this backup.");
                    using (var input = entry.Open())
                        if (ImageKey(ReadLimited(input, MaxImageBytes)) != key)
                            throw new InvalidDataException("A picture in this backup is damaged.");
                }
                foreach (string key in keys.Distinct())
                {
                    var entry = pendingImport.GetEntry("pictures/" + key + ".jpg");
                    using (var input = entry.Open()) AddPicture(ReadLimited(input, MaxImageBytes), key);
                }
            }
            finally { CancelImport(); }
        }

        public void CancelImport()
        {
            if (pendingImport != null) pendingImport.Dispose();
            pendingImport = null;
        }

        public void Dispose() { CancelImport(); }
    }
}

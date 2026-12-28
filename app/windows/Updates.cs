using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace WarmModern
{
    // Keep an installed display current. GitHub hosts each installer, but a
    // display only runs one described by our own signed file. A stolen GitHub
    // account alone cannot send a program to a household.
    internal sealed class Updates
    {
        const string Project = "https://github.com/malacon/family-calendar/releases/";
        const string Installer = "FamilyCalendarSetup.exe";
        const long MaxInstaller = 300L * 1024 * 1024;
        const int MaxAttempts = 3;

        public sealed class State
        {
            public bool off { get; set; }
            public string check { get; set; }
            public string problem { get; set; }
            public string ready { get; set; }       // The version waiting on disk.
            public string name { get; set; }
            public string hash { get; set; }
            public string since { get; set; }
            public string attempted { get; set; }
            public int attempts { get; set; }
            public bool share { get; set; }
        }
        sealed class Envelope { public string payload { get; set; } public string signature { get; set; } }
        sealed class Description
        {
            public string version { get; set; }
            public string name { get; set; }
            public long size { get; set; }
            public string sha256 { get; set; }
        }

        static readonly HttpClient http = CreateHttp();
        static HttpClient CreateHttp()
        {
            var handler = new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false };
#if TEST_BUILD
            handler.UseProxy = false;
#endif
            // The headers alone must arrive in this time. The body has its own limit.
            var client = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(30) };
            client.DefaultRequestHeaders.UserAgent.ParseAdd("FamilyCalendar");
            return client;
        }

        readonly string root, folder, file;
        readonly JavaScriptSerializer json = new JavaScriptSerializer();
        readonly object gate = new object();
        readonly CancellationTokenSource closing = new CancellationTokenSource();
        int working;
        State state;

        public Updates(string root)
        {
            this.root = root;
            folder = Path.Combine(root, "Updates");
            file = Path.Combine(folder, "state.json");
            try { state = File.Exists(file) ? json.Deserialize<State>(File.ReadAllText(file)) : null; }
            catch (Exception) { }
            state = state ?? new State();
            Version waiting;
            if (state.ready != null && (!Version.TryParse(state.ready, out waiting) || waiting <= Current || !File.Exists(Waiting)))
                Forget();
            if (state.attempted != null && Version.TryParse(state.attempted, out waiting) && waiting <= Current)
            {
                state.attempted = null; state.attempts = 0; state.problem = null;
                Save();
            }
        }

        static Version Current { get { return typeof(Updates).Assembly.GetName().Version; } }
        string Waiting { get { return Path.Combine(folder, Installer); } }

        // A portable copy or a shortcut install has no setup program to update it.
        bool Installed
        {
            get
            {
#if TEST_BUILD
                if (File.Exists(Path.Combine(root, "update-test.installed"))) return true;
#endif
                return File.Exists(Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "unins000.exe"));
            }
        }

        void Save()
        {
            Directory.CreateDirectory(folder);
            var bytes = Encoding.UTF8.GetBytes(json.Serialize(state));
            LocalStore.Replace(file, null, output => output.Write(bytes, 0, bytes.Length));
        }

        void Forget()
        {
            state.ready = state.name = state.hash = state.since = null;
            try { if (File.Exists(Waiting)) File.Delete(Waiting); } catch (IOException) {} catch (UnauthorizedAccessException) {}
            Save();
        }

        static string Now { get { return DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture); } }
        static bool Older(string time, TimeSpan age)
        {
            DateTime then;
            if (!DateTime.TryParse(time, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out then)) return true;
            var passed = DateTime.UtcNow - then;
            return passed > age || passed < TimeSpan.Zero;
        }

        public object Status()
        {
            lock (gate)
                return new {
                    supported = Installed, automatic = !state.off, working = working != 0, ready = state.name,
                    // Try a version at most three times, then leave it to a person.
                    hold = state.attempts >= MaxAttempts && state.attempted == state.ready,
                    overdue = state.since != null && Older(state.since, TimeSpan.FromDays(2)),
                    check = state.check, problem = state.problem
                };
        }

        public void SetAutomatic(bool on) { lock (gate) { state.off = !on; Save(); } }

        // True once after an update that interrupted phone sharing.
        public bool TakeSharing()
        {
            lock (gate)
            {
                bool share = state.share;
                if (share) { state.share = false; Save(); }
                return share;
            }
        }

        public async Task<object> Check(bool automatic)
        {
            lock (gate)
                if (automatic && (state.off || !Installed || !Older(state.check, TimeSpan.FromHours(20)))) return Status();
            if (Interlocked.Exchange(ref working, 1) != 0) return Status();
            try
            {
                await Task.Run(() => Download(closing.Token));
                lock (gate) { state.problem = null; state.check = Now; Save(); }
            }
            catch (Exception error)
            {
                if (closing.IsCancellationRequested) return Status();
                // Wait for the next daily check, whatever went wrong.
                lock (gate)
                {
                    state.check = Now;
                    state.problem = error is InvalidDataException ? error.Message : "Could not check for updates. Try again later.";
                    Save();
                }
            }
            finally { Interlocked.Exchange(ref working, 0); }
            return Status();
        }

        Uri Destination(Uri uri)
        {
            if (uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || uri.UserInfo.Length > 0 ||
                (uri.Host != "github.com" && !uri.Host.EndsWith(".githubusercontent.com", StringComparison.Ordinal)))
                throw new InvalidDataException("The update came from an unexpected address.");
#if TEST_BUILD
            int port = Int32.Parse(File.ReadAllText(Path.Combine(root, "google-test.port")));
            return new Uri("http://127.0.0.1:" + port + "/" + uri.Host + uri.PathAndQuery);
#else
            return uri;
#endif
        }

        async Task<HttpResponseMessage> Get(string address, CancellationToken cancel)
        {
            var uri = new Uri(address);
            for (int hop = 0; hop < 5; hop++)
            {
                var response = await http.GetAsync(Destination(uri), HttpCompletionOption.ResponseHeadersRead, cancel).ConfigureAwait(false);
                int status = (int)response.StatusCode;
                if (status >= 300 && status < 400 && response.Headers.Location != null)
                {
                    uri = new Uri(uri, response.Headers.Location);
                    response.Dispose();
                    continue;
                }
                return response;
            }
            throw new InvalidDataException("The update came from an unexpected address.");
        }

        static RSACryptoServiceProvider PublicKey(string root)
        {
            // Provider 24 supports SHA-256.
            var rsa = new RSACryptoServiceProvider(new CspParameters(24)) { PersistKeyInCsp = false };
#if TEST_BUILD
            rsa.FromXmlString(File.ReadAllText(Path.Combine(root, "update-test.key")));
#else
            using (var source = typeof(Updates).Assembly.GetManifestResourceStream("UpdateKey.xml"))
            using (var reader = new StreamReader(source)) rsa.FromXmlString(reader.ReadToEnd());
#endif
            return rsa;
        }

        Description Read(byte[] bytes)
        {
            const string refuse = "The update was not signed by Family Calendar, so it was not installed.";
            try
            {
                var envelope = json.Deserialize<Envelope>(Encoding.UTF8.GetString(bytes));
                var payload = Convert.FromBase64String(envelope.payload);
                using (var key = PublicKey(root))
                    if (!key.VerifyData(payload, "SHA256", Convert.FromBase64String(envelope.signature)))
                        throw new InvalidDataException(refuse);
                var next = json.Deserialize<Description>(Encoding.UTF8.GetString(payload));
                Version version;
                if (!Version.TryParse(next.version, out version) || next.name == null || next.sha256 == null ||
                    !Regex.IsMatch(next.name, @"\A\d+\.\d+\.\d+(-[a-z]+\.\d+)?\z") ||
                    !Regex.IsMatch(next.sha256, @"\A[0-9A-F]{64}\z") || next.size < 1 || next.size > MaxInstaller)
                    throw new InvalidDataException(refuse);
                return next;
            }
            catch (InvalidDataException) { throw; }
            catch (Exception) { throw new InvalidDataException(refuse); }
        }

        void Download(CancellationToken cancel)
        {
            lock (gate)
                if (state.ready == null && File.Exists(Waiting)) Forget();
            Description next;
            using (var response = Get(Project + "latest/download/update.json", cancel).GetAwaiter().GetResult())
            {
                // The project may not have published a full release yet.
                if (response.StatusCode == HttpStatusCode.NotFound) return;
                response.EnsureSuccessStatusCode();
                if (response.Content.Headers.ContentLength > 65536) throw new InvalidDataException("The update could not be read.");
                using (var body = response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                using (var copy = new MemoryStream())
                {
                    Copy(body, copy, 65536, TimeSpan.FromSeconds(30), cancel);
                    next = Read(copy.ToArray());
                }
            }
            var version = Version.Parse(next.version);
            lock (gate)
                if (version <= Current || (state.ready == next.version && state.hash == next.sha256 && Matches(Waiting, next.sha256)) || !Installed)
                    return;

            Directory.CreateDirectory(folder);
            string partial = Waiting + ".part";
            try
            {
                using (var response = Get(Project + "download/v" + next.name + "/" + Installer, cancel).GetAwaiter().GetResult())
                {
                    response.EnsureSuccessStatusCode();
                    using (var body = response.Content.ReadAsStreamAsync().GetAwaiter().GetResult())
                    using (var output = File.Create(partial))
                        Copy(body, output, next.size, TimeSpan.FromMinutes(30), cancel);
                }
                if (new FileInfo(partial).Length != next.size || !Matches(partial, next.sha256))
                    throw new InvalidDataException("The downloaded update was incomplete, so it was not installed. Try again later.");
                lock (gate)
                {
                    if (File.Exists(Waiting)) File.Delete(Waiting);
                    File.Move(partial, Waiting);
                    state.ready = next.version; state.name = next.name; state.hash = next.sha256; state.since = Now;
                    if (state.attempted != next.version) { state.attempted = null; state.attempts = 0; }
                    Save();
                }
            }
            finally { if (File.Exists(partial)) File.Delete(partial); }
        }

        static void Copy(Stream from, Stream to, long limit, TimeSpan time, CancellationToken cancel)
        {
            var buffer = new byte[81920];
            using (var stop = CancellationTokenSource.CreateLinkedTokenSource(cancel))
            using (stop.Token.Register(from.Dispose)) // A stalled read ignores the token on .NET Framework.
            {
                stop.CancelAfter(time);
                long total = 0;
                int read;
                while ((read = from.Read(buffer, 0, buffer.Length)) > 0)
                {
                    if ((total += read) > limit) throw new InvalidDataException("The update was larger than expected, so it was not installed.");
                    to.Write(buffer, 0, read);
                }
                stop.Token.ThrowIfCancellationRequested();
            }
        }

        static bool Matches(string path, string hash)
        {
            if (!File.Exists(path)) return false;
            using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read)) return Matches(stream, hash);
        }
        static bool Matches(Stream stream, string hash)
        {
            using (var sha = SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "") == hash;
        }

        // Setup closes this window, replaces the program and opens it again.
        public void Install(bool share)
        {
            lock (gate)
            {
                if (state.ready == null || !Installed) throw new InvalidOperationException("There is no update to install.");
                // Keep the file from changing between the check and the launch.
                using (var held = new FileStream(Waiting, FileMode.Open, FileAccess.Read, FileShare.Read))
                {
                    if (!Matches(held, state.hash))
                    {
                        held.Dispose();
                        Forget();
                        throw new InvalidDataException("The downloaded update changed, so it was not installed. Check again.");
                    }
                    if (state.attempted != state.ready) { state.attempted = state.ready; state.attempts = 0; }
                    state.attempts++;
                    state.share = share;
                    Save();
                    const string options = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /REOPEN=1";
#if TEST_BUILD
                    if (!File.Exists(Path.Combine(root, "update-test.run")))
                    {
                        File.WriteAllText(Path.Combine(root, "update-test.started"), options);
                        return;
                    }
#endif
                    var setup = Process.Start(new ProcessStartInfo(Waiting, options) { UseShellExecute = false });
                    Task.Run(() => {
                        using (setup) setup.WaitForExit();
                        // Reaching this point means setup ended without closing the window.
                        lock (gate)
                        {
                            state.problem = "The last update did not finish. It will be tried again.";
                            state.share = false;
                            Save();
                        }
                    });
                }
            }
        }

        public void Stop() { closing.Cancel(); }
    }
}

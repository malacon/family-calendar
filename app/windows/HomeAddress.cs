using System;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace WarmModern
{
    // The protected address belongs to this Windows display. It is not a
    // household document. Do not put any of it in an export or WebView.
    internal sealed class HomeAddress
    {
        sealed class Saved
        {
            public string network { get; set; }
            public string ip { get; set; }
            public string host { get; set; }
            public string state { get; set; }
            public string expires { get; set; }
            public string renew { get; set; }
            public string retry { get; set; }
        }

        readonly string root;
        readonly string file;
        bool updating;
        HomeLink certificateRequest;
        bool cancelRequested;
        bool renewing;
        public HomeAddress(string root)
        {
            this.root = root;
            file = Path.Combine(root, "Home", "address.bin");
        }

        public bool Registered { get { return File.Exists(file); } }

        Saved Read()
        {
            if (!File.Exists(file)) return null;
            try
            {
                if (new FileInfo(file).Length > 256 * 1024) throw new InvalidDataException();
                byte[] data = ProtectedData.Unprotect(File.ReadAllBytes(file), null, DataProtectionScope.CurrentUser);
                var saved = new JavaScriptSerializer().Deserialize<Saved>(Encoding.UTF8.GetString(data));
                if (String.IsNullOrEmpty(saved.host) || String.IsNullOrEmpty(saved.network) ||
                    String.IsNullOrEmpty(saved.state) || String.IsNullOrEmpty(saved.ip)) throw new InvalidDataException();
                return saved;
            }
            catch (Exception)
            {
                throw new InvalidDataException("Windows could not read the saved home address. Use the Windows account that set it up.");
            }
        }

        void Write(Saved saved)
        {
            string temp = file + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                var bytes = Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(saved));
                var wrapped = ProtectedData.Protect(bytes, null, DataProtectionScope.CurrentUser);
                using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    output.Write(wrapped, 0, wrapped.Length);
                    output.Flush(true);
                }
                if (File.Exists(file)) File.Replace(temp, file, null);
                else File.Move(temp, file);
            }
            catch (Exception)
            {
                throw new IOException("Windows could not save the home address. Check available disk space before trying again.");
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }

        static DateTime Utc(string value)
        {
            DateTime date;
            return DateTime.TryParse(value, CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out date) ? date : DateTime.MinValue;
        }

        public object Status()
        {
            var networks = HomeNetwork.Available(root);
            var saved = Read();
            var match = saved == null ? null : networks.FirstOrDefault(n => n.key == saved.network);
            bool ready = HomeNetwork.LocalTest(root) || match != null && Utc(saved.expires) > DateTime.UtcNow;
            // Return public display fields only, never the protected credentials.
            var address = saved == null ? null : new {
                saved.host, saved.ip, saved.expires, saved.retry, connected = match != null,
                due = Utc(saved.renew) <= DateTime.UtcNow,
                key = match == null ? null : match.key
            };
            return new { ready, networks, address };
        }

        async Task Request(string action, Saved saved)
        {
            using (var helper = new HomeLink(root))
            {
                if (action == "issue" && updating) certificateRequest = helper;
                var reply = await helper.Run(new { action, ip = saved.ip, state = saved.state }, 140000);
                if (!String.IsNullOrEmpty(reply.error)) throw new InvalidOperationException(reply.error);
                if (String.IsNullOrEmpty(reply.host) || String.IsNullOrEmpty(reply.state) ||
                    saved.host != null && saved.host != reply.host)
                    throw new InvalidOperationException("The address service did not confirm this home address.");
                saved.state = reply.state;
                saved.host = reply.host;
                saved.expires = reply.expires;
                saved.renew = reply.renew;
                saved.retry = null;
                Write(saved);
#if TEST_BUILD
                if (reply.testCA != null)
                    File.WriteAllBytes(Path.Combine(root, "home-test-ca.pem"), Convert.FromBase64String(reply.testCA));
#endif
            }
        }

        public async Task Remove(string host)
        {
            if (updating || renewing) throw new InvalidOperationException("Home address setup is already in progress.");
            var saved = Read();
            if (saved == null || saved.host != host)
                throw new InvalidOperationException("Check the saved address before removing it.");
            updating = true;
            try
            {
                using (var helper = new HomeLink(root))
                {
                    var reply = await helper.Run(new { action = "disable", ip = saved.ip, state = saved.state }, 30000);
                    if (!String.IsNullOrEmpty(reply.error)) throw new InvalidOperationException(reply.error);
                    if (!reply.disabled || reply.host != saved.host)
                        throw new InvalidOperationException("The address removal was not confirmed. Try again.");
                }
                // The service confirms withdrawal first. Repeating it with
                // the same credentials is safe after an interrupted response.
                File.Delete(file);
            }
            finally { updating = false; }
        }

        public void StopSetup()
        {
            // Never interrupt registration. Its response contains the only
            // credential that can later withdraw the name.
            cancelRequested = true;
            if (certificateRequest != null) certificateRequest.Dispose();
        }

        public async Task<string> Prepare(string key, bool reserve)
        {
            if (updating || renewing) throw new InvalidOperationException("Home address setup is already in progress.");
            updating = true;
            cancelRequested = false;
            try
            {
                var network = await Task.Run(() => HomeNetwork.Require(root, key));
                var saved = Read();
                if (saved == null && reserve)
                {
                    saved = new Saved { network = key, ip = network.ip };
                    await Request("register", saved);
                }
                if (saved == null || saved.network != key || saved.ip != network.ip)
                    throw new InvalidOperationException("Return to the home network where you set up this display.");
                if (!reserve && !cancelRequested &&
                    (Utc(saved.renew) <= DateTime.UtcNow || Utc(saved.expires) <= DateTime.UtcNow))
                    await Request("issue", saved);
                return saved.host;
            }
            finally
            {
                certificateRequest = null;
                updating = false;
            }
        }

        public async Task<string> Connect(HomeLink link, int port, string local, string secret)
        {
            var saved = Read();
            if (updating || saved == null || Utc(saved.expires) <= DateTime.UtcNow)
                throw new InvalidOperationException("Set up the home address before sharing.");
            var network = await Task.Run(() => HomeNetwork.Require(root, saved.network));
            var response = await link.Run(new { action = "serve", state = saved.state,
                ip = network.ip, mask = network.mask, port, local, secret }, 15000);
            if (!String.IsNullOrEmpty(response.error)) throw new InvalidOperationException(response.error);
            if (response.host != saved.host || !link.Running)
                throw new InvalidOperationException("Check the home connection before starting sharing.");
            link.Expires = saved.expires;
            return "https://" + saved.host + ":" + port;
        }

        // A failed renewal keeps the current certificate. Automatic attempts are
        // spaced out across restarts. A manual retry remains available.
        async void Renew(Saved saved)
        {
            renewing = true;
            try
            {
                saved.retry = DateTime.UtcNow.AddHours(12).ToString("o");
                Write(saved);
                await Request("issue", saved);
            }
            catch (Exception) { /* Home address shows the old expiry and a manual retry. */ }
            finally { renewing = false; }
        }

        public async Task<bool> Check(HomeLink link, string origin)
        {
            try
            {
                var saved = Read();
                if (!link.Running || saved == null || new Uri(origin).Host != saved.host ||
                    Utc(saved.expires) <= DateTime.UtcNow ||
                    !await Task.Run(() => HomeNetwork.Available(root).Any(n => n.key == saved.network)) ||
                    !link.Running) return false;
                if (link.Expires != saved.expires)
                {
                    var confirmation = await link.Exchange(new { state = saved.state }, 5000);
                    if (confirmation.host != saved.host || confirmation.expires != saved.expires) return false;
                    link.Expires = saved.expires;
                }
                if (!updating && !renewing && Utc(saved.renew) <= DateTime.UtcNow && Utc(saved.retry) <= DateTime.UtcNow)
                    Renew(saved);
                return true;
            }
            catch (Exception) { return false; }
        }
    }
}

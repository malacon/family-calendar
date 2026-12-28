using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace WarmModern
{
    // Only fixed shell assets, paired requests and the two private OAuth endpoints.
    // No disk paths, arbitrary Google requests or direct WebView messages.
    internal sealed class CompanionServer : IDisposable
    {
        const int MaxRequestBytes = 128 * 1024;
        string IconCookie { get { return link == null ? "family-icon" : "__Host-family-icon"; } }
        sealed class ReplyData
        {
            public string Content;
            public string IconTicket;
        }
        readonly HttpListener listener = new HttpListener();
        readonly Dictionary<string, TaskCompletionSource<ReplyData>> requests =
            new Dictionary<string, TaskCompletionSource<ReplyData>>();
        readonly string folder;
        readonly int port;
        readonly HomeAddress home;
        readonly string root;
        HomeLink link;
        string secret;
        System.Windows.Forms.Timer guard;
        bool checking;
        readonly bool listsOnly;
        readonly byte[] listSettings;
        System.Windows.Forms.Timer expiry;
        readonly string reader;
        readonly Action<string, string, string> send;
        readonly string local;
        string origin;
        public string Origin { get { return origin; } }
        readonly GoogleService google;
        int connections;
        bool closed;

        public CompanionServer(string root, HomeAddress home, GoogleService google, Action<string, string, string> send)
            : this(root, home, google, send, null) { }

        // The installation site is a separate browser origin. It never has a
        // setup grant, Google connection, RPC endpoint or access to a pairing.
        public static CompanionServer Installer(string root, HomeAddress home, string clientId, string apiKey)
        {
            // This is the only variable response at the installation origin.
            // Never copy an arbitrary WebView payload, client download or grant.
            string config = "{}";
            if (clientId != null || apiKey != null)
            {
                if (!Regex.IsMatch(clientId ?? "", @"\A[0-9]{3,30}-[a-zA-Z0-9_-]{1,160}\.apps\.googleusercontent\.com\z") ||
                    !Regex.IsMatch(apiKey ?? "", @"\AAIza[a-zA-Z0-9_-]{35}\z"))
                    throw new InvalidOperationException("Check the public browser settings before installing.");
                config = new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new { clientId, apiKey });
            }
            return new CompanionServer(root, home, null, null, Encoding.UTF8.GetBytes(config));
        }

        CompanionServer(string root, HomeAddress home, GoogleService google, Action<string, string, string> send, byte[] settings)
        {
            listSettings = settings;
            listsOnly = settings != null;
            this.home = home;
            this.root = root;
            port = listsOnly ? 8749 : 8748;
            folder = Path.Combine(Bundle.Folder(root), listsOnly ? "lists" : "companion");
            reader = Path.Combine(Bundle.Folder(root), "dashboard", "reader");
            this.google = google;
            this.send = send;
            var probe = new TcpListener(IPAddress.Loopback, 0);
            probe.Start();
            try { local = "http://127.0.0.1:" + ((IPEndPoint)probe.LocalEndpoint).Port; }
            finally { probe.Stop(); }
            listener.Prefixes.Add(local + "/");
        }

        public async Task<string> Start()
        {
            listener.Start();
            if (HomeNetwork.LocalTest(root)) origin = local;
            else
            {
                var bytes = new byte[48];
                using (var generator = RandomNumberGenerator.Create()) generator.GetBytes(bytes);
                secret = Convert.ToBase64String(bytes);
                link = new HomeLink(root);
                origin = await home.Connect(link, port, local, secret);
                if (closed || !await home.Check(link, origin) || closed)
                    throw new InvalidOperationException("The home network changed. Check the connection and try again.");
                guard = new System.Windows.Forms.Timer { Interval = 2000 };
                guard.Tick += CheckHome;
                guard.Start();
            }
            if (listsOnly)
            {
                expiry = new System.Windows.Forms.Timer { Interval = 600000 };
                expiry.Tick += (s, e) => Dispose();
                expiry.Start();
            }
            Listen();
            return origin + "/";
        }

        async void CheckHome(object sender, EventArgs args)
        {
            if (closed || checking) return;
            checking = true;
            try
            {
                if (!link.Running || !await home.Check(link, origin)) Dispose();
            }
            finally { checking = false; }
        }

        public bool Running
        {
            get { return !closed && (link == null || link.Running); }
        }

        // Continuations run on the window's synchronization context. Only the
        // dashboard can acknowledge a command after its normal save has succeeded.
        async void Listen()
        {
            try
            {
                while (!closed)
                {
                    var context = await listener.GetContextAsync();
                    Handle(context);
                }
            }
            catch (ObjectDisposedException) {}
            catch (HttpListenerException) { Dispose(); }
            catch (InvalidOperationException) { Dispose(); }
        }

        async void Handle(HttpListenerContext context)
        {
            var response = context.Response;
            connections++;
            try
            {
                var request = context.Request;
                response.StatusCode = 403;
                response.Headers["Cache-Control"] = "no-store";
                response.Headers["X-Content-Type-Options"] = "nosniff";
                response.Headers["Referrer-Policy"] = "no-referrer";
                response.Headers["Content-Security-Policy"] =
                    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
                if (closed || connections > 12 || !IPAddress.IsLoopback(request.RemoteEndPoint.Address) ||
                    !IPAddress.IsLoopback(request.LocalEndPoint.Address)) return;
                if (request.Headers["Host"] != new Uri(local).Authority ||
                    request.Headers["X-Family-Link"] != secret ||
                    request.Headers["X-Forwarded-Host"] != null ||
                    request.Headers["X-Forwarded-Proto"] != null ||
                    request.Headers["Forwarded"] != null || !Running) return;
                byte[] bytes;
                if (listsOnly)
                {
                    if (request.HttpMethod != "GET") return;
                    // Page CSP in index.html allows the Google sign-in and
                    // Picker libraries. Never relax the companion policy.
                    response.Headers["Content-Security-Policy"] = "frame-ancestors 'none'; object-src 'none'; base-uri 'none'";
                    response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
                    string file;
                    switch (request.RawUrl)
                    {
                        case "/":
                        case "/index.html": file = "index.html"; response.ContentType = "text/html; charset=utf-8"; break;
                        case "/shop.js":
                        case "/worker.js": file = request.RawUrl.Substring(1); response.ContentType = "application/javascript"; break;
                        case "/shop.css": file = "shop.css"; response.ContentType = "text/css"; break;
                        case "/shop.webmanifest": file = "shop.webmanifest"; response.ContentType = "application/manifest+json"; break;
                        case "/phone-192.png":
                        case "/phone-512.png": file = request.RawUrl.Substring(1); response.ContentType = "image/png"; break;
                        case "/icon.svg": file = "icon.svg"; response.ContentType = "image/svg+xml"; break;
                        case "/notices.txt": file = "notices.txt"; response.ContentType = "text/plain; charset=utf-8"; break;
                        case "/config.json": file = null; response.ContentType = "application/json"; break;
                        default: response.StatusCode = 404; return;
                    }
                    bytes = file == null ? listSettings : File.ReadAllBytes(Path.Combine(folder, file));
                }
                else if (request.HttpMethod == "GET")
                {
                    if (request.RawUrl.StartsWith("/google-return?", StringComparison.Ordinal))
                    {
                        response.StatusCode = 400;
                        string landing;
                        if (!google.ReturnConsent(request.QueryString, request.Cookies["family-consent"], out landing)) return;
                        response.AppendHeader("Set-Cookie", "family-consent=; Path=/google-return; Max-Age=0; HttpOnly; SameSite=Lax" +
                            (link == null ? "" : "; Secure"));
                        response.StatusCode = 303;
                        response.RedirectLocation = origin + landing;
                        return;
                    }
                    if (request.RawUrl.StartsWith("/google-colors/", StringComparison.Ordinal))
                    {
                        var page = google.PhoneColorPage(request.RawUrl, response, link != null);
                        if (page == null) return;
                        response.ContentType = "text/html; charset=utf-8";
                        response.ContentLength64 = page.Length;
                        await response.OutputStream.WriteAsync(page, 0, page.Length);
                        return;
                    }
                    string file;
                    string directory = folder;
                    switch (request.RawUrl)
                    {
                        case "/": file = "phone.html"; response.ContentType = "text/html; charset=utf-8"; break;
                        case "/phone.js": file = "phone.js"; response.ContentType = "application/javascript"; break;
                        case "/phone-worker.js": file = "phone-worker.js"; response.ContentType = "application/javascript"; break;
                        case "/phone.css": file = "phone.css"; response.ContentType = "text/css"; break;
                        case "/companion.webmanifest":
                            file = "companion.webmanifest"; response.ContentType = "application/manifest+json"; break;
                        case "/phone-192.png":
                        case "/phone-512.png":
                            file = Path.GetFileName(request.RawUrl); response.ContentType = "image/png"; break;
                        case "/icon.svg": file = "icon.svg"; response.ContentType = "image/svg+xml"; break;
                        case "/reader/tesseract-worker.js":
                            directory = reader; file = "tesseract-worker.js"; response.ContentType = "application/javascript";
                            response.Headers["Content-Security-Policy"] = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";
                            break;
                        case "/reader/tesseract-core.wasm":
                        case "/reader/tesseract-core-fallback.wasm":
                            directory = reader; file = Path.GetFileName(request.RawUrl); response.ContentType = "application/wasm"; break;
                        case "/reader/eng.traineddata":
                            directory = reader; file = "eng.traineddata"; response.ContentType = "application/octet-stream"; break;
                        default: response.StatusCode = 404; return;
                    }
                    bytes = File.ReadAllBytes(Path.Combine(directory, file));
                }
                else if (request.HttpMethod == "POST" && (request.RawUrl == "/exchange" || request.RawUrl == "/google/start"))
                {
                    if (request.Headers["Origin"] != origin || request.ContentType != "application/json" ||
                        request.ContentLength64 < 1 || request.ContentLength64 > MaxRequestBytes) return;
                    var buffer = new byte[(int)request.ContentLength64];
                    using (var deadline = new System.Threading.CancellationTokenSource(10000))
                    {
                        int offset = 0;
                        while (offset < buffer.Length)
                        {
                            int n = await request.InputStream.ReadAsync(buffer, offset, buffer.Length - offset, deadline.Token);
                            if (n == 0) return;
                            offset += n;
                        }
                    }
                    if (closed) return;
                    string payload = new UTF8Encoding(false, true).GetString(buffer);
                    response.ContentType = "application/json; charset=utf-8";
                    if (request.RawUrl == "/google/start")
                    {
                        string result = google.StartConsent(payload, response, link != null);
                        if (result == null) return;
                        bytes = Encoding.UTF8.GetBytes(result);
                    }
                    else
                    {
                        var key = Guid.NewGuid().ToString("N");
                        var reply = new TaskCompletionSource<ReplyData>(TaskCreationOptions.RunContinuationsAsynchronously);
                        requests.Add(key, reply);
                        try
                        {
                            // Keep the one-use Home Screen ticket outside both JSON bodies.
                            // The page cannot read it or substitute a value in the payload.
                            var cookie = request.Cookies[IconCookie + "-blocked"] == null ? request.Cookies[IconCookie] : null;
                            send(key, payload, cookie == null ? null : cookie.Value);
                            if (await Task.WhenAny(reply.Task, Task.Delay(15000)) != reply.Task || closed)
                            { response.StatusCode = 503; return; }
                            var result = await reply.Task;
                            string ticket = result.IconTicket;
                            Guid parsed = Guid.Empty;
                            if (ticket == "" || Guid.TryParseExact(ticket, "D", out parsed))
                                response.AppendHeader("Set-Cookie", IconCookie + "=" + (ticket == "" ? "" : parsed.ToString("D")) +
                                    "; Path=/; Max-Age=" + (ticket == "" ? "0" : "86400") +
                                    "; HttpOnly; SameSite=Strict" + (link == null ? "" : "; Secure"));
                            bytes = Encoding.UTF8.GetBytes(result.Content);
                        }
                        finally { requests.Remove(key); }
                    }
                }
                else return;
                response.StatusCode = 200;
                response.ContentLength64 = bytes.Length;
                await response.OutputStream.WriteAsync(bytes, 0, bytes.Length);
            }
            catch (Exception) { try { response.Abort(); } catch (Exception) {} }
            finally
            {
                connections--;
                try { response.Close(); } catch (Exception) {}
            }
        }

        public void Reply(string key, string content, string iconTicket)
        {
            TaskCompletionSource<ReplyData> reply;
            if (key != null && requests.TryGetValue(key, out reply))
                reply.TrySetResult(new ReplyData { Content = content, IconTicket = iconTicket });
        }

        public void Dispose()
        {
            if (closed) return;
            closed = true;
            if (expiry != null) { expiry.Stop(); expiry.Dispose(); }
            if (google != null) google.StopConsent();
            listener.Close();
            foreach (var reply in requests.Values) reply.TrySetCanceled();
            requests.Clear();
            if (guard != null) { guard.Stop(); guard.Dispose(); }
            if (link != null) link.Dispose();
        }
    }
}

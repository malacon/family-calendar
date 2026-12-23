using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web;

namespace WarmModern
{
    internal sealed class GoogleFailure : Exception
    {
        public readonly int Status;
        public GoogleFailure(int status, string message) : base(message) { Status = status; }
    }

    internal sealed class Tokens
    {
        public string access_token { get; set; }
        public string refresh_token { get; set; }
        public string scope { get; set; }
        public int expires_in { get; set; }
    }

    // System browser + loopback redirect for installed apps. No Google sign-in,
    // network capability, refresh token or file path is exposed to the WebView.
    internal sealed partial class GoogleService
    {
        const string Scope = "https://www.googleapis.com/auth/";
        const string TokenEndpoint = "https://oauth2.googleapis.com/token";
        static readonly HttpClient http = CreateHttp();

        static HttpClient CreateHttp()
        {
            var handler = new HttpClientHandler {
                UseCookies = false, AllowAutoRedirect = false,
                AutomaticDecompression = DecompressionMethods.Deflate | DecompressionMethods.GZip
            };
#if TEST_BUILD
            handler.UseProxy = false;
#endif
            var client = new HttpClient(handler) {
                Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 8 * 1024 * 1024
            };
            client.DefaultRequestHeaders.UserAgent.ParseAdd("FamilyCalendar/" +
                typeof(GoogleService).Assembly.GetName().Version.ToString(3));
            return client;
        }

        static string Q(string text) { return Uri.EscapeDataString(text); }
        static string Base64Url(byte[] bytes)
        {
            return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+','-').Replace('/','_');
        }

        static string Nonce()
        {
            var bytes = new byte[32];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            return Base64Url(bytes);
        }

        Uri Destination(string address)
        {
            var uri = new Uri(address);
            if (uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || uri.UserInfo.Length > 0)
                throw new InvalidDataException("Unexpected Google destination.");
#if TEST_BUILD
            // In an isolated test profile even accidental requests stay on loopback.
            string tlsPort = Path.Combine(root, "google-test.https-port");
            bool https = File.Exists(tlsPort);
            int port = Int32.Parse(File.ReadAllText(https ? tlsPort : Path.Combine(root, "google-test.port")));
            if (port < 1024 || port > 65535) throw new InvalidDataException("Invalid test port.");
            return new Uri((https ? "https" : "http") + "://127.0.0.1:" + port + "/" + uri.Host + uri.PathAndQuery);
#else
            return uri;
#endif
        }

        void OpenGoogleHelp(string page)
        {
            // Only these fixed public destinations can be opened from setup.
            const string cloud = "https://console.cloud.google.com/";
            switch (page)
            {
                case "project": OpenBrowser(cloud + "projectcreate"); return;
                case "calendar": OpenBrowser(cloud + "apis/library/calendar-json.googleapis.com"); return;
                case "photos": OpenBrowser(cloud + "apis/library/photospicker.googleapis.com"); return;
                case "sheets": OpenBrowser(cloud + "apis/library/sheets.googleapis.com"); return;
                case "drive": OpenBrowser(cloud + "apis/library/drive.googleapis.com"); return;
                case "branding": OpenBrowser(cloud + "auth/branding"); return;
                case "audience": OpenBrowser(cloud + "auth/audience"); return;
                case "scopes": OpenBrowser(cloud + "auth/scopes"); return;
                case "clients": OpenBrowser(cloud + "auth/clients"); return;
                case "connections": OpenBrowser("https://myaccount.google.com/connections"); return;
                default: throw new InvalidDataException("Unknown setup page.");
            }
        }

        void OpenBrowser(string address)
        {
            var uri = Destination(address);
#if TEST_BUILD
            Task.Run(async () => { try { using (await http.GetAsync(uri)) {} } catch (Exception) {} });
#else
            try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); }
            catch (Exception) { throw new InvalidDataException("Set a default web browser in Windows and try again."); }
#endif
        }

        sealed class ErrorResponse
        {
            public Details error { get; set; }
            public sealed class Details { public Cause[] errors { get; set; } }
            public sealed class Cause { public string reason { get; set; } }
        }

        // Calendar reports some request limits as 403. Keep a complete offline
        // copy on an explicit quota response, and never echo remote error text.
        bool Limited(HttpResponseMessage response)
        {
            try
            {
                var details = Decode<ErrorResponse>(response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()).error;
                return details != null && details.errors != null && details.errors.Length > 0 &&
                    details.errors.All(e => e != null && (e.reason == "rateLimitExceeded" ||
                        e.reason == "userRateLimitExceeded" || e.reason == "quotaExceeded" || e.reason == "dailyLimitExceeded"));
            }
            catch (GoogleFailure) { return false; }
        }

        byte[] Send(string method, string address, string token, HttpContent content, CancellationToken cancel, string etag = null)
        {
            try
            {
                using (var request = new HttpRequestMessage(new HttpMethod(method), Destination(address)))
                {
                    if (token != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
                    if (etag != null) request.Headers.IfMatch.Add(EntityTagHeaderValue.Parse(etag));
                    request.Content = content;
                    using (var response = http.SendAsync(request, cancel).GetAwaiter().GetResult())
                    {
                        if (!response.IsSuccessStatusCode)
                        {
                            int code = (int)response.StatusCode;
                            if (code == 403 && Limited(response)) code = 429;
                            throw new GoogleFailure(code, code == 401 ? "Sign in to Google again." :
                                code == 403 ? "Google denied access. Check permissions and enabled APIs." :
                                code == 429 ? "Google is busy. Try again in a few minutes." :
                                "Google could not complete the request (" + code + ").");
                        }
                        return response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult();
                    }
                }
            }
            catch (GoogleFailure) { throw; }
            catch (Exception)
            {
                cancel.ThrowIfCancellationRequested();
                throw new GoogleFailure(0, "Could not reach Google. Check the connection and try again.");
            }
        }

        T Decode<T>(byte[] bytes) where T : class
        {
            try
            {
                T value = json.Deserialize<T>(Encoding.UTF8.GetString(bytes));
                if (value != null) return value;
            }
            catch (Exception) {}
            throw new GoogleFailure(0, "Google returned an incomplete response. Try again.");
        }

        Tokens Exchange(GoogleClient client, Dictionary<string,string> values, CancellationToken cancel)
        {
            values.Add("client_id", client.client_id);
            values.Add("client_secret", client.client_secret);
            try
            {
                var tokens = Decode<Tokens>(Send("POST", TokenEndpoint, null, new FormUrlEncodedContent(values), cancel));
                if (String.IsNullOrEmpty(tokens.access_token))
                    throw new GoogleFailure(401, "Sign in to Google again.");
                return tokens;
            }
            catch (GoogleFailure ex)
            {
                if (ex.Status == 400 || ex.Status == 401)
                    throw new GoogleFailure(401, "Google needs a new sign-in. Check your Desktop app client and reconnect.");
                throw;
            }
        }

        Tokens SignIn(GoogleClient client, string scopes, CancellationToken cancel, bool offline = true)
        {
            if (client == null) throw new InvalidDataException("Choose a Google Desktop app client file first.");
            string verifier = Nonce(), state = Nonce(), challenge;
            using (var hash = SHA256.Create()) challenge = Base64Url(hash.ComputeHash(Encoding.ASCII.GetBytes(verifier)));
            var listener = new TcpListener(IPAddress.Loopback, 0);
            listener.ExclusiveAddressUse = true;
            listener.Start(4);
            try
            {
                string redirect = "http://127.0.0.1:" + ((IPEndPoint)listener.LocalEndpoint).Port + "/";
                OpenBrowser("https://accounts.google.com/o/oauth2/v2/auth?client_id=" + Q(client.client_id) +
                    "&response_type=code&redirect_uri=" + Q(redirect) + "&scope=" + Q(scopes) +
                    "&access_type=" + (offline ? "offline" : "online") + "&prompt=consent%20select_account&state=" + state +
                    "&code_challenge_method=S256&code_challenge=" + challenge);
                string code = ReadRedirect(listener, state, cancel);
                return Exchange(client, new Dictionary<string,string> {
                    {"code", code}, {"code_verifier", verifier}, {"grant_type", "authorization_code"},
                    {"redirect_uri", redirect}
                }, cancel);
            }
            finally { listener.Stop(); }
        }

        static string ReadRedirect(TcpListener listener, string state, CancellationToken cancel)
        {
            var elapsed = Stopwatch.StartNew();
            while (elapsed.Elapsed < TimeSpan.FromMinutes(5))
            {
                cancel.ThrowIfCancellationRequested();
                if (!listener.Pending()) { cancel.WaitHandle.WaitOne(80); continue; }
                using (var socket = listener.AcceptTcpClient())
                {
                    socket.ReceiveTimeout = socket.SendTimeout = 1800;
                    try
                    {
                        var stream = socket.GetStream();
                        var bytes = new byte[16384];
                        int length = 0;
                        while (length < bytes.Length)
                        {
                            int n = stream.Read(bytes, length, bytes.Length - length);
                            if (n == 0) break;
                            length += n;
                            if (Encoding.ASCII.GetString(bytes, 0, length).Contains("\r\n\r\n")) break;
                        }
                        var parts = Encoding.ASCII.GetString(bytes, 0, length).Split('\r')[0].Split(' ');
                        bool valid = parts.Length == 3 && parts[0] == "GET" && parts[1].StartsWith("/?", StringComparison.Ordinal);
                        var query = HttpUtility.ParseQueryString(valid ? parts[1].Substring(2) : "");
                        valid = valid && query["state"] == state;
                        bool approved = valid && !String.IsNullOrEmpty(query["code"]) && query["error"] == null;
                        string text = approved ? "Return to Family Calendar to finish connecting. You may close this tab." :
                            "Sign-in was not completed. Return to Family Calendar.";
                        byte[] reply = Encoding.ASCII.GetBytes("HTTP/1.1 " + (valid ? "200 OK" : "400 Bad Request") +
                            "\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n" +
                            "Content-Security-Policy: default-src 'none'\r\nConnection: close\r\nContent-Length: " + text.Length + "\r\n\r\n" + text);
                        stream.Write(reply, 0, reply.Length);
                        if (!valid) continue;
                        if (!approved) throw new GoogleFailure(403, "Sign-in canceled. No account was added.");
                        return query["code"];
                    }
                    catch (IOException) { /* Ignore an incomplete browser preconnection. */ }
                }
            }
            throw new GoogleFailure(0, "Google sign-in timed out. Try connecting again.");
        }
    }
}

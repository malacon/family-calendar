using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace WarmModern
{
    // A single bounded job. The optional engine only listens on authenticated
    // loopback for the lifetime of this request. No household file is served.
    internal sealed class RecipeAssistant
    {
        const string Pack = "recipes-b13643";
        const string Model = "Qwen3VL-2B-Instruct-Q4_K_M.gguf";
        const string Vision = "mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf";
        const string Missing = "Set up the offline Recipes pack first. You can still use the printed reader or type the recipe.";
        const string Failed = "The local helper couldn’t finish. Try a clearer page or continue by hand.";
        readonly string root;
        readonly object gate = new object();
        CancellationTokenSource active;
        string job;

        public RecipeAssistant(string folder) { root = folder; }

        public void Stop(string key = null)
        {
            lock (gate)
            {
                if (active != null && (key == null || key == job)) active.Cancel();
            }
        }

        public async Task<string> Request(string key, string content, bool page, string provider = null)
        {
            Guid id;
            if (!Guid.TryParse(key, out id) || String.IsNullOrWhiteSpace(content) ||
                content.Length > (page ? 5600000 : 12000) || (page && !content.StartsWith("/9j/", StringComparison.Ordinal)))
                throw new InvalidDataException("Check the page and try again.");
            CancellationTokenSource cancel;
            lock (gate)
            {
                if (active != null) throw new InvalidDataException("The display is already working on a recipe. Try again shortly.");
                job = key;
                active = cancel = new CancellationTokenSource(TimeSpan.FromMinutes(4));
            }
            try
            {
                if (provider != null)
                    return await Task.Run(() => new OnlineReader(root, provider).Read(content, cancel.Token)).ConfigureAwait(false);
#if TEST_BUILD
                string fixture = Path.Combine(root, page ? "recipe-sample.txt" : "meal-sample.json");
                if (File.Exists(fixture))
                {
                    var sample = File.ReadAllText(fixture);
                    if (sample == "WAIT") await Task.Delay(240000, cancel.Token);
                    return sample;
                }
#endif
                string folder = OfflineTools.Folder(root, Pack);
                if (!File.Exists(Path.Combine(folder, "llama-server.exe")) ||
                    !File.Exists(Path.Combine(folder, Model)) || (page && !File.Exists(Path.Combine(folder, Vision))))
                    throw new InvalidDataException(Missing);
                return await Run(folder, content, page, cancel.Token).ConfigureAwait(false);
            }
            catch (InvalidDataException) { throw; }
            catch (Exception) { throw new InvalidDataException(cancel.IsCancellationRequested ?
                "Reading stopped. Your draft is unchanged." : provider == null ? Failed : OnlineReader.Failed); }
            finally
            {
                lock (gate) { active = null; job = null; }
                cancel.Dispose();
            }
        }

        static int Port()
        {
            var server = new TcpListener(IPAddress.Loopback, 0);
            server.ExclusiveAddressUse = true;
            server.Start();
            try { return ((IPEndPoint)server.LocalEndpoint).Port; }
            finally { server.Stop(); }
        }

        sealed class Completion
        {
            public Answer[] choices { get; set; }
            public sealed class Answer
            {
                public string finish_reason { get; set; }
                public Reply message { get; set; }
            }
            public sealed class Reply { public string content { get; set; } }
        }

        async Task<string> Run(string folder, string input, bool page, CancellationToken cancel)
        {
            var port = Port();
            var entropy = new byte[32];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(entropy);
            string password = BitConverter.ToString(entropy).Replace("-", "");
            var args = "--offline --host 127.0.0.1 --port " + port + " --api-key " + password +
                " --no-webui --no-slots --log-disable --cache-ram 0 --parallel 1 --no-warmup" +
                " --threads 2 --threads-batch 2 --ctx-size 4096 -ngl 0 -m " + Model +
                (page ? " --image-max-tokens 768 --mmproj " + Vision : " --no-mmproj");
            var info = OfflineTools.Command(folder, "llama-server.exe", args);
            using (var child = new Process { StartInfo = info })
            using (var http = new HttpClient(new HttpClientHandler { UseProxy = false, UseCookies = false, AllowAutoRedirect = false }) {
                Timeout = TimeSpan.FromMinutes(4), BaseAddress = new Uri("http://127.0.0.1:" + port + "/"),
                MaxResponseContentBufferSize = 128 * 1024
            })
            {
                http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", password);
                child.Start();
                try
                {
                    using (ChildLifetime.Attach(child))
                    using (cancel.Register(() => OfflineTools.Stop(child)))
                    {
                        child.StandardInput.Close();
                        child.BeginErrorReadLine();
                        child.BeginOutputReadLine();
                        var clock = Stopwatch.StartNew();
                        while (true)
                        {
                            cancel.ThrowIfCancellationRequested();
                            if (child.HasExited || clock.Elapsed.TotalSeconds > 75)
                                throw new InvalidDataException("The recipe helper did not start. Check the Recipes pack and Windows C++ runtime.");
                            try
                            {
                                using (var health = await http.GetAsync("health", cancel).ConfigureAwait(false))
                                    if (health.IsSuccessStatusCode && !child.HasExited) break;
                            }
                            catch (HttpRequestException) {}
                            await Task.Delay(320, cancel).ConfigureAwait(false);
                        }
                        var json = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };
                        var body = json.Serialize(Job(input, page));
                        using (var data = new StringContent(body, Encoding.UTF8, "application/json"))
                        using (var response = await http.PostAsync("v1/chat/completions", data, cancel).ConfigureAwait(false))
                        {
                            if (!response.IsSuccessStatusCode) throw new InvalidDataException(Failed);
                            var raw = await response.Content.ReadAsStringAsync().ConfigureAwait(false);
                            var output = json.Deserialize<Completion>(raw);
                            var choice = output.choices[0];
                            if (choice.finish_reason != "stop" || String.IsNullOrWhiteSpace(choice.message.content) ||
                                choice.message.content.Length > 24000) throw new InvalidDataException(Failed);
                            cancel.ThrowIfCancellationRequested();
                            return choice.message.content;
                        }
                    }
                }
                finally { OfflineTools.Stop(child); }
            }
        }

        static object Job(string input, bool page)
        {
            if (!page)
                return new {
                    messages = new[] {
                        new { role = "user", content = "Select one saved recipe for the request. Respect explicitly requested dishes first. Use time, stars and recent meals to break ties. Return only JSON with the integer choice number of the best recipe.\n\n" + input }
                    },
                    response_format = new { type = "json_object", schema = new {
                        type = "object", properties = new { choice = new { type = "integer" } },
                        required = new[] { "choice" }, additionalProperties = false
                    } },
                    temperature = 0, max_tokens = 48, stream = false
                };
            return new {
                messages = new[] { new { role = "user", content = new object[] {
                    new { type = "image_url", image_url = new { url = "data:image/jpeg;base64," + input } },
                    new { type = "text", text = "Copy the handwriting as printed, line by line. Keep the spelling, abbreviations, fractions and numbers exactly. Do not calculate or complete any amount. Do not expand any ditto marks or change units. Mark unreadable text as [?]. Never guess. Include a literal Ingredients heading before the ingredient list and Directions before the method if missing. No Markdown or commentary." }
                } } },
                temperature = 0, max_tokens = 1900, stream = false
            };
        }
    }
}

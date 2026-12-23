using System;
using System.Diagnostics;
using System.IO;
using Microsoft.Win32.SafeHandles;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace WarmModern
{
    // The web views cannot start arbitrary processes, choose a port or see
    // certificate material. Only anonymous pipes carry private configuration.
    internal sealed class HomeLink : IDisposable
    {
        internal sealed class Reply
        {
            public string host { get; set; }
            public string state { get; set; }
            public string expires { get; set; }
            public string renew { get; set; }
            public bool disabled { get; set; }
            public string error { get; set; }
#if TEST_BUILD
            public string testCA { get; set; }
#endif
        }

        readonly Process child;
        SafeFileHandle job;
        bool closed;

        public HomeLink(string root)
        {
            var exe = Path.Combine(Bundle.Folder(root), "Family Calendar Sharing.exe");
            child = new Process {
                StartInfo = new ProcessStartInfo(exe) {
                    UseShellExecute = false, CreateNoWindow = true,
                    RedirectStandardInput = true, RedirectStandardOutput = true,
                    RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8
                }
            };
#if TEST_BUILD
            child.StartInfo.EnvironmentVariables["FAMILY_CALENDAR_TRIAL_NETWORK"] =
                File.ReadAllText(Path.Combine(root, "home-network.json"));
#endif
        }

        public bool Running { get { return !closed && job != null && !child.HasExited; } }

        public string Expires { get; set; }

        public async Task<Reply> Exchange(object request, int timeoutMs)
        {
            if (!Running) throw new IOException();
            byte[] bytes = Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(request) + "\n");
            var input = child.StandardInput.BaseStream;
            await input.WriteAsync(bytes, 0, bytes.Length);
            await input.FlushAsync();
            var output = child.StandardOutput.ReadLineAsync();
            if (await Task.WhenAny(output, Task.Delay(timeoutMs)) != output || closed)
                throw new IOException();
            string line = await output;
            if (String.IsNullOrEmpty(line)) throw new IOException();
            var reply = new JavaScriptSerializer { MaxJsonLength = 256 * 1024 }.Deserialize<Reply>(line);
            if (reply == null) throw new IOException();
            return reply;
        }

        public async Task<Reply> Run(object request, int timeoutMs)
        {
            try
            {
                if (closed) throw new IOException();
                child.Start();
                job = ChildLifetime.Attach(child);
                child.BeginErrorReadLine();
                return await Exchange(request, timeoutMs);
            }
            catch (Exception)
            {
                throw new InvalidOperationException("Windows could not start home sharing. Check the connection and try again.");
            }
        }

        public void Dispose()
        {
            if (closed) return;
            closed = true;
            if (job != null) job.Dispose();
            try { if (!child.HasExited) child.Kill(); }
            catch (InvalidOperationException) {}
            catch (System.ComponentModel.Win32Exception) {}
            child.Dispose();
        }
    }
}

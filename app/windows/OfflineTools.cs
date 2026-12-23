using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace WarmModern
{
    internal static class OfflineTools
    {
        public static string Folder(string root, string pack)
        {
#if TEST_BUILD
            // Tests never read the real user's model packs or machine preferences.
            if (File.Exists(Path.Combine(root, "use-test-packs")))
                return Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,
                    "..", ".cache", "offline-tools", pack));
#endif
            return Path.Combine(root, "Offline tools", pack);
        }

        public static ProcessStartInfo Command(string folder, string exe, string arguments)
        {
            var info = new ProcessStartInfo(Path.Combine(folder, exe), arguments) {
                WorkingDirectory = folder, CreateNoWindow = true, UseShellExecute = false,
                RedirectStandardError = true, RedirectStandardOutput = true,
                RedirectStandardInput = true, StandardOutputEncoding = Encoding.UTF8
            };
            // Neither helper needs credentials, model overrides, a proxy, a user
            // search path, or other network configuration from its parent.
            var variables = info.EnvironmentVariables;
            foreach (var name in variables.Keys.Cast<string>().ToArray())
                if (!Regex.IsMatch(name, "^(SystemRoot|SystemDrive|windir|TEMP|TMP|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS)$",
                    RegexOptions.IgnoreCase)) variables.Remove(name);
            var system = Environment.GetFolderPath(Environment.SpecialFolder.System);
            variables["PATH"] = system;
            variables["OMP_NUM_THREADS"] = "2";
            var location = Path.Combine(Path.GetDirectoryName(folder), "Runtime.txt");
            if (File.Exists(location))
            {
                var runtime = File.ReadAllText(location);
                var apps = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "WindowsApps");
                if (String.Equals(Path.GetDirectoryName(runtime), apps, StringComparison.OrdinalIgnoreCase) &&
                    Regex.IsMatch(Path.GetFileName(runtime), @"\AMicrosoft\.VCLibs\.140\.00\.UWPDesktop_[0-9.]+_x64__8wekyb3d8bbwe\z") &&
                    Directory.Exists(runtime)) variables["PATH"] += ";" + runtime;
            }
            return info;
        }

        public static void Stop(Process child)
        {
            try { if (!child.HasExited) child.Kill(); }
            catch (InvalidOperationException) {}
            catch (System.ComponentModel.Win32Exception) {}
        }
    }
}

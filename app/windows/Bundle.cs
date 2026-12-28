using System;
using System.IO;
using System.Reflection;

namespace WarmModern
{
    // Each build carries its own front end, artwork, notices and WebView2 SDK.
    // Rebuild only missing or changed runtime files. The sibling Data folder is
    // never a deployment target, so replacing the executable preserves edits.
    internal static class Bundle
    {
        const string Prefix = "FamilyCalendar/";
        public static string Folder(string root) { return Path.Combine(root, "Runtime"); }

        public static void Prepare(string root)
        {
            var assembly = Assembly.GetExecutingAssembly();
            string folder = Directory.CreateDirectory(Folder(root)).FullName;
            foreach (string name in assembly.GetManifestResourceNames())
            {
                if (!name.StartsWith(Prefix, StringComparison.Ordinal)) continue;
                string path = Path.GetFullPath(Path.Combine(folder, name.Substring(Prefix.Length)));
                if (!path.StartsWith(folder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("Invalid application resource.");
                using (var source = assembly.GetManifestResourceStream(name))
                {
                    if (Matches(path, source)) continue;
                    source.Position = 0;
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    string temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
                    try
                    {
                        using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                        {
                            source.CopyTo(output);
                            output.Flush(true);
                        }
                        if (File.Exists(path)) File.Replace(temp, path, null);
                        else File.Move(temp, path);
                    }
                    finally { if (File.Exists(temp)) File.Delete(temp); }
                }
            }

            AppDomain.CurrentDomain.AssemblyResolve += (sender, args) =>
            {
                var name = new AssemblyName(args.Name).Name;
                if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms")
                    return null;
                return Assembly.LoadFrom(Path.Combine(folder, name + ".dll"));
            };
        }

        static bool Matches(string path, Stream source)
        {
            if (!File.Exists(path) || new FileInfo(path).Length != source.Length) return false;
            // This runs at every start. Comparing the bytes is several times
            // faster than hashing both copies.
            var left = new byte[1 << 16];
            var right = new byte[left.Length];
            using (var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 1))
                while (true)
                {
                    int count = Fill(file, left);
                    if (count != Fill(source, right)) return false;
                    for (int i = 0; i < count; i++) if (left[i] != right[i]) return false;
                    if (count < left.Length) return true;
                }
        }

        static int Fill(Stream source, byte[] buffer)
        {
            int total = 0, read;
            while (total < buffer.Length && (read = source.Read(buffer, total, buffer.Length - total)) > 0) total += read;
            return total;
        }
    }
}

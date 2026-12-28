using Microsoft.Win32;
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace WarmModern
{
    // Turn this Windows account into a wall calendar, and back. Remember the
    // previous power settings before changing them. Turning this off restores
    // only values that are still ours, so a later change by the owner stays.
    // Everything here is per user and needs no administrator approval.
    internal sealed class DedicatedDisplay
    {
        // A missing value was never changed, either because this PC does not have
        // the setting or because an earlier version of the app left it alone.
        public class Values
        {
            public string scheme { get; set; }
            public uint? sleep { get; set; }
            public uint? hibernate { get; set; }
            public uint? powerButton { get; set; }
            public uint? lid { get; set; }

            public uint? this[PowerSetting setting]
            {
                get
                {
                    switch (setting)
                    {
                        case PowerSetting.Sleep: return sleep;
                        case PowerSetting.Hibernate: return hibernate;
                        case PowerSetting.PowerButton: return powerButton;
                        default: return lid;
                    }
                }
                set
                {
                    switch (setting)
                    {
                        case PowerSetting.Sleep: sleep = value; break;
                        case PowerSetting.Hibernate: hibernate = value; break;
                        case PowerSetting.PowerButton: powerButton = value; break;
                        default: lid = value; break;
                    }
                }
            }
        }

        // Zero means never for the timers and do nothing for the button and lid.
        const uint Off = 0;
        static readonly PowerSetting[] all = (PowerSetting[])Enum.GetValues(typeof(PowerSetting));

        readonly string file;
        readonly IWindowsSettings windows;
        readonly JavaScriptSerializer json = new JavaScriptSerializer();

        public DedicatedDisplay(string root)
        {
            file = Path.Combine(root, "dedicated-display.json");
#if TEST_BUILD
            windows = new TrialSettings(root);
#else
            windows = new WindowsSettings();
#endif
        }

        public bool On { get { return File.Exists(file); } }

        public void Set(bool on)
        {
            if (on) TurnOn(); else TurnOff();
        }

        void TurnOn()
        {
            // Turning it on twice must not record our own values as the original.
            if (!On)
            {
                var scheme = windows.Scheme;
                var before = new Values { scheme = scheme.ToString() };
                foreach (var setting in all) before[setting] = windows.Read(scheme, setting);
                var bytes = Encoding.UTF8.GetBytes(json.Serialize(before));
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                LocalStore.Replace(file, null, output => output.Write(bytes, 0, bytes.Length));
            }
            try
            {
                var before = Read();
                foreach (var setting in all)
                    if (before[setting] != null) windows.Write(Guid.Parse(before.scheme), setting, Off);
                windows.Launch = Command;
            }
            catch (Exception)
            {
                TurnOff();
                throw;
            }
        }

        void TurnOff()
        {
            windows.Launch = null;
            if (!On) return;
            var before = Read();
            var scheme = Guid.Parse(before.scheme);
            // The owner may have deleted that power plan. Nothing is left to restore.
            if (windows.Exists(scheme))
            {
                foreach (var setting in all)
                {
                    var value = before[setting];
                    if (value != null && windows.Read(scheme, setting) == Off) windows.Write(scheme, setting, value.Value);
                }
            }
            File.Delete(file);
        }

        Values Read()
        {
            try
            {
                var value = json.Deserialize<Values>(File.ReadAllText(file));
                Guid.Parse(value.scheme);
                return value;
            }
            catch (Exception)
            {
                throw new InvalidDataException("The saved Windows settings could not be read. Check Power settings in Windows.");
            }
        }

        static string Command { get { return "\"" + Application.ExecutablePath + "\""; } }

        // An update can move the program. Keep the sign-in entry on this copy.
        public void Refresh()
        {
            if (On && windows.Launch != Command) windows.Launch = Command;
        }
    }

    internal enum PowerSetting { Sleep, Hibernate, PowerButton, Lid }

    internal interface IWindowsSettings
    {
        Guid Scheme { get; }
        bool Exists(Guid scheme);
        uint? Read(Guid scheme, PowerSetting setting);
        void Write(Guid scheme, PowerSetting setting, uint value);
        string Launch { get; set; }
    }

#if TEST_BUILD
    // Tests use the same rules on a file. They never touch this PC's settings.
    internal sealed class TrialSettings : IWindowsSettings
    {
        public sealed class Values : DedicatedDisplay.Values
        {
            public string launch { get; set; }
        }
        readonly string file;
        readonly JavaScriptSerializer json = new JavaScriptSerializer();
        public TrialSettings(string root) { file = Path.Combine(root, "test-windows.json"); }
        Values Load()
        {
            if (File.Exists(file)) return json.Deserialize<Values>(File.ReadAllText(file));
            return new Values { scheme = "381b4222-f694-41f0-9685-ff5bb260df2e", sleep = 1800, hibernate = 10800, powerButton = 1, lid = 1 };
        }
        void Edit(Action<Values> change) { var v = Load(); change(v); File.WriteAllText(file, json.Serialize(v)); }
        public Guid Scheme { get { return Guid.Parse(Load().scheme); } }
        public bool Exists(Guid scheme) { return scheme == Scheme; }
        public uint? Read(Guid scheme, PowerSetting setting) { return Load()[setting]; }
        public void Write(Guid scheme, PowerSetting setting, uint value) { Edit(v => v[setting] = value); }
        public string Launch { get { return Load().launch; } set { Edit(v => v.launch = value); } }
    }
#else
    // https://learn.microsoft.com/windows/win32/power/power-policy-settings
    internal sealed class WindowsSettings : IWindowsSettings
    {
        const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        const string Name = "Family Calendar";
        static readonly Guid sleepGroup = new Guid("238c9fa8-0aad-41ed-83f4-97be242c8f20");
        static readonly Guid buttonGroup = new Guid("4f971e89-eebd-4455-a8de-9e59040e7347");

        // Every value is the one for a PC that is plugged in.
        static void Find(PowerSetting setting, out Guid group, out Guid id)
        {
            group = setting == PowerSetting.Sleep || setting == PowerSetting.Hibernate ? sleepGroup : buttonGroup;
            switch (setting)
            {
                case PowerSetting.Sleep: id = new Guid("29f6c1db-86da-48c5-9fdb-f2b67b1f44da"); break;
                case PowerSetting.Hibernate: id = new Guid("9d7815a6-7ee4-497e-8888-515a05f02364"); break;
                case PowerSetting.PowerButton: id = new Guid("7648efa3-dd9c-4e3e-b566-50f929386280"); break;
                default: id = new Guid("5ca83367-6e45-459f-a27b-476b1d01c936"); break;
            }
        }

        [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr scheme);
        [DllImport("powrprof.dll")] static extern uint PowerSetActiveScheme(IntPtr root, ref Guid scheme);
        [DllImport("powrprof.dll")] static extern uint PowerReadACValueIndex(IntPtr root, ref Guid scheme, ref Guid group, ref Guid setting, out uint value);
        [DllImport("powrprof.dll")] static extern uint PowerWriteACValueIndex(IntPtr root, ref Guid scheme, ref Guid group, ref Guid setting, uint value);
        [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr memory);

        static void Check(uint code)
        {
            if (code != 0) throw new InvalidOperationException("Windows could not change its power settings (" + code + "). They may be managed by an organization.");
        }

        public Guid Scheme
        {
            get
            {
                IntPtr memory;
                Check(PowerGetActiveScheme(IntPtr.Zero, out memory));
                try { return (Guid)Marshal.PtrToStructure(memory, typeof(Guid)); }
                finally { LocalFree(memory); }
            }
        }

        static uint Get(Guid scheme, PowerSetting setting, out uint value)
        {
            Guid group, id;
            Find(setting, out group, out id);
            return PowerReadACValueIndex(IntPtr.Zero, ref scheme, ref group, ref id, out value);
        }

        public bool Exists(Guid scheme) { uint value; return Get(scheme, PowerSetting.Sleep, out value) == 0; }

        public uint? Read(Guid scheme, PowerSetting setting)
        {
            const uint missing = 2;
            uint value, code = Get(scheme, setting, out value);
            if (code == missing) return null;
            Check(code);
            return value;
        }

        public void Write(Guid scheme, PowerSetting setting, uint value)
        {
            Guid group, id;
            Find(setting, out group, out id);
            Check(PowerWriteACValueIndex(IntPtr.Zero, ref scheme, ref group, ref id, value));
            // Windows applies an edited plan when it is selected again. Leave a
            // different plan that the owner has chosen since then in charge.
            if (scheme == Scheme) Check(PowerSetActiveScheme(IntPtr.Zero, ref scheme));
        }

        public string Launch
        {
            get { using (var key = Registry.CurrentUser.OpenSubKey(RunKey)) return key == null ? null : key.GetValue(Name) as string; }
            set
            {
                using (var key = Registry.CurrentUser.CreateSubKey(RunKey))
                    if (value == null) key.DeleteValue(Name, false); else key.SetValue(Name, value);
            }
        }
    }
#endif

    // A second, windowless copy reopens a dedicated display after a crash. A
    // normal close ends with code 0 and stays closed. Give up after three
    // quick failures so a broken PC does not flash a window all night.
    internal static class DisplayGuard
    {
        public const int Limit = 3;
        static readonly TimeSpan steady = TimeSpan.FromMinutes(10);

        static bool started;

        public static void Start(int recoveries)
        {
            if (started) return;
            started = true;
            using (var self = Process.GetCurrentProcess())
                Launch("--guard " + self.Id + " " + recoveries);
        }

        static void Launch(string arguments)
        {
            using (Process.Start(new ProcessStartInfo(Application.ExecutablePath, arguments) { UseShellExecute = false })) {}
        }

        public static void Run(string root, int id, int recoveries)
        {
            var clock = Stopwatch.StartNew();
            using (var display = Process.GetProcessById(id))
            {
                // Windows can reuse a process number. Only watch our own program.
                if (!Same(display, Application.ExecutablePath)) return;
                var handle = display.Handle; // Keeps the exit code readable.
                display.WaitForExit();
                if (display.ExitCode == 0) return;
            }
            if (clock.Elapsed > steady) recoveries = 0;
            if (recoveries >= Limit || !new DedicatedDisplay(root).On) return;
            Launch("--recovered " + (recoveries + 1));
        }

        delegate bool WindowVisitor(IntPtr window, IntPtr state);
        [DllImport("user32.dll")] static extern bool EnumWindows(WindowVisitor visit, IntPtr state);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int length);
        [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint message, IntPtr first, IntPtr second);

        static bool Same(Process process, string path)
        {
            try { return String.Equals(process.MainModule.FileName, path, StringComparison.OrdinalIgnoreCase); }
            catch (Exception) { return false; }
        }

        // Setup asks open copies in one install folder to close. An open draft
        // still gets its normal prompt, and declining it stops the update.
        public static bool Close(string folder)
        {
            string prefix = Path.GetFullPath(folder).TrimEnd('\\') + "\\";
            int self = Process.GetCurrentProcess().Id;
            var open = Process.GetProcessesByName("Family Calendar").Where(p => {
                try { return p.Id != self && p.MainModule.FileName.StartsWith(prefix, StringComparison.OrdinalIgnoreCase); }
                catch (Exception) { return false; }
            }).ToArray();
            // Find the display by its title. Process.MainWindowHandle misses a
            // window that is hidden from the taskbar.
            EnumWindows((window, state) => {
                uint owner;
                GetWindowThreadProcessId(window, out owner);
                var title = new StringBuilder(64);
                GetWindowText(window, title, title.Capacity);
                const uint close = 0x0010;
                if (title.ToString() == "Family Calendar" && open.Any(p => p.Id == owner))
                    PostMessage(window, close, IntPtr.Zero, IntPtr.Zero);
                return true;
            }, IntPtr.Zero);
            var wait = Stopwatch.StartNew();
            foreach (var process in open)
            {
                int left = Math.Max(0, 30000 - (int)wait.ElapsedMilliseconds);
                if (!process.WaitForExit(left)) return false;
            }
            return true;
        }
    }
}

using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Security.Principal;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// The standalone csc build has no project file to emit this attribute.
// Without it the CLR uses legacy networking defaults that reject Windows TLS selection.
[assembly: TargetFramework(".NETFramework,Version=v4.8")]
[assembly: AssemblyTitle("Family Calendar")]
[assembly: AssemblyProduct("Family Calendar")]
[assembly: AssemblyDescription("Warm Modern family dashboard")]
[assembly: AssemblyVersion("0.6.3.0")]
[assembly: AssemblyInformationalVersion("0.6.3-preview.1")]
#if TEST_BUILD
[assembly: AssemblyConfiguration("Test")]
#else
[assembly: AssemblyConfiguration("Release")]
#endif

namespace WarmModern
{
    internal static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try
            {
                string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Family Calendar");
                string name = @"Local\WarmModern.FamilyCalendar." + WindowsIdentity.GetCurrent().User.Value;
#if TEST_BUILD
                root = Environment.GetEnvironmentVariable("FAMILY_CALENDAR_TEST_DATA");
                if (String.IsNullOrWhiteSpace(root)) throw new InvalidOperationException("Test directory required.");
                name += ".test." + new DirectoryInfo(root).Name;
#endif
                string command = args.Length > 0 ? args[0] : "";
                if (command == "--guard")
                {
                    DisplayGuard.Run(root, Int32.Parse(args[1]), Int32.Parse(args[2]));
                    return 0;
                }
                if (command == "--close") return DisplayGuard.Close(args[1]) ? 0 : 1;
                var dedicated = new DedicatedDisplay(root);
                if (command == "--dedicated")
                {
                    dedicated.Set(args[1] == "on");
                    return 0;
                }
                bool first;
                using (var wake = new EventWaitHandle(false, EventResetMode.AutoReset, name, out first))
                {
                    if (!first) { wake.Set(); return 0; }
                    Bundle.Prepare(root);
                    if (command == "--setup") FirstRun.Request(root);
                    if (dedicated.On)
                    {
                        // Leave a failure to the guard instead of waiting on a dialog nobody
                        // will see. After its last attempt, stay on screen with the reason.
                        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
                        dedicated.Refresh();
                        int recoveries = command == "--recovered" ? Int32.Parse(args[1]) : 0;
                        DisplayGuard.Start(recoveries);
                        guarded = recoveries < DisplayGuard.Limit;
                    }
                    RunWindow(root, wake);
                }
                return Environment.ExitCode;
            }
            catch (Exception error)
            {
#if TEST_BUILD
                var folder = Environment.GetEnvironmentVariable("FAMILY_CALENDAR_TEST_DATA");
                if (!String.IsNullOrWhiteSpace(folder)) File.WriteAllText(Path.Combine(folder, "startup-error.txt"), error.ToString());
#else
                if (!guarded) MessageBox.Show("Family Calendar could not open.\n\n" + error.Message,
                    "Family Calendar", MessageBoxButtons.OK, MessageBoxIcon.Error);
#endif
                return 1;
            }
        }

        static bool guarded;

        // Resolve WebView2 only after the bundled assemblies are available.
        [MethodImpl(MethodImplOptions.NoInlining)]
        static void RunWindow(string root, EventWaitHandle wake)
        {
            CoreWebView2Environment.SetLoaderDllFolderPath(Bundle.Folder(root));
            using (var store = new LocalStore(root))
            using (var window = new CalendarWindow(root, store))
            {
                var registration = ThreadPool.RegisterWaitForSingleObject(wake,
                    (state, timeout) => window.Wake(), null, Timeout.Infinite, false);
                try { Application.Run(window); }
                finally { registration.Unregister(null); }
            }
        }
    }

    // Setup opens the first-run steps. They stay pending across restarts until
    // the household finishes them. A portable copy starts in Demo as before.
    internal static class FirstRun
    {
        static string Marker(string root) { return Path.Combine(root, "first-run"); }
        public static bool Pending(string root) { return File.Exists(Marker(root)); }
        public static void Finish(string root) { File.Delete(Marker(root)); }
        public static void Request(string root)
        {
            using (var store = new LocalStore(root))
                if (!store.Exists("family")) File.WriteAllText(Marker(root), "");
        }
    }

    internal sealed class Request
    {
        public int id { get; set; }
        public string action { get; set; }
        public string provider { get; set; }
        public string workspace { get; set; }
        public string content { get; set; }
        public string iconTicket { get; set; }
        public string key { get; set; }
        public string[] keys { get; set; }
        public bool value { get; set; }
        public GoogleCommand google { get; set; }
        public bool? launchFullscreen { get; set; }
#if TEST_BUILD
        public bool inFront { get; set; }
        public bool pluggedIn { get; set; }
#endif
    }

    internal sealed class CalendarWindow : Form
    {
        const string Origin = "https://calendar.example";
        const string Page = Origin + "/index.html";
        readonly string root;
        readonly LocalStore store;
        readonly DedicatedDisplay dedicated;
        readonly Updates updates;
        readonly GoogleService google;
        CompanionServer companion, installer;
        readonly HomeAddress home;
        readonly RecipeAssistant recipes;
        readonly Voice voice;
        WebView2 view;
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024 };
        bool fullscreen;
        bool dirty;
        bool saving;
        bool active;
#if TEST_BUILD
        bool voiceForeground = true;
#else
        bool voiceForeground;
#endif
        bool requestDisplay;
        bool holdingDisplay;
        bool interrupted;
        int generation;
        DateTime lastRecovery = DateTime.MinValue;
        Rectangle oldBounds;
        FormWindowState oldState;

        public CalendarWindow(string root, LocalStore store)
        {
            this.root = root;
            this.store = store;
            home = new HomeAddress(root);
            google = new GoogleService(root);
            dedicated = new DedicatedDisplay(root);
            updates = new Updates(root);
            recipes = new RecipeAssistant(root);
            voice = new Voice(root);
            Text = "Family Calendar";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = Color.FromArgb(247,239,223);
            MinimumSize = new Size(640,480);
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(1200,750);
            WindowState = FormWindowState.Maximized;
#if TEST_BUILD
            ShowInTaskbar = false;
            WindowState = FormWindowState.Normal;
            StartPosition = FormStartPosition.Manual;
            Location = new Point(-4000, 0);
            ClientSize = new Size(1366, 768);
#endif
            // Choose the native frame before Application.Run can show a title bar.
            if (store.LaunchFullscreen) SetFullscreen(true);
            Shown += (s, e) => Open();
            FormClosing += BeforeClose;
            Activated += (s, e) => { active = true; UpdateDisplay(); };
            Deactivate += (s, e) => { active = false; UpdateDisplay(); };
#if !TEST_BUILD
            Activated += (s, e) => VoiceFocus(true);
            Deactivate += (s, e) => VoiceFocus(false);
#endif
            Resize += (s, e) => UpdateDisplay();
            FormClosed += (s, e) => { StopCompanion(); recipes.Stop(); voice.Stop(); google.Cancel(); updates.Stop(); requestDisplay = false; UpdateDisplay(); };
        }

        // Stop in native code as soon as the window loses focus, even if
        // the renderer has been suspended or cannot process its next event.
        void VoiceFocus(bool foreground)
        {
            voiceForeground = foreground;
            if (!foreground) voice.Stop();
            if (view != null && !view.IsDisposed && view.CoreWebView2 != null && view.CoreWebView2.Source == Page)
                view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { voiceForeground }));
        }

        void StopLists()
        {
            if (installer != null) installer.Dispose();
            installer = null;
        }

        void StopCompanion()
        {
            StopLists();
            if (companion != null) companion.Dispose();
            companion = null;
        }

        // This power request belongs to the UI thread. Never change power plans or wake a sleeping PC.
        // https://learn.microsoft.com/windows/win32/api/winbase/nf-winbase-setthreadexecutionstate
#if TEST_BUILD
        bool connected;
#else
        [DllImport("kernel32.dll")]
        static extern uint SetThreadExecutionState(uint flags);
#endif

        void UpdateDisplay()
        {
#if !TEST_BUILD
            bool connected = SystemInformation.PowerStatus.PowerLineStatus == PowerLineStatus.Online;
#endif
            bool hold = requestDisplay && active && fullscreen && WindowState != FormWindowState.Minimized
                && connected;
            if (hold == holdingDisplay) return;
#if TEST_BUILD
            // Exercise the normal gating logic without keeping the test machine awake.
            holdingDisplay = hold;
#else
            const uint continuous = 0x80000000, systemRequired = 1, displayRequired = 2;
            uint flags = hold ? continuous | systemRequired | displayRequired : continuous;
            if (SetThreadExecutionState(flags) != 0) holdingDisplay = hold;
#endif
        }

        void PowerChange(long code)
        {
            // Sleep can move a laptop to a different Wi-Fi network. Do not leave
            // either listener open while Windows re-identifies its connection.
            const int Suspend = 4, ResumeAutomatic = 18;
            if (code == Suspend || code == ResumeAutomatic) StopCompanion();
            UpdateDisplay();
        }

        protected override void WndProc(ref Message m)
        {
            const int WmPowerBroadcast = 0x0218;
            base.WndProc(ref m);
            if (m.Msg == WmPowerBroadcast) PowerChange(m.WParam.ToInt64());
        }

        public void Wake()
        {
            if (IsDisposed || !IsHandleCreated) return;
            try
            {
                BeginInvoke(new Action(() =>
                {
                    if (WindowState == FormWindowState.Minimized)
                        WindowState = fullscreen ? FormWindowState.Normal : FormWindowState.Maximized;
                    Activate();
                    if (view != null && !view.IsDisposed) view.Focus();
                }));
            }
            catch (InvalidOperationException) { }
        }

        async void Open()
        {
            try
            {
                view = new WebView2();
                view.Dock = DockStyle.Fill;
                view.DefaultBackgroundColor = BackColor;
                view.AllowExternalDrop = false;
                Controls.Add(view);
                var current = view;
                string site = Path.Combine(Bundle.Folder(root), "dashboard");
                var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(root, "WebView"));
                if (IsDisposed || current != view) return;
                await view.EnsureCoreWebView2Async(environment);
                if (IsDisposed || current != view) return;
                var core = view.CoreWebView2;
                core.SetVirtualHostNameToFolderMapping("calendar.example", site, CoreWebView2HostResourceAccessKind.Deny);
                core.SetVirtualHostNameToFolderMapping("pictures.calendar.example", store.Pictures, CoreWebView2HostResourceAccessKind.DenyCors);
                const string album = "https://album.calendar.example/";
                core.AddWebResourceRequestedFilter(album + "*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += async (s, args) =>
                {
                    var uri = args.Request.Uri;
                    if (!uri.StartsWith(album, StringComparison.Ordinal)) return;
                    var pending = args.GetDeferral();
                    try
                    {
                        byte[] image = null;
                        if (args.Request.Method == "GET" && store.Active == "family" && uri.Length == album.Length + 68 &&
                            uri.EndsWith(".jpg", StringComparison.Ordinal))
                            image = await Task.Run(() => google.ReadPhoto(uri.Substring(album.Length, 64)));
                        if (IsDisposed || view != current) return;
                        args.Response = environment.CreateWebResourceResponse(
                            image == null ? null : new MemoryStream(image, false),
                            image == null ? 404 : 200, image == null ? "Not found" : "OK",
                            "Content-Type: image/jpeg\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
                    }
                    catch (ObjectDisposedException) {}
                    finally { try { pending.Complete(); } catch (Exception) {} }
                };
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsGeneralAutofillEnabled = false;
                core.Settings.IsPasswordAutosaveEnabled = false;
                core.Settings.IsSwipeNavigationEnabled = false;
                core.Settings.IsZoomControlEnabled = false;
                core.Settings.AreHostObjectsAllowed = false;
                core.NavigationStarting += (s, args) =>
                {
                    args.Cancel = args.Uri != Page;
                    if (!args.Cancel) { generation++; StopCompanion(); recipes.Stop(); voice.Stop(); }
                };
                core.NewWindowRequested += (s, args) => { args.Handled = true; };
                core.PermissionRequested += (s, args) => { args.State = CoreWebView2PermissionState.Deny; };
                core.DownloadStarting += (s, args) => { args.Cancel = true; };
                core.WebMessageReceived += OnMessage;
                core.NavigationCompleted += (s, args) =>
                {
                    if (current != view || IsDisposed) return;
                    if (args.IsSuccess) view.Focus();
                    else if (args.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                        Fail("The dashboard could not load. " + args.WebErrorStatus);
                };
                core.ProcessFailed += (s, args) =>
                {
                    if (current != view || IsDisposed || Disposing) return;
                    var kind = args.ProcessFailedKind;
                    if (kind == CoreWebView2ProcessFailedKind.RenderProcessExited ||
                        kind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
                        BeginInvoke(new Action(() => RecoverDisplay(current)));
                };
                core.Navigate(Page);
            }
            catch (Exception error)
            {
                if (!IsDisposed) Fail("Check that Microsoft Edge WebView2 Runtime is installed.\n\n" + error.Message);
            }
        }

        // Rebuild an exited WebView outside its callback. The Windows window,
        // single-instance handle and saved calendar stay in place. Never loop
        // indefinitely if the local runtime keeps failing.
        void RecoverDisplay(WebView2 previous)
        {
            if (IsDisposed || Disposing || view != previous) return;
            StopCompanion();
            recipes.Stop(); voice.Stop();
            google.Cancel();
            interrupted = dirty;
            dirty = false;
            requestDisplay = false;
            UpdateDisplay();
            if (DateTime.UtcNow - lastRecovery < TimeSpan.FromSeconds(30))
            {
                Fail("The display stopped repeatedly. Reopen Family Calendar to load your saved changes.");
                return;
            }
            lastRecovery = DateTime.UtcNow;
            generation++;
            if (!saving) store.CancelImport();
            view = null;
            Controls.Remove(previous);
            previous.Dispose();
            Open();
        }

        void Fail(string message)
        {
            if (IsDisposed || Disposing) return;
#if TEST_BUILD
            File.WriteAllText(Path.Combine(root, "startup-error.txt"), message);
            Environment.ExitCode = 1;
#else
            MessageBox.Show(this, message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
#endif
            dirty = false;
            Close();
        }

        void BeforeClose(object sender, FormClosingEventArgs e)
        {
            if (e.CloseReason != CloseReason.UserClosing) return;
            if (saving) { e.Cancel = true; return; }
            if (dirty)
                e.Cancel = MessageBox.Show(this, "Close and discard your unsaved edit?", Text,
                    MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes;
        }

        void SetFullscreen(bool value)
        {
            if (fullscreen == value) return;
            fullscreen = value;
            if (value)
            {
                Rectangle screen = (IsHandleCreated ? Screen.FromControl(this) : Screen.PrimaryScreen).Bounds;
#if TEST_BUILD
                screen.X = -4000;
#endif
                oldState = WindowState;
                oldBounds = RestoreBounds;
                WindowState = FormWindowState.Normal;
                StartPosition = FormStartPosition.Manual;
                FormBorderStyle = FormBorderStyle.None;
                Bounds = screen;
            }
            else
            {
                FormBorderStyle = FormBorderStyle.Sizable;
                Bounds = oldBounds;
                WindowState = oldState;
            }
            UpdateDisplay();
            if (view != null) view.Focus();
        }

        // Schedule native dialogs outside the WebView2 message callback, which must not be re-entered.
        void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (e.Source != Page || IsDisposed || view == null || sender != view.CoreWebView2) return;
            int origin = generation;
            Request request;
            try { request = json.Deserialize<Request>(e.WebMessageAsJson); }
            catch (ArgumentException) { return; }
            if (request == null || request.id < 1) return;
            BeginInvoke(new Action(() => Dispatch(request, origin)));
        }

        async void Dispatch(Request request, int origin)
        {
            if (IsDisposed || origin != generation || view == null || view.CoreWebView2 == null || view.CoreWebView2.Source != Page) return;
            object result = null;
            string error = null;
            try
            {
                switch (request.action)
                {
                    case "dedicate":
                        dedicated.Set(request.value);
                        if (request.value) { store.LaunchFullscreen = true; DisplayGuard.Start(0); }
                        result = dedicated.On;
                        break;
                    case "updates":
                        switch (request.key)
                        {
                            case "on": updates.SetAutomatic(true); break;
                            case "off": updates.SetAutomatic(false); break;
                            case "auto": await updates.Check(true); break;
                            case "check": await updates.Check(false); break;
                            case "install":
                                if (dirty || saving) throw new InvalidOperationException("Finish your edit before updating.");
                                updates.Install(companion != null && companion.Running);
                                break;
                        }
                        result = updates.Status();
                        break;
                    case "finishSetup":
                        FirstRun.Finish(root);
                        break;
                    // Only an administrator can change these hours, so Windows asks for them itself.
                    case "activeHours":
#if !TEST_BUILD
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("ms-settings:windowsupdate-activehours") { UseShellExecute = true });
#endif
                        break;
                    case "networkSettings":
#if !TEST_BUILD
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("ms-settings:network-status") { UseShellExecute = true });
#endif
                        break;
                    case "removeHome":
                        if (companion != null && companion.Running || installer != null && installer.Running)
                            throw new InvalidOperationException("Stop sharing and close the installation window first.");
                        await home.Remove(request.key);
                        break;
                    case "stopHomeSetup":
                        home.StopSetup();
                        break;
                    case "reserveHome":
                    case "prepareHome":
                        if (!request.value) throw new InvalidOperationException("Review the address terms first.");
                        result = await home.Prepare(request.key, request.action == "reserveHome");
                        break;
                    case "hasHome":
                        result = home.Registered;
                        break;
                    case "homeStatus":
                        result = await Task.Run(() => home.Status());
                        break;
                    case "startLists":
                        if (store.Active != "family") throw new InvalidOperationException("Open the household first.");
                        StopLists();
                        var lists = installer = CompanionServer.Installer(root, home, request.key, request.content);
                        try { result = await lists.Start(); }
                        catch
                        {
                            if (installer == lists) StopLists();
                            throw;
                        }
                        break;
                    case "listsRunning":
                        result = installer != null && installer.Running;
                        break;
                    case "stopLists":
                        StopLists();
                        break;
                    case "startCompanion":
                        StopCompanion();
                        var server = new CompanionServer(root, home, google, (key, payload, iconTicket) =>
                            view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { companion = key, payload, iconTicket })));
                        companion = server;
                        try { result = await server.Start(); }
                        catch
                        {
                            if (companion == server) StopCompanion();
                            throw;
                        }
                        break;
                    case "companionRunning":
                        result = companion != null && companion.Running;
                        break;
                    case "stopCompanion":
                        StopCompanion();
                        break;
                    case "companionReply":
                        if (companion != null) companion.Reply(request.key, request.content, request.iconTicket);
                        break;
                    case "checkPin":
                        store.CheckPin(request.key);
                        break;
                    case "setPin":
                        store.SetPin(request.key, request.content);
                        break;
                    case "status":
                        result = new { workspace = store.Active, fullscreen = fullscreen, launchFullscreen = store.LaunchFullscreen, version = Application.ProductVersion, interrupted = interrupted, adminPin = store.HasPin, dedicated = dedicated.On, firstRun = FirstRun.Pending(root), resumeSharing = updates.TakeSharing() };
                        interrupted = false;
                        break;
                    case "open":
                        result = store.Read(request.workspace, request.key);
                        break;
                    case "exists":
                        result = store.Exists(request.workspace);
                        break;
                    case "history":
                        result = store.History(request.workspace);
                        break;
                    case "activate":
                        StopLists(); recipes.Stop(); voice.Stop();
                        store.Active = request.workspace;
                        break;
                    case "save":
                        saving = true;
                        try {
                            store.Save(request.workspace, request.content);
                            if (request.launchFullscreen.HasValue) store.LaunchFullscreen = request.launchFullscreen.Value;
                        }
                        finally { saving = false; }
                        break;
                    case "editing":
                        dirty = request.value;
                        break;
                    case "fullscreen":
                        SetFullscreen(request.value);
                        result = fullscreen;
                        break;
                    case "awake":
                        requestDisplay = request.value;
                        UpdateDisplay();
                        result = holdingDisplay;
                        break;
                    case "voiceReady":
                        result = voice.Ready();
                        break;
                    case "stopVoice":
                        voice.Stop(request.key);
                        break;
                    case "listenVoice":
                    case "wakeVoice":
                    case "speakVoice":
                        if (!voiceForeground) throw new InvalidOperationException("Bring Family Calendar to the front to use voice commands.");
                        result = await voice.Run(request.action, request.key, request.content, () =>
                            BeginInvoke(new Action(() => {
                                if (!IsDisposed && view != null && origin == generation && view.CoreWebView2 != null)
                                    view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { decoding = request.key }));
                            })));
                        break;
                    case "cookbookReader":
                        result = store.Active == "family" ? store.CookbookReader : "off";
                        break;
                    case "setCookbookReader":
                        if (store.Active != "family") throw new InvalidOperationException("Open the household first.");
                        if (request.key != "off" && await Task.Run(() => new OnlineReader(root, request.key).Status()) != "ready")
                            throw new InvalidOperationException("Check your subscription sign-in again.");
                        if (origin != generation || store.Active != "family") return;
                        store.CookbookReader = request.key;
                        break;
                    case "checkReader":
                        if (store.Active != "family") throw new InvalidOperationException("Open the household first.");
                        result = await Task.Run(() => new OnlineReader(root, request.key).Status());
                        break;
                    case "readerGuide":
                    case "readerSignIn":
                        if (store.Active != "family") throw new InvalidOperationException("Open the household first.");
                        new OnlineReader(root, request.key).OpenSetup(request.action == "readerGuide");
                        break;
                    case "readOnline":
                        if (store.Active != "family" || !request.value || request.provider == "off" ||
                            request.provider != store.CookbookReader)
                            throw new InvalidOperationException("Check your online reader and confirm this page again.");
                        result = await recipes.Request(request.key, request.content, true, request.provider);
                        break;
                    case "mealIdea":
                    case "interpretPage":
                        result = await Task.Run(() => recipes.Request(request.key, request.content, request.action == "interpretPage"));
                        break;
                    case "cancelRecipeHelp":
                        recipes.Stop(request.key);
                        break;
                    case "endPhoneConsent":
                        google.StopConsent(request.key);
                        break;
                    case "phoneColorStatus":
                        result = google.PhoneColorStatus(request.key);
                        break;
                    case "cancelGoogle":
                        google.Cancel();
                        break;
                    case "beginPhoneColors":
                    case "beginGoogle":
                    case "reviewGoogle":
                    case "claimPhonePhotos":
                    case "pickGooglePhotos":
                    case "downloadGooglePhoto":
                    case "stageGooglePhoto":
                    case "endGooglePhotos":
                    case "readSeries":
                    case "personalRead":
                    case "personalPublish":
                    case "shoppingRead":
                    case "shoppingAppend":
                    case "driveList":
                    case "driveRead":
                    case "driveAppend":
                    case "drivePublish":
                    case "google":
                        if (store.Active != "family" || request.google == null)
                            throw new InvalidDataException("Open your household to use Google.");
                        if (request.action != "google") request.google.action = request.action;
                        if (request.google.action == "beginGoogle" || request.google.action == "beginPhoneColors")
                        {
                            if (companion == null || !companion.Running) throw new InvalidDataException("Sharing is off.");
                            request.google.file = companion.Origin;
                        }
                        string clientFile = null;
                        bool webFile = request.google.action == "beginPhoneColors" && request.google.replace;
                        if (request.google.action == "configure" || webFile)
                        {
#if TEST_BUILD
                            clientFile = Path.Combine(root, webFile ? "google-web-client.json" : "google-client.json");
#else
                            using (var dialog = new OpenFileDialog {
                                Title = webFile ? "Choose the Google Web application client file" : "Choose the Google Desktop app client file",
                                Filter = "Google client file (*.json)|*.json",
                                CheckFileExists = true, RestoreDirectory = true })
                            {
                                if (dialog.ShowDialog(this) == DialogResult.OK) clientFile = dialog.FileName;
                            }
#endif
                        }
                        result = await Task.Run(() => google.Run(request.google, clientFile));
                        break;
                    case "readPicture":
                        result = await Task.Run(() => store.ReadPicture(request.key));
                        break;
                    case "picture":
                        result = store.AddPicture(Convert.FromBase64String(request.content));
                        break;
                    case "export":
#if TEST_BUILD
                        store.Export(Path.Combine(root, "transfer.familycalendar"), request.workspace, request.keys);
                        result = true;
#else
                        using (var dialog = new SaveFileDialog {
                            Title = "Save a Family Calendar backup", Filter = "Family Calendar backup|*.familycalendar",
                            FileName = "Family Calendar " + request.workspace + " " + DateTime.Today.ToString("yyyy-MM-dd") + ".familycalendar",
                            AddExtension = true, OverwritePrompt = true, RestoreDirectory = true })
                        {
                            if (dialog.ShowDialog(this) == DialogResult.OK)
                            {
                                string file = dialog.FileName;
                                saving = true;
                                try { await Task.Run(() => store.Export(file, request.workspace, request.keys)); }
                                finally { saving = false; }
                                result = true;
                            }
                            else result = false;
                        }
#endif
                        break;
                    case "import":
#if TEST_BUILD
                        result = store.InspectBackup(Path.Combine(root, "transfer.familycalendar"));
#else
                        using (var dialog = new OpenFileDialog {
                            Title = "Open a Family Calendar backup", Filter = "Family Calendar backup|*.familycalendar",
                            CheckFileExists = true, RestoreDirectory = true })
                        {
                            if (dialog.ShowDialog(this) == DialogResult.OK) result = store.InspectBackup(dialog.FileName);
                        }
#endif
                        break;
#if TEST_BUILD
                    case "testVoiceStats":
                        result = VoiceProbe.Read(request.value, voice.Busy);
                        break;
                    case "testVoice":
                        if (request.key == "foreground" || request.key == "background") VoiceFocus(request.key == "foreground");
                        else result = voice.Test(request.key, request.content);
                        break;
                    case "testSuspend":
                        PowerChange(4);
                        break;
                    case "testPower":
                        active = request.inFront;
                        connected = request.pluggedIn;
                        UpdateDisplay();
                        result = new { requested = requestDisplay, held = holdingDisplay };
                        break;
                    case "testClose":
                        dirty = false;
                        BeginInvoke(new Action(Close));
                        break;
#endif
                    case "restorePictures":
                        saving = true;
                        try { await Task.Run(() => store.RestorePictures(request.keys)); }
                        finally { saving = false; }
                        break;
                    case "cancelImport":
                        store.CancelImport();
                        break;
                    default:
                        throw new InvalidOperationException("Unknown calendar action.");
                }
            }
            catch (Exception ex) { error = ex.Message; }
            if (!IsDisposed && origin == generation && view != null && view.CoreWebView2 != null && view.CoreWebView2.Source == Page)
                view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { id = request.id, result, error }));
        }
    }
}

# Family Calendar for Windows

[Follow the illustrated setup guide](SETUP.md), [pair a phone in the companion preview](COMPANION.md) or [see the dashboard screenshots](../README.md#screenshots).

**Trying the preview?** Save a household backup with your current version first. An older executable may reject the new recipe, meal and grocery fields. Builds opened under one Windows account share the same household files.

Open **Family Calendar** from the desktop or the Start menu. If you have the Windows ZIP, extract it and double-click **Family Calendar.exe**. For a fresh checkout, follow the [Windows build instructions](#for-development).

Family Calendar opens full screen on the landscape Fujitsu. It runs as a standalone Windows app. The wall works on its own. The paired Companion uses home Wi-Fi, the running display and a browser. Its optional [home address](COMPANION.md#what-happens-to-the-address) uses public DNS and a trusted certificate. [Family lists](CLOUD.md) can sync through Google while the display sleeps. [Recipe assistance and voice](OFFLINE.md) run on Windows with optional downloads. Household tools work offline. Sign-in, Google Calendar refresh and edits, and new Google Photos selections require an internet connection. The x64 build uses .NET Framework 4.8 and the Microsoft Edge WebView2 Runtime, both installed on this PC.

**Updating.** A copy installed with the setup program [updates itself overnight](SETUP.md#keep-it-up-to-date). Use **Settings → Household → Updates → Update automatically** to turn this on or off. For a ZIP or shortcut-only copy, run Setup once. **Settings** should now show **Family Calendar 0.6.3-preview.1** below the list of sections. Windows file details show **0.6.3.0**.

This update adds optional [Google calendar color syncing](GOOGLE.md#sync-calendar-colors) with approval on the display or a phone. [Family lists](CLOUD.md#install-family-lists) now retries first sign-in setup when the phone reconnects.

Version 0.6.2 added all three meals for the selected day, personal and shared calendar setup, phone sharing, event moves and clearer family colors.

Version 0.6.0 added an installer, a [dedicated display](SETUP.md#make-this-pc-a-dedicated-display) setting, automatic updates, [calendars by private link](GOOGLE.md#show-a-calendar-without-signing-in), and [Google sign-in](GOOGLE.md#sign-in) and [Family lists](CLOUD.md) without your own Google project.

## First run

1. **Try Demo.** Read-only sample events, example weather, recipes and pictures are labeled. Changes to lists, meals and chores in Demo stay separate.
2. **Start your household.** On Home, tap **Demo → Use my household**. Enter a household name and at least one person, or choose **Restore a household backup**. You can add people later in Family.
3. **[Connect Google](GOOGLE.md).** Open **Settings → Connections → Google calendars**. Tap **Connect a Google account**, then [Family calendars](GOOGLE.md#family-calendars) to create or choose a shared calendar and a personal calendar for each person. Use **Phone sharing** to set viewing or editing access per person and calendar. **Add** still shows an additional calendar without changing where you save new events.
4. **Check who an event is for.** A name in a Google title takes precedence over the calendar default. “Dentist appointment Claire” on a parent’s calendar appears for Claire alone. Add nicknames in **Family → Family members**. Tap an event and choose **Show for** to [correct the display label](GOOGLE.md#who-an-appointment-is-for) without changing Google.
5. **Choose photos.** Open **Settings → Display → Photo album → Google Photos**. Choose pictures in the browser. Repeat to add or replace the selection. The app keeps protected copies for offline playback.
6. **Choose a starting view.** In **Home → Settings → Display → Opening view**, select Home, Month, Week or Agenda. Full screen and hiding the calendar menu are optional. **Awake hours** can keep the display on.
7. **Find help.** Open **Settings → Quick guide** or press **F1** on a dashboard view.

To [match phone colors](GOOGLE.md#sync-calendar-colors), open **Google calendars → Family calendars → Sync calendar colors**. Each person can opt in on the PC or choose **Use phone** and scan a one-time code on home Wi-Fi. Phone sign-in needs a Google Web client. Changing a family member’s color updates their calendar in participating accounts.

To [move an event](GOOGLE.md#move-to-another-calendar), open **Edit event** or **Edit series**, change **Google calendar** and confirm the destination. **Edit series** includes past and future dates. **Edit occurrence** changes one date. **Show for** changes the people shown on this display for a single date or an entire series.

In **Family → Family members**, choose from 32 calendar colors. The colored circles show the first two letters of each name. Tap a color in use to see the full names. In **Family → Chore**, set **Repeat → Whole week** to assign seven days to one person. Check the date range before saving. Each morning starts with a fresh checkmark to fill in, and the chore stops after the seventh day.

On a [paired phone](COMPANION.md#assign-a-chore-from-a-paired-phone), use **My day → Chores for** while connected to the display. Pick anyone to see today’s chores and tap **Add chore** to assign them another. You can check off your own chores.

## Weather

In your household, tap **Set up weather** on Home or **Settings → Household → Weather location**. Search for a U.S. city or ZIP code and select a result. Tap the temperature for the next 24 hours, a seven-day forecast, UV, air quality, sunrise and sunset. Tap any day for its hourly forecast. Temperatures use Fahrenheit. Times follow the selected city. The percentages show the chance of precipitation, including snow. Calendar icons follow the forecast dates.

Open **Radar** to play or scrub through recent NOAA observations. Drag to pan, use the zoom controls or tap **Recenter**. Radar requires a connection. The forecast and air quality refresh every 15 minutes. If the forecast fails, check the saved timestamp before relying on it.

The app checks National Weather Service bulletins for the selected city point every minute while the household is open. Tap a banner for the full text. Alerts may be delayed, incomplete or different at your address. Keep official emergency notifications enabled. **Weather location → Turn off weather** removes the location and saved forecast from this display. Demo uses sample weather only.

Forecasts use [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) with rounded values and custom icons. Air quality uses Copernicus CAMS via Open-Meteo. Locations come from GeoNames. This dashboard uses the free, noncommercial endpoints. See the [privacy notice](PRIVACY.md).

## Dashboard controls

To revisit something you saved in Demo, use **Home → Settings → Backup & demo → Switch to demo**. Use **Demo → Use my household** to go back. On an upgraded PC, **Settings → Backup & demo → Earlier on this PC** preserves earlier local household events for reference. The app never uploads them automatically.

For a landscape display that stays on the week, choose **Week** under **Settings → Display → Opening view**, enable **Open in full screen** and **Hide the menu on opening**, then save. Under **Slideshow timing**, set **Start photos after inactivity** to **Off**. The full-screen launch preference applies to both Demo and your household on this PC. The starting view, expanded menu and slideshow timing are specific to the selected profile. Opening the app at Windows sign-in is a separate Windows setting.

| Control | What it does |
| --- | --- |
| F11 or the full-screen icon on Home | Toggles full screen |
| Expand or Show menu | Hides or restores the main calendar menu |
| Esc | Backs out of a dialog or photo frame, restores the menu, or leaves full screen |
| Tap the calendar heading | Jumps to a date |
| Swipe on the calendar, Page Up or Page Down | Changes the month or week |
| Magnifying glass, Ctrl+F or F3 in Calendar | Searches names, places and notes across all people |
| Tap a name below the calendar | Filters to that person and shared events. Everyone shows only shared events |
| Lists → Item → Add several | Type or paste one item per line. Matching entries keep their quantities and sections. Checked entries are unchecked |
| Meals → Add under Breakfast, Lunch or Dinner | Plans a separate meal for the selected day. Tap a saved meal to see its details or choose Change meal |
| Tap the Meals heading | Switches the weekly list between breakfast, lunch and dinner |
| Lists → Groceries → Phone icon | Take a QR copy of unchecked items, even without pairing |
| Settings → Phones → Phone companion | Pair a browser and grant setup, photo or event access |
| Settings → Phones → Grocery activity | Review recent changes without adding a feed to Home |
| Settings → Phones → Family lists | Install the phone app, link a shopping sheet or share a personal week |
| Settings → Connections → Calendar links | Show an iCloud, Outlook or Google calendar without signing in |
| Settings → Household → Updates | Check for a new version or turn automatic updates off |
| Settings → Connections → Google Drive | Sync groceries and keep an owner archive |
| Settings → Display → Voice commands | After installing the Voice pack, turn on tap-to-speak, spoken replies or a temporary wake phrase |
| Settings → Connections → Cookbook reader | [Set up ChatGPT or Claude](OFFLINE.md#read-a-page-with-chatgpt-or-claude) for one page at a time, here or on a phone that can add recipe photos. Online reading starts off |
| Cookbooks | Read a photo locally or confirm an online reading. Check amounts and directions before using the draft. Search, rate and add notes |
| Weekly groceries | Pick a week, the next 3, 5 or 7 days or custom dates and meals. Check scaled amounts and staples before adding |
| Swipe in manual Photos | Steps through the album |
| Tap the idle slideshow | Returns to the same view and consumes the tap |

Choose **+ Event** or open an event and tap **Edit event**. **Save to Google** sends the change to the chosen Google calendar. Deleting a repeat date removes that occurrence only. Google confirms the save before the dashboard shows it. The app creates no PC-only events and queues no offline calendar edits. Other household editors save to this PC. **Cancel** leaves the saved version alone. After an edit, the **X** and **Esc** let you keep editing or discard the draft. If you close the whole window and Windows asks whether to discard an unsaved edit, choose **No** to keep working.

The idle slideshow starts after two minutes by default. Use **Settings → Display → Slideshow timing** to change or disable it. Open editors pause the timer. The app can request that Windows keep the display awake while the app is in front, full screen and plugged in during your chosen hours. It cannot wake a sleeping PC. The app changes Windows startup, sleep, power button and lid settings only if you turn on [Dedicated display](SETUP.md#make-this-pc-a-dedicated-display). Windows sign-in and the screen lock stay under your control.

## Saved data and moving to another PC

Use **Home → Settings → Backup & demo → Backup & recovery → Save backup**. Keep the resulting `.familycalendar` file somewhere private outside the PC. Allow phones to finish syncing first. A backup includes the household or Demo, recorded grocery changes, earlier local events, lists, chores, meals, recipes, cookbook pages and photos added from files. Device pairings, the settings PIN, pending phone changes, Drive credentials, calendar connections, event copies and selected Google photos are excluded. Restoring your household removes pairing access and detaches the previous Drive folder. See the [privacy notice](PRIVACY.md). It is a ZIP archive without password protection. Demo backups and household backups have separate restore paths.

Check the folder shown in the Windows Save dialog. On this Fujitsu, Documents is inside OneDrive. A backup saved there may sync with OneDrive. To keep a backup offline, select a private removable drive or another folder outside any synced location.

Copy the executable and the household backup to the other Windows PC. Open the executable, choose **Demo → Use my household → Restore a household backup**, and review the summary. On an existing household, **Backup & recovery → Restore file** replaces the whole household after confirmation. A recovery copy of the previous household remains on that device. Connect Google again and reselect photos on a new PC. On the same PC, review person labels after restoring a different household.

All installations under the same Windows profile use `%LOCALAPPDATA%\Family Calendar`. The program and the household live in separate folders.

| Folder or file | Purpose |
| --- | --- |
| `Data\family.json`, `Data\demo.json` | Household data and Demo, including any earlier local events |
| `Data\Pictures` | Local JPEG copies of album and cookbook images |
| `Data\cookbook-reader.txt` | Optional online reader choice for this display. Credentials stay with the provider’s client |
| `Data\Recovery` | Previous save plus the state before the first edit on up to seven days per calendar |
| `Google\connections.bin`, `Google\Pictures` | Credentials, snapshots of selected Google calendars, picture captions and Google Photos copies protected for this Windows user |
| `Home\address.bin` | Optional home address, DNS credentials and certificate keys protected for the current Windows user. Excluded from household backups. |
| `Data\open-windowed` | Present if you turn off full-screen launch on this PC |
| `Runtime` | The dashboard, artwork, libraries, guide and notices unpacked from the executable |
| `WebView` | The embedded display's local browser profile |

Use **Settings → Display → Photo album** to select JPEG, PNG or WebP pictures up to 32 MB each. A mixed selection keeps the readable pictures and lets you review any skipped files. Tall photos fit the landscape frame by default. Turn on **Crop my photos to fill the screen** to use the whole display instead.

Recovery copies share local images. Removing a photo from the album does not delete the source file, and earlier copies may still rely on the saved JPEG. The app stores up to 100 album photos and 150 cookbook pages. Images are resized to a maximum side of 2,300 pixels. Keep your originals. Removing or replacing the program leaves the saved household on this PC.

If a saved household or Demo file cannot be read, Family Calendar offers recovery copies and portable backups for review. You can also open the other calendar or review a fresh Demo. Restoring or replacing a calendar needs confirmation. A backup must identify the calendar it contains. An incomplete album, a damaged picture or duplicate files in an archive will stop a restore.

Use the app’s restore controls to move data. If the saved calendar is moved or replaced outside the app while it is open, the next save or backup will stop. Copy any unsaved text, close Family Calendar and open it again to read the replacement file.

An interrupted display process can reload the latest saved calendar. An unsaved edit can be lost. If the app repeatedly fails to reopen the display, close it and reopen the executable.

## Updating or removing the app

**With the installer.** Run the newer `FamilyCalendarSetup.exe` to update. To remove the app, use **Windows Settings → Apps → Installed apps**. Your household stays on the PC.

**With the ZIP or `pnpm install:windows`.** Install the new build under the same Windows account. The desktop and Start menu shortcuts point to the installed program under `%LOCALAPPDATA%\Programs\Family Calendar`. If the app is already open during an update, the installer can place the new build in `Versions` and point the shortcuts there. Finish any draft and close the old window normally. Open **Family Calendar** from the updated shortcut to use the new build. If you use the ZIP by itself, extract the new version into a separate folder before opening it. Both entry points use the same saved household.

When retiring a display, sync outstanding phone changes, stop both websites and use **Settings → Phones → Phone companion → Home address → Remove address** before deleting the Windows profile.

For a manual uninstall, close Family Calendar and remove its two shortcuts and its program folder under `%LOCALAPPDATA%\Programs`. This leaves your household, Google connections, photos, recovery copies and display files under `%LOCALAPPDATA%\Family Calendar`. Keep that folder if you intend to reinstall.

## Try on the Fujitsu

The [verification record](TESTING.md) covers the checks run in Windows with a separate test profile and simulated touches. The [review record](REVIEW.md) describes the changes from Windows 0.1.0. The following checks still need the physical display.

- Tap an event with a fingertip, type with the Windows touch keyboard and check that the active field and save action remain accessible. Try an end time and a date in another month.
- Swipe between weeks, then vertically scroll a busy day. Check touch accuracy at both edges, in the normal window and full screen.
- Leave an edit open for more than two minutes. Cancel, wait for the slideshow, and tap once over a chore. The first tap should wake the dashboard without changing the chore.
- Try folding the screen into tablet mode while keeping it landscape. Check the screen position, keyboard, sleep and resume, unplugging, reconnecting power, and reopening after a reboot.
- With a test household, save a backup to your chosen location and reopen it in the native file picker. Cancel at the preview to keep your current data.

Confirm live Calendar changes in both directions and complete a Google Photos selection on this PC using the [setup guide](GOOGLE.md). Try the [phone companion](COMPANION.md) with a real camera and a printed page. Compare amounts, especially fractions, with the book before using them for shopping. Follow the [device checklist](TESTING.md#checks-still-needed-on-a-households-own-devices) before relying on live updates away from home. To try [offline voice in Demo](OFFLINE.md#try-voice-in-demo), install the optional Voice pack.

## For development

Run commands from this directory on x64 Windows using Node 24, pnpm 11 and Windows PowerShell. The Windows build uses the installed .NET Framework compiler. The first build downloads pinned WebView2 and Go SDKs and verifies their SHA-256 hashes before extraction. It also downloads the pinned Go ACME dependency using the checksums in `windows/home/go.sum`. Later builds can use the local cache. The shipped app includes the compiled sharing helper. End users need no Go installation.

```powershell
pnpm install --frozen-lockfile
pnpm test
pnpm build:windows
pnpm build:installer
pnpm install:windows
```

- `pnpm test` checks TypeScript, compiles a separate Windows test executable, runs the domain tests, then launches the Windows interaction tests. One test waits for the real idle timer. The Playwright tests use the installed WebView2 runtime.
- `pnpm screenshots` builds the test app and [refreshes the GitHub screenshots](screenshots/README.md) with a temporary sample household. It works without a Google account.
- `pnpm pictures` remakes the small WebP pictures the app ships from the JPEG samples in `assets` and the guide’s screenshots. Run it after changing either. `pnpm screenshots` includes it.
- After a test build, `pnpm test:quick` skips the real-time idle test. `pnpm test:soak` exercises the demo over repeated seven-minute cycles. `pnpm test:wall` runs twelve five-minute cycles with a test household in a full-screen weekly calendar and restarts between groups of cycles.
- After a test build, `node tests/paired-wall.ts 72` leaves two paired test browsers running with the slideshow. One repeatedly opens offline and the other saves new groceries until they reconnect.
- `pnpm test:capacity` copies a large test household to a new profile and verifies the complete calendar, 100 album photos and 150 cookbook pages. It uses sample fixtures in temporary folders.
- `pnpm test:dates` checks the entire date range against independent calendar arithmetic and checks every minute against display hours with quarter-hour endpoints. It requires no app window.
- `pnpm test:rollover` simulates 400 local days in an isolated copy of the dashboard and checks the active date, meals, daily chores, special repeat dates and idle slideshow. It leaves the Windows clock alone.
- `pnpm build:windows` verifies each embedded resource and every file in the release ZIP before replacing the old ZIP. Only the test build accepts a temporary profile, a simulated home network with a loopback test authority, simulated AC power, a local substitute for Google HTTP requests and scripted file dialogs. Production uses native Windows file dialogs.
- `pnpm build:installer` wraps the current release build in `release/FamilyCalendarSetup.exe`. It downloads a pinned copy of [Inno Setup](https://jrsoftware.org/isinfo.php) the first time. The installer adds WebView2 if the PC lacks it.
- [Release Family Calendar](RELEASING.md) covers the update key, Windows signing, the shared Family lists address and publishing an update.
- After `pnpm build:test` and the trial installer below, `node tests/self-update.ts` updates a trial installation from a signed test release. `tests\signing.ps1` signs trial builds with a temporary certificate, then removes it.
- To include Google sign-in in a release, save the project’s Desktop client as `app/google-client.json` before `pnpm build:windows`. Git ignores this file. Without it, the build warns you and each household needs its own project.
- After `pnpm build:test` and `pnpm build:windows`, run `scripts\build-installer.ps1 -Trial` and then `tests\installer.ps1` with Windows PowerShell. This installs, updates and removes a trial under another name, using simulated Windows settings.
- `pnpm install:windows` installs under `%LOCALAPPDATA%\Programs\Family Calendar` and creates per-user desktop and Start menu shortcuts. An open display can keep running until the family closes it. Test the installer with `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\install-windows.ps1 -TestInstall`.
- After building both test and release executables, use `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\shortcuts.ps1` to open trial desktop and Start menu links. This compares the extracted files to the release and tries an update with the original window still open. It uses separate temporary profiles.
- After opening the installed app once, `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\verify-windows.ps1 -CheckRuntime` compares the installed program, both shortcuts and all extracted resources with the current release. Use `-TestInstall` in place of `-CheckRuntime` to check only the trial installation and its shortcuts. Neither check opens a saved calendar.
- The ZIP includes **Start here.html**, a self-contained guide generated from the companion, Family lists, offline tools, Google and privacy documents and seven sample screenshots. The build writes the standalone program to `release/Family Calendar/Family Calendar.exe` and the portable package to `release/Family-Calendar-Windows-x64.zip`. The same build packages the optional static app as `release/Family-Calendar-Lists.zip` with blank public settings. Generated builds and personal `.familycalendar` backups are excluded from Git.
- `src/domain` contains calendar arithmetic, household rules and validation. `src/views` contains the dashboard and editors. `windows` contains the host, bundled runtime files and local storage code. The [project brief](../START-HERE.md), [glossary](../GLOSSARY.md) and [decisions](../docs/adr/) explain the scope. The [Google guide](GOOGLE.md) covers credentials and sync behavior.

The approved [HTML reference](../family-wall.html) remains a separate visual prototype. The installed app is the place for saved edits.

# Family Calendar for Windows

Open **Family Calendar** from the desktop or the Start menu. If you have the Windows ZIP, extract it and double-click **Family Calendar.exe**. For a fresh checkout, follow the [Windows build instructions](#for-development).

Family Calendar opens in its own window and works offline on the landscape Fujitsu. There is no server to start. The x64 build uses .NET Framework 4.8 and the Microsoft Edge WebView2 Runtime, both installed on this PC.

## First run

1. **Try Demo.** Sample events, weather, recipes and photos are labeled. Demo edits are saved separately.
2. **Start your household.** On Home, tap **Demo → Use my household**. Enter a household name and at least one person, or choose **Restore a household backup**. You can add people later in Family.
3. **Choose a starting view.** In **Home → Settings → Wall display**, select Home, Month, Week or Agenda. Full screen, hiding the calendar menu, and keeping the display awake are optional.
4. **Find help.** Open **Settings → Quick guide** or press **F1** on a dashboard view.

To revisit something you saved in Demo, use **Home → Settings → Switch to demo**. Use **Demo → Use my household** to go back. If you accidentally added a real appointment to Demo, enter it in your household calendar too. Switching calendars does not move entries between them.

For a landscape display that stays on the week, choose **Week** under **Settings → Wall display**, enable **Open in full screen** and **Hide the menu on opening**, then save. Under **Display & time**, set **Start photos after inactivity** to **Off**. These preferences apply to the selected calendar. Opening the app at Windows sign-in is a separate Windows setting.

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
| Tap the Meals heading | Switches breakfast, lunch and dinner |
| Weekly groceries | Reviews ingredients across all three mealtimes for the selected week |
| Swipe in manual Photos | Steps through the album |
| Tap the idle slideshow | Returns to the same view and consumes the tap |

An editor’s **Save** or **Add** button commits the change to this PC. **Cancel** leaves the saved version alone. After an edit, the **X** and **Esc** let you keep editing or discard the draft. If you close the whole window and Windows asks whether to discard an unsaved edit, choose **No** to keep working.

The idle slideshow starts after two minutes by default. Use **Settings → Display & time** to change or disable it. Open editors pause the timer. The app can request that Windows keep the display awake while the app is in front, full screen and plugged in during your chosen hours. It cannot wake a sleeping PC. Windows startup, sign-in, screen lock and power plan settings stay under your control.

## Saved data and moving to another PC

Use **Home → Settings → Backup & recovery → Save backup**. Keep the resulting `.familycalendar` file somewhere private outside the PC. A backup includes the selected calendar, lists, chores, meals, recipes, cookbook pages and album. It is a ZIP archive without password protection. Demo backups and household backups have separate restore paths.

Check the folder shown in the Windows Save dialog. On this Fujitsu, Documents is inside OneDrive. A backup saved there may sync with OneDrive. To keep a backup offline, select a private removable drive or another folder outside any synced location.

Copy the executable and the household backup to the other Windows PC. Open the executable, choose **Demo → Use my household → Restore a household backup**, and review the summary. On an existing household, **Backup & recovery → Restore file** replaces the whole household after confirmation. A recovery copy of the previous calendar remains on that device.

All installations under the same Windows profile use `%LOCALAPPDATA%\Family Calendar`. The program and the household live in separate folders.

| Folder or file | Purpose |
| --- | --- |
| `Data\family.json`, `Data\demo.json` | Separate saved calendars |
| `Data\Pictures` | Local JPEG copies of album and cookbook images |
| `Data\Recovery` | Previous save plus the state before the first edit on up to seven days per calendar |
| `Runtime` | The dashboard, artwork, libraries, guide and notices unpacked from the executable |
| `WebView` | The embedded display's local browser profile |

Use **Settings → Photo album** to select JPEG, PNG or WebP pictures up to 32 MB each. A mixed selection keeps the readable pictures and lets you review any skipped files. Tall photos fit the landscape frame by default. Turn on **Crop my photos to fill the screen** to use the whole display instead.

Recovery copies share local images. Removing a photo from the album does not delete the source file, and earlier copies may still rely on the saved JPEG. The app stores up to 100 album photos and 150 cookbook pages. Images are resized to a maximum side of 2,300 pixels. Keep your originals. Removing or replacing the program leaves the saved household on this PC.

If a calendar cannot be read, Family Calendar offers recovery copies and portable backups for review. You can also open the other calendar or review a fresh Demo. Restoring or replacing a calendar needs confirmation. A backup must identify the calendar it contains. An incomplete album, a damaged picture or duplicate files in an archive will stop a restore.

Use the app’s restore controls to move data. If the saved calendar is moved or replaced outside the app while it is open, the next save or backup will stop. Copy any unsaved text, close Family Calendar and open it again to read the replacement file.

An interrupted display process can reload the latest saved calendar. An unsaved edit can be lost. If the app repeatedly fails to reopen the display, close it and reopen the executable.

## Updating or removing the app

Save a household backup before an update. Close Family Calendar, then install the new build under the same Windows account. The desktop and Start menu shortcuts point to the installed executable in `%LOCALAPPDATA%\Programs\Family Calendar`. If you use the ZIP by itself, extract the new version into a separate folder and open the new executable. Both entry points use the same saved calendar.

For a manual uninstall, close Family Calendar and remove its two shortcuts and its program folder under `%LOCALAPPDATA%\Programs`. This leaves your calendar, photos, recovery copies and display files under `%LOCALAPPDATA%\Family Calendar`. Keep that folder if you intend to reinstall.

## Try on the Fujitsu

The [verification record](TESTING.md) covers the checks run in Windows with a separate test profile and simulated touches. The following checks still need the physical display.

- Tap an event with a fingertip, type with the Windows touch keyboard and check that the active field and save action remain accessible. Try an end time and a date in another month.
- Swipe between weeks, then vertically scroll a busy day. Check touch accuracy at both edges, in the normal window and full screen.
- Leave an edit open for more than two minutes. Cancel, wait for the slideshow, and tap once over a chore. The first tap should wake the dashboard without changing the chore.
- Try folding the screen into tablet mode while keeping it landscape. Check the screen position, keyboard, sleep and resume, unplugging, reconnecting power, and reopening after a reboot.
- With a test household, save a backup to your chosen location and reopen it in the native file picker. Cancel at the preview to keep your current data.

Google Calendar, cloud photo accounts, phone entry, OCR and voice commands are later integrations. All personal entries in this build are local. A cookbook page is an image. Enter shopping ingredients as text.

## For development

Run commands from this directory on x64 Windows using Node 24, pnpm 11 and Windows PowerShell. The Windows build uses the installed .NET Framework compiler. The first build downloads the pinned WebView2 SDK from NuGet and verifies its SHA-256 before extraction. Later builds can use the local cache.

```powershell
pnpm install --frozen-lockfile
pnpm test
pnpm build:windows
pnpm install:windows
```

- `pnpm test` checks TypeScript, compiles a separate Windows test executable, runs the domain tests, then launches the Windows interaction tests. One test waits for the real idle timer. The Playwright tests use the installed WebView2 runtime.
- After a test build, `pnpm test:quick` skips the real-time idle test. `pnpm test:soak` exercises the demo over repeated seven-minute cycles. `pnpm test:wall` runs twelve five-minute cycles with a test household in a full-screen weekly calendar and restarts between groups of cycles.
- `pnpm test:capacity` copies a large test household to a new profile and verifies the complete calendar, 100 album photos and 150 cookbook pages. It uses sample fixtures in temporary folders.
- `pnpm test:dates` checks the entire date range against independent calendar arithmetic and checks every minute against display hours with quarter-hour endpoints. It requires no app window.
- `pnpm test:rollover` simulates 400 local days in an isolated copy of the dashboard and checks the active date, meals, daily chores, special repeat dates and idle slideshow. It leaves the Windows clock alone.
- `pnpm build:windows` verifies each embedded resource and every file in the release ZIP before replacing the old ZIP. Only the test build accepts a temporary profile, simulated AC power and scripted file dialogs. Production uses native Windows file dialogs.
- `pnpm install:windows` installs under `%LOCALAPPDATA%\Programs\Family Calendar` and creates per-user desktop and Start menu shortcuts. Close the running app before updating. Test the installer with `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\install-windows.ps1 -TestInstall`.
- After opening the installed app once, `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\verify-windows.ps1 -CheckRuntime` compares the installed program, both shortcuts and all extracted resources with the current release. Use `-TestInstall` in place of `-CheckRuntime` to check only the trial installation and its shortcuts. Neither check opens a saved calendar.
- The build writes the standalone program to `release/Family Calendar/Family Calendar.exe` and the portable package to `release/Family-Calendar-Windows-x64.zip`. Generated builds and personal `.familycalendar` backups are excluded from Git.
- `src/domain` contains calendar arithmetic, household rules and validation. `src/views` contains the dashboard and editors. `windows` contains the host, bundled runtime files and local storage code. The [project brief](../START-HERE.md) describes the milestone and later integrations.

The approved [HTML reference](../family-wall.html) remains a separate visual prototype. The installed app is the place for saved edits.

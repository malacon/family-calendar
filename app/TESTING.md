# Windows verification

## Series, family assignments and weather

The Windows editor checks use fictional calendars. A loopback server records which occurrence or series the editor requests and which fields it sends. A normal launch of the installed app separately checks that previously selected calendars can refresh. No test edits a live event.

| Area | What to verify |
| --- | --- |
| [Recurring events](tests/windows/series.spec.ts) | Open a changed occurrence and edit its original series. Keep excluded dates, handle stale versions and warn after a confirmed update if the refresh fails. Check the last Wednesday of the month, an inclusive end date and a fixed number of occurrences. |
| [Dates and times](tests/unit/series.test.ts) | Preserve the series time zone across daylight saving changes. Reject missing local times and retain unfamiliar repeat patterns when only the ending changes. |
| [People](tests/windows/assignments.spec.ts) | Assign a calendar or event to two people. Override one date, restart and restore its series label. Verify that changing only the people on a guest event sends no Google update. |
| [Colors](tests/windows/colors.spec.ts) and [chores](tests/windows/household.spec.ts) | Distinguish eight people and identify used colors. Check one person's chore on each of seven days, including the weekend. Confirm it leaves the daily list when the week ends. |
| [Weather](tests/windows/weather.spec.ts) | Supply a simulated warning. Check the top edge of Photos, the controls below the alert and their positions after it expires. |

## Windows 0.2.0

Tested December 22, 2026 on the landscape Fujitsu LIFEBOOK T937 described below. This release uses Google Calendar for new appointments. Earlier household entries and Demo events remain view-only. The [setup guide](GOOGLE.md) explains how to connect real accounts. See the [review record](REVIEW.md) for the findings against Windows 0.1.0 and their resolutions.

The calendar build passed TypeScript checking, **22 unit tests** and **98 Windows interaction tests**. The longer runs, backup capacity test and shortcut checks below are separate. To repeat them, see [For development](README.md#for-development).

### What the tests exercise

The Windows tests launch the compiled test host with WebView2 and temporary profiles. A loopback server substitutes for Google in that build. It supplies fictional accounts and records requests, including destination calendar, permission scopes, version checks and changes to event fields. The shipping executable uses real Google endpoints and the Windows default browser. No personal credentials, event writes or photo downloads from a live Google account were used in verification.

| Area | Checks |
| --- | --- |
| Launch and navigation | Start full screen, opt out and reopen, recover the prior week and expanded menu, press Esc, and launch a second copy during editing. Exercise the landscape layouts, keyboard and simulated touch controls. |
| Connect calendars | Reject an incompatible client, handle an unrelated callback, denial and cancellation, page through accounts and calendars, show two people’s calendars and avoid adding the same shared calendar twice. |
| View and edit | Keep Demo and earlier entries view-only. Honor each Google grant, calendar role and editing switch. Check creation, changes and confirmed deletion on Google, including just one repeat date, overnight events, all-day dates, guest handling and conflicting edits from another device. |
| Identify people | Show “Dentist appointment Claire” for Claire alone on a parent’s calendar. Try an alias, two named people, an ambiguous name, a misspelling and a partial word. Correct the label on a view-only calendar, restart, refresh and return to automatic matching without updating the Google event. |
| Failures and privacy | Test expired access, rate limits, partial pages, missing event details, revocation while viewing or saving, interrupted writes and insufficient access to the local copy. Check that revocation closes affected dialogs and that household exports exclude Google data. |
| Google Photos | Follow Picker consent, polling, pagination and session cleanup. Exercise repeat selections, skipped videos, captions, failed replacements, restart after interrupted import and protected local copies for offline display. |
| Calendar boundaries | Simulate the repeated autumn hour and a future leap day. Advance the test display and native Google date window without changing the Windows clock. Confirm that remote events outside the window disappear on refresh. |

### Additional checks

- Ran 14 additional accessibility and layout checks at 1093 × 614 and 800 × 450. The connection screen, setup guide, appointment details, label correction, Google editor, member names and photo selection stayed within the viewport. No automated violations were reported. Buttons and the measured form controls were at least 44 CSS pixels in each dimension.
- Checked every date from 1800 through 2399 against independent date arithmetic. All 219,145 dates, 14,400 month grids and 13,132,800 combinations of minutes and quarter-hour display windows passed.
- Advanced the display 400 simulated days through March 31, 2028, including three clock changes, a leap day and 33 saved chore changes. Exercised Home, Month, Week, Agenda and idle photos.
- Ran two seven-minute slideshow cycles in real time. Both cycles reached a photo, woke to the dashboard and reported a 4 MB JavaScript heap sample. The regular Windows suite also checks that the first tap only wakes the frame and that a draft prevents idle photos.
- Transferred a 54,621,006-byte test household backup with 4,500 earlier local appointments, 12 members, 100 file photos and 150 cookbook pages. Checked the restored document, all 250 image hashes and the last entry of each collection.
- Verified 20 embedded resources, six files in the portable package, a trial installation and both shortcuts. The [shortcut test](tests/shortcuts.ps1) opens the trial desktop and Start menu links and compares each extracted resource to the release. A separate upgrade test kept a running test app and its unsaved draft open while the installer pointed the shortcuts to the new executable. Closing the test window and reinstalling also exercised the normal installation path.

### Checks for the account owners and display

1. Follow [Google setup](GOOGLE.md) with the household’s Desktop app client and consent in the system browser. Select a writable test calendar and a view-only calendar from another account.
2. Create a harmless event without guests and confirm it on a phone. Change its title on the phone and use **Refresh now** on the display. Verify the label, then remove the event from the display and confirm the deletion on the phone.
3. Pick a small set of authorized photos and check the slideshow after restarting offline. Reconnect Wi-Fi and verify calendar refresh. New Google pictures require another selection.
4. Check physical touch, the docked Windows keyboard, wake behavior and readability at the final placement. See the [Windows guide](README.md) for the display controls.

## Earlier verification for Windows 0.1.0

Family Calendar 0.1.0 was built and exercised on December 22, 2026, on the Fujitsu LIFEBOOK T937. These results apply to this build and machine. The [user guide](README.md) covers ordinary use and the checks that need a person at the screen.

The final run passed TypeScript checking, **18 unit tests** and **56 Windows interaction tests**. The Windows suite took just under ten minutes. Capacity, long-running display and installation checks were separate runs.

### Test environment

- Windows 11 Pro 23H2, build 22631.6199, x64. The built-in landscape panel was 1366 × 768 at 100% scaling. Windows reported ten touch inputs.
- Intel Core i5-7200U and 8 GB of RAM. The machine already had the .NET Framework 4.8 runtime family and WebView2 Runtime 159.0.4402.78.
- Node 24 and pnpm 11.25.0 were used to build the interface and run tests. Neither is needed to open the packaged program.
- Interaction tests ran the actual Windows host with separate temporary storage. Only this test configuration accepts scripted backup paths, offscreen placement and simulated power status. No personal calendar, photo account or credentials were used.

### What the checks cover

| Area | Verification |
| --- | --- |
| Landscape layout | Checked 13 sizes from 800 × 450 to 1920 × 1080, including the Fujitsu's normal and full-screen sizes. Home retained the two-column layout. Measured controls were at least 44 CSS pixels in each direction. |
| Calendar | Advanced through year boundaries, four to six week rows, skipped dates, all-day trips, leap days and changes to just one occurrence of a series. Tested member filters, event search and reassignment. |
| Touch and keyboard | Used simulated taps and swipes, keyboard navigation, date and time pickers, resized windows and an emulated docked touch keyboard. Ran automated accessibility checks across the six views and main dialogs. |
| Accessibility | No automated violations were reported in 33 additional view and dialog checks at 1093 × 558, 911 × 455 and 800 × 450 with reduced motion enabled. The Windows accessibility action for Return to dashboard dismissed the idle slideshow without changing data. |
| Everyday use | Checked shared chore completion, daily resets, grocery review, entry of several list items, meals, swaps, cookbook pages, photo captions and portrait photos in a landscape frame. |
| Text and copying | Names with accents, Japanese and Arabic text, emoji, multiline notes, literal angle brackets and seven pasted grocery items survived backup, restore to a fresh profile and a restart. The saved document matched byte for byte. |
| Offline use | Reloaded with the embedded display's network disabled and cache bypassed. Opened all six views and saved a change. The dashboard requested only bundled resources and local pictures. |
| Recovery | Tested a blocked save, external file replacement, a damaged calendar, missing media, incomplete archives, recovery copies, separate Demo and household backups, and migration to a clean app profile. |
| Windows file dialogs | Exercised the native Save and Open dialogs with a separate Demo profile. Canceling a file picker or restore preview preserved the original calendar. Restoring the backup returned 24 events to 23 and left all 24 in the previous save. |
| Windows close command | Closing the window during an unsaved event brought up the discard prompt. No kept the draft, which could then be saved once. Yes discarded a different draft and left the saved file unchanged. A direct termination can bypass the prompt. |
| Restart | Verified saved changes after normal and forced exits. Stopping the test display process reloaded the saved calendar and warned about the interrupted draft. An unsaved draft may be lost. |
| Power | Simulated foreground, background, AC, battery, entering and leaving full screen, and crossing midnight in an overnight window. The host skips real power requests during automated testing. |

### Longer checks

- With a closed mealtime selector still focused, the idle slideshow appeared after 120.24 seconds. With a focused shopping checkbox, it appeared after 120.42 seconds. Each first tap dismissed the slideshow without changing the selection or saved calendar. A separate live check kept an unfinished event intact for 125 seconds.
- On earlier builds, 15 seven-minute Demo cycles passed over 105 minutes. Separate full-screen Week tests with local albums passed 12 cycles in 60 minutes and eight in 40 minutes. Each checked photo rotation, the live clock, wake taps, weekly navigation, chore updates and restarts. These runs overlapped.
- The final dashboard also passed five full-screen Week cycles in 25 minutes. Windows reported the slideshow after 120–121 seconds in the first four cycles and 132 seconds on the last one. This was an offscreen test with normal background timer behavior. Inactivity is a threshold, and a busy or backgrounded display can respond later.
- With photos set to Off, the expanded weekly calendar remained visible through 124 seconds of inactivity after a restart. Changing the preference to one minute brought up the slideshow after 60 seconds. Its 15-second interval advanced the picture in 15.2 seconds. Switching back to Off kept the timer disabled without another restart.
- The calendar and household tests passed under eight process-local time zones, including Los Angeles, Kathmandu and Lord Howe Island. The Windows time zone stayed unchanged.
- An independent arithmetic check covered all 219,145 dates from 1800 through 2399, 14,400 month grids, 145 leap days and monthly events on the 31st. It checked all 1,440 times of day and 13,132,800 combinations of minutes and quarter-hour display windows. The same checks passed again under the Kiritimati, Pago Pago, Lord Howe and Kathmandu time zones.
- The 400-day check ran from February 26, 2027 through March 31, 2028 on a simulated clock. It covered three daylight saving transitions, leap day, 33 chore saves and the date rollover in Home, Month, Week and Agenda.
- The capacity check transferred 4,500 events, 12 family members, 100 album photos and 150 cookbook pages into a fresh profile. It checked the entire restored document, verified every attachment against its original content and opened the final photo and cookbook page. The pictures were numbered test fixtures made from the included samples. File sizes and transfer times will vary with real images.

### Packaging

The regular suite uses scripted file locations. For the additional file dialog check, a temporary test host kept its isolated profile and used the release dialog code. The first Save used the default Documents location inside OneDrive. The sample-only file was checked and removed. The round trip used a preset name and folder inside the temporary profile. Selecting a destination on the physical touchscreen remains a manual check.

A second build used a clean source directory, an offline dependency install from the lockfile and the cached, verified WebView2 package. All 20 embedded files matched between test and release builds. The release ZIP contained only the executable, the guide and four notices. The trial installer preserved an unrelated folder and shortcut. A locked executable stopped an update without changing the existing executable. The update succeeded after the lock was released.

The per-user Windows installation matched all six release files. Both shortcuts opened the installed application. A second launch returned to the same running window. Windows reported all six navigation buttons as enabled and 51 pixels tall in the maximized window. The app closed normally and reopened with the same Demo file. No personal calendar or automatic startup shortcut was created. All 20 extracted runtime files matched the executable.

Two read-only copies of the test executable opened from different folders containing spaces, punctuation and non-English characters. Both used the same temporary calendar, opened sample images and left their program folders unchanged. This check ran on the local drive.

| Artifact on this PC | SHA-256 |
| --- | --- |
| `Family Calendar.exe` | `40C9CB4AC4A7BEC9B07B9C9BFC02B76519C7E68F1FFD0B3C5757BE82821EE642` |
| `Family-Calendar-Windows-x64.zip` | `6908A45FB8ACDBA3570C9EF61F419330AECC2C83FC90171C59E0BFCBE1EE33B8` |

These hashes identify the tested artifacts. Rebuilding the Windows executable or ZIP may change the hashes.

For repeatable commands, see [For development](README.md#for-development). The timers in the long-running wall tests use real elapsed time. The accelerated rollover run is a separate test.

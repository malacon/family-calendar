# Windows verification

## View family chores on a paired phone · December 31, 2026

TypeScript, 85 unit tests and 12 Windows and browser cases passed. After `pnpm run build:test`, repeat with `pnpm exec playwright test companion.spec windows/guide.spec layout.spec -g "chore|a pairing window expires|approval is one-time|F1 opens|portable setup guide|Windows shows the linked Home Screen|paired setup, shopping"`.

The [two-phone test](tests/windows/companion.spec.ts) first stopped at the missing **Chores for** selector. With the selector in place, the sender chose a family member, opened **Add chore** with that member selected and saw the new chore change from **To do** to **Done** when the recipient checked it off. The sender had no checkbox for that chore. Switching back hid the other person’s list. Changing **Assigned to** inside the form also switched the list.

Disconnecting while viewing another person hid their chores. After an offline reload the paired person could check off their own chore. The display received that checkmark for its original day after reconnecting.

The picker and form passed the 320 × 640 accessibility and width checks. The local update preserved the household file and resumed sharing. All 16 installed files, both shortcuts and the running Companion and dashboard assets matched the build. Physical phones remain untested.

## Assign chores from a paired phone · December 31, 2026

TypeScript, 85 unit tests and 15 targeted Windows and browser cases passed. After `pnpm run build:test`, run `pnpm exec playwright test companion.spec household.spec windows/guide.spec layout.spec -g "chore|a pairing window expires|approval is one-time|F1 opens|portable setup guide|Windows shows the linked Home Screen|paired setup, shopping"`.

The [paired Companion tests](tests/windows/companion.spec.ts) used two phone-sized Edge browsers and the Windows test build. One assigned a chore to the other without showing it in the sender’s My day. The recipient checked it off and Home kept the checkmark after a restart. Removing the selected member while the form was open kept the draft and required a new choice.

The first retry test lost the form when switching to Shopping. Keeping My day open in the background then caused two pairing checks to find the household name twice. Only the form now stays open between tabs. Retrying after a lost reply preserved a checkmark made on the display and created no duplicate.

The [narrow phone check](tests/windows/phone-layout.spec.ts) covered accessibility and horizontal overflow with the whole-week form open at 320 × 640. On a physical phone, check the date picker and keyboard on home Wi-Fi, then confirm a new chore appears on the assigned person’s My day. This step remains unverified.

The local Windows build verified 47 embedded files and both archives. Setup updated the open display at the existing version. All 16 installed files, both shortcuts and the running dashboard and Companion assets matched the build. The household file stayed unchanged and phone sharing resumed. The local installer has no Windows publisher certificate. No release was published.

## Windows 0.6.3-preview.1

Windows file details show **0.6.3.0**. On December 28, 2026, TypeScript, all 85 unit tests and 26 release cases passed. The cases covered calendar colors, QR approval, family calendars, the Family lists site, updates and the offline guide. To repeat after the test build, run `pnpm exec playwright test calendar-colors.spec phone-colors.spec lists-site.spec updates.spec windows/guide.spec family-calendars.spec`.

The isolated installer trial preserved settings when updating an open display and restored the simulated Windows settings on removal. The self-update trial reopened with its household. Packaging verified 47 embedded files and all 16 Windows and 10 Family lists archive entries. The release script signed the update manifest and verified it with the app’s public key. The installer has no Windows publisher certificate.

## Preconfigured Web client · December 28, 2026

TypeScript, 85 unit tests and all five [phone color cases](tests/windows/phone-colors.spec.ts) passed. The new case initially reproduced a missing QR, then verified the first code appears with a Windows-protected Web client before any account grants consent. The simulated workflow also checked the existing manual file picker, cancellation, account mismatch, restart and temporary sharing.

The Windows build verified both archives. All 47 embedded resources matched the prior installation. Setup verified 16 installed files and both shortcuts, reopened the app and refreshed the calendars. The installed code accepted the matching protected client, rejected an unrelated home address and generated a sign-in link that was canceled locally. Live account approval and phone rendering remain untested.

## Family lists first sign-in after reconnecting · December 28, 2026

TypeScript, all 85 unit tests and 19 Windows and browser cases passed. After the Windows test build, repeat the targeted checks with `pnpm exec playwright test lists-site.spec cloud-shop.spec setup-address.spec independent-access.spec install-lists.spec lists-bundle.spec`.

The [Family lists tests](tests/windows/lists-site.spec.ts) reproduced a disabled **Continue with Google** button after an offline start. In Edge on Windows, reconnecting now enables first sign-in without reloading or leaving My day. The shared site keeps project fields hidden and offers **Retry sign-in setup** if the browser misses the reconnect. A delayed response from a household site leaves a manual draft open and unchanged.

With the app cached and no previous sign-in, a phone-sized browser reopened offline, reconnected and opened its first shopping sheet using simulated Google responses. To repeat on a phone, use a fresh browser profile, let the app install online, then reopen it offline before signing in. Reconnect on My day and check that **Continue with Google** becomes available. Keep any browser with pending edits intact.

The shared address received only the updated JavaScript and service worker. All ten public files matched the staged site. The first browser check immediately after deployment still showed the previous setup form. Three fresh Edge profiles then passed the offline restart and reconnect check. One continued to Google’s Family Calendar sign-in page and stopped before entering an account.

## QR approval for calendar colors · December 28, 2026

TypeScript and all 85 unit tests passed. The [phone approval tests](tests/windows/phone-colors.spec.ts) decoded the displayed QR and followed it through a private HTTPS test address using a simulated Google sign-in. They verified calendar-list-only access, a matching account, refresh after restart and the end of temporary sharing. A different redirect URI, the wrong account, reuse and a Google callback after the wall closed the code were rejected.

Across the targeted runs, 26 distinct Windows and browser cases passed, including existing calendar and phone sign-ins, sharing, lists, photos and the offline guide. The local Windows build verified 47 embedded files and both archives. Setup updated the existing installation at the same version. All 16 installed files and both shortcuts matched, and the reopened display refreshed its calendars without errors.

Live phone consent still needs a Web application client registered to the home address. On a physical phone, follow [Sync calendar colors](GOOGLE.md#sync-calendar-colors), confirm the matching account and count on the display, then check the calendar color in the phone app. Repeat for a second participant without selecting the client file again.

## Phone calendar colors · December 28, 2026

TypeScript, 85 unit tests and 10 targeted Windows and browser cases passed. The targeted run covered [color syncing](tests/windows/calendar-colors.spec.ts), [family colors](tests/windows/colors.spec.ts), [family calendars](tests/windows/family-calendars.spec.ts) and the [offline guide](tests/windows/guide.spec.ts).

- Simulated Google accounts verified the separate calendar list permission, correct account checks, two accounts viewing the same calendar, a phone-only sign-in and no event requests for that sign-in. The display skipped an unrelated subscription and unchanged colors, retried a conflict, applied a new color after restart and remembered when syncing was stopped. The preview passed automated accessibility checks at 800 × 450.
- Windows packaging verified 47 embedded files and both archives. The local Setup update kept the existing version number, verified all 16 installed files and both shortcuts, and reopened the display. Existing calendars refreshed successfully.
- Live color consent and rendering on a physical phone remain unverified. With a consenting test account, compare a calendar in the preview and on the phone, change its color on the display, then stop syncing. Check that the last color remains and the next change stays local.

## Windows 0.6.2-preview.1

Windows file details show **0.6.2.0**. On December 28, 2026, TypeScript, all 85 unit tests and 34 targeted Windows and browser cases passed. The cases covered Meals, meal planning, family calendars, event moves, family colors, Settings, the offline guide and updates. Google tests used simulated accounts.

- The [update tests](tests/windows/updates.spec.ts) verified that automatic updates start on for Setup installations. Turning them off stops checks and changes the wording in Settings. Turning them back on survives a restart. The tests also covered signature checks, installation during idle hours, portable copies and phone sharing after an update.
- The [installer](tests/installer.ps1) and [self-update](tests/self-update.ts) trials passed. The trial reopened with its household after updating. Packaging verified 47 embedded files, 16 Windows archive entries and 10 Family lists archive entries.
- The project key signed the update manifest and verified it against the public key used by installed displays. The installer has no Windows publisher certificate.

## Moving events and family colors · December 27, 2026

TypeScript, 85 unit tests and 29 distinct targeted Windows and browser cases passed, including reruns after accessibility fixes. Google write tests used the isolated host and simulated accounts.

- [Move event](tests/windows/move-event.spec.ts) covered a canceled confirmation, a single move without duplication, a series with a renamed occurrence, a concurrent edit, a shared calendar displayed through another sign-in and a rejected split series. A rejected move sent no insert or delete requests.
- [Family colors](tests/windows/colors.spec.ts) distinguished two people with the same first letter and checked the saved Pine background. The first accessibility run found that the visible two letters were missing from the accessible name. Both [layout checks](tests/windows/layout.spec.ts) passed after the label fix and the concurrent Meals update. The meal restart case passed on the same build.
- The release verified 47 embedded files and 16 Windows and 10 Family lists archive entries. The per-user installation verified all 16 files and both shortcuts.

## Breakfast, lunch and dinner · December 27, 2026

TypeScript, all 85 unit tests and 16 targeted Windows and browser cases passed across the initial run and a two-case recheck. The [Meals cases](tests/windows/meals.spec.ts) saved three meals for one day, restarted the app and removed lunch without disturbing breakfast or dinner. They also checked the next meal on Home, recipe changes and weekly groceries. The [meal planning cases](tests/windows/meal-planning.spec.ts) covered swaps, sides, leftovers, servings and shopping totals.

The [layout checks](tests/windows/layout.spec.ts) covered touch targets down to 800 × 450 and the in-app guide. The [portable guide](tests/windows/guide.spec.ts) worked offline. An early accessibility check found the Add buttons announced their words in a different order from the screen. After removing the custom labels and rebuilding, both the accessibility check and the three-meal restart case passed.

## Family calendars · December 27, 2026

TypeScript, all 85 unit tests and 50 targeted Windows and browser cases passed. The latter included six [Family calendars cases](tests/windows/family-calendars.spec.ts), 34 [Google calendar cases](tests/windows/google.spec.ts), nine [phone sign-in cases](tests/windows/phone-google.spec.ts) and the [offline guide](tests/windows/guide.spec.ts). These used isolated profiles and simulated Google responses. The Windows release build verified 47 embedded files, 16 Windows ZIP entries and 10 Family lists ZIP entries.

- A personal calendar and a shared calendar survived a restart. Home chose the shared destination, and selecting a person chose theirs. A missing or view-only destination required an explicit choice. After a refresh, the personal filter included the shared appointment, and the shared filter excluded the personal one.
- The app rejected a different owner during creation. An early run duplicated a calendar after a lost creation reply. The rebuilt app checked the live calendar list before retrying and found the original.
- Phone sharing covered separate recipients and calendars, canceling a change, viewing, editing, removal, a concurrent change in Google, forgetting an address and protecting the owner. Automated accessibility checks passed on the setup and sharing screens at 800 × 450.

Before relying on live sharing, use two consenting test accounts. Verify the creation and sharing consent screens, accept a calendar invitation on a phone, check viewing and editing with the PC asleep, then remove direct access and check again. Confirm that another calendar stays unchanged. Review any group access separately.

## Windows 0.6.1-preview.1

Windows file details show **0.6.1.0**. On December 25, 2026, TypeScript, all 85 unit tests and all 295 Windows and browser cases passed on the Fujitsu, in two groups at once.

- [Dedicated display](tests/windows/dedicated.spec.ts) now also covers the power button and lid. It checks a PC without a lid setting and a display set up by 0.6.0, whose power button and lid stay as they were. These tests use simulated Windows settings.
- An earlier run failed one chore test. The app ignored a menu tap made while it was still saving a checkmark. It now opens that view once the save finishes, and a [new case](tests/windows/household.spec.ts) covers it.
- The release program’s own power functions read and changed all four settings on a temporary copy of the Fujitsu’s power plan. The copy was then deleted. The active plan was never changed.
- The installer is 9.1 MB, down from 10.7 MB. The sharing helper leaves out HTTP/2 and inlined code, the sample photos and guide pictures ship as WebP, and the pages no longer carry an unused copy of the OCR engine. The older OCR file stays, because iPhones before iOS 16.4 and some older PCs need it.
- Checking the unpacked files at startup takes about 33 ms, down from about 246 ms. An idle test window used under 1% of one processor core.
- Packaging verified 47 embedded files, 16 entries in the Windows ZIP and 10 in the Family lists ZIP. The [installer](tests/installer.ps1), [shortcut](tests/shortcuts.ps1), [self-update](tests/self-update.ts) and [signing](tests/signing.ps1) checks passed.

These still need a person, along with the list under 0.6.0:

- Turn on a dedicated display, press the power button and close the lid. Check that the PC stays on, that the screen wakes by touch, and that turning the display off restores both.
- Choose **Set active hours in Windows** and check that the right Windows page opens.

## Windows 0.6.0-preview.1

Windows file details show **0.6.0.0**. On December 24, 2026, TypeScript, all 85 unit tests and all 293 Windows and browser cases passed on the Fujitsu. The Windows cases ran in two groups at once, and every case that needs a loopback port stayed in one group. The guides were edited during that run, so both programs were rebuilt afterward. The guide, dedicated display, update and Family lists cases passed again on that build.

- [Dedicated display](tests/windows/dedicated.spec.ts) checks that Windows settings change once and return to their original values. The app reopens after a crash and stays closed after a normal close. It also covers first-run setup, sign-in without a client file and switching to a household’s own Google project. These tests use simulated Windows settings and Google responses.
- [Calendar links](tests/windows/calendar-links.spec.ts) covers adding a private link on the display and from a phone, refreshing it, removing it and refusing unsafe addresses. The link never reaches the dashboard’s web page. [Unit tests](tests/unit/calendar-feed.test.ts) cover time zones, repeats, exceptions and damaged files. A one-time comparison of 345 random repeat rules with ical.js found no differences.
- [Updates](tests/windows/updates.spec.ts) checks that the display refuses a wrong signature, an older version or a changed download, waits for a quiet hour and keeps sharing with paired phones afterward. The [self-update check](tests/self-update.ts) downloaded a signed update to a trial installation. Setup closed the display, replaced it and opened it again with its household.
- [Family lists site](tests/windows/lists-site.spec.ts) checks the shared address’s files and that setup skips the project fields there. On December 25, 2026, the files served at `lists.craigbaker.dev` matched this build, and its install page opened without asking for a Google project. Nobody has signed in there yet.
- The [signing check](tests/signing.ps1) signed a trial program and installer with a temporary certificate, then removed the certificate.
- The [installer check](tests/installer.ps1) installed a trial as a dedicated display, updated it while it was open, then removed it. The update kept its settings. Removing it restored Windows and kept the household.
- The [shortcut check](tests/shortcuts.ps1) first failed because it didn’t expect the update key inside the program. It now accounts for that key and passes.
- On an earlier 0.6.0 build, the release program changed the Fujitsu’s real sleep setting and startup entry, then restored both. Google’s token service recognized the included client, and the sign-in address led to Google’s sign-in page.
- Packaging verified 47 embedded files, 16 entries in the Windows ZIP and 10 in the Family lists ZIP. The update file’s signature matched the key built into the app.

These still need a person:

- Sign in to Google with the included client.
- Add a real private link from Google, Apple or Outlook.
- Leave a dedicated display on overnight, then let it install a published update overnight.
- Install on a PC that has never had the app, and note what Windows shows for the unsigned download.
- Sign with a real [Azure Artifact Signing](RELEASING.md#sign-for-windows) account.
- Install Family lists on a phone from the shared address and sign in.

## Windows 0.5.2-preview.1

Windows file details show **0.5.2.0**. On December 23, 2026, TypeScript, all 72 unit tests and all 256 Windows and browser cases passed on the Fujitsu. The Windows cases ran in three groups with up to two at once. Every case that needs a loopback port stayed in one group.

- [Settings](tests/windows/settings.spec.ts) checks that each section shows its current choices and fits 1366 × 768 without scrolling. Every row stays reachable at 800 × 450. A Google account that stops syncing marks its section. The other Windows tests now open each dialog through its section.
- [Phone reading](tests/windows/online-reader.spec.ts) confirms a page on a paired phone, sends it once through the display’s client and returns a draft. The button stays hidden without photo permission. The display refuses the page if it has switched readers or can’t verify the sign-in. These tests use stand-in clients.
- An earlier run exposed two problems. **Sync now** was missing from **Family lists**, so a shopping or personal sheet problem could only be retried from **Google Drive**. It’s now in both places. The [test network](tests/home.ts) also failed a case when a phone polled while sharing was stopped. It now refuses the connection the way a real network does.
- Packaging verified 45 embedded files, 16 entries in the Windows ZIP and 10 in the Family lists ZIP. The per-user installation matched all 16 release files and both shortcuts.

Reading a page with a live subscription from a physical phone still needs a check by the subscription holder. Follow [Read a page with ChatGPT or Claude](OFFLINE.md#read-a-page-with-chatgpt-or-claude) with a nonprivate page.

## Windows 0.5.1-preview.1

Windows file details show **0.5.1.0**. The Windows build checks the executable’s file and product versions against the manifest and package before publishing. The [gallery script](tests/screenshots.ts) checks that **Settings** shows the product version.

On December 23, 2026, a clean copy of the staged source installed the locked dependencies offline and passed TypeScript, all 72 unit tests, Go module verification and both Go vet configurations. Its 45 embedded resources and 15 accompanying files matched the desktop release.

The full run passed 250 of 251 Windows and browser cases. One test stopped at seven seconds while Windows was still checking a client’s sign-in method. The app allows 15 seconds. The test now waits for that result plus time for the screen to update. The previously failing case passed with a deliberate 8.5-second delay in a temporary client. All nine reader tests and the offline guide then passed together with the normal test clients. The application’s sign-in rules and timeout are unchanged.

- [Cookbook reading](tests/windows/online-reader.spec.ts) covers both reader choices, sign-in changes, cancellation, failures, per-page confirmation and checking a draft before saving it. The Windows tests use temporary [stand-in clients](tests/reader-client.ts). They also follow a page from a linked phone icon into a recipe on Windows.
- [Home Screen checks](tests/windows/companion.spec.ts) start a new browser context with the paired browser’s cookies and independent storage. All eight WebKit scenarios passed, including a photo saved from the icon, a lost reply, offline edits, permissions, revocation and guidance for an older icon. The [HTTPS checks](tests/windows/home-sharing.spec.ts) exercise the Windows sharing helper. [Firefox](tests/home-browser.ts) connected directly over HTTPS and delivered a queued edit after sharing resumed.
- The [offline guide](tests/windows/guide.spec.ts) opens without a connection. It includes 11 sample screenshots, including the linked phone and the reader setup, confirmation and review dialogs. The layout and links passed at 320, 768 and 1366 pixels. A second [gallery capture](screenshots/README.md) from the clean build reproduced all 25 PNG files byte for byte.
- Packaging verified 45 embedded files, 16 entries in the Windows ZIP and 10 in the separate Family lists ZIP. Both the trial and per-user installations matched all 16 release files and both shortcuts.

For a physical iPhone check, follow [Add a Home Screen icon after pairing](COMPANION.md#add-a-home-screen-icon-after-pairing) in Chrome on home Wi-Fi. Verify the same list opens from the new icon and Windows shows a single linked device. For a subscription check, use the [optional live reader procedure](#online-cookbook-reader). Automated checks use simulated installation and provider responses.

## Windows 0.5 preview

The [home address specification](../docs/home-address.md) supersedes the earlier network setup. [Phone instructions](COMPANION.md) cover pairing. [Family lists](CLOUD.md) explains the separate installer and the steps to take before changing addresses.

### What passed on the Fujitsu

The December 23, 2026 exercises used temporary profiles and fictional data. No address was registered with a public service. No Windows trust store, firewall rule, network category or existing browser profile was changed.

- A clean, isolated `pnpm test` passed TypeScript, all 72 shared-rule tests and all 235 Windows and browser scenarios. The Windows suite ran for 34.5 minutes with one worker and no retries. Shared rules include offline merges, recipe scaling and grocery totals. Both sharing helpers passed Go vet and the module verification ran offline.
- An earlier run passed 233 of 235. I ran the independent Firefox check at the same time, which occupied port 8748 during two lifetime scenarios. The application reported an occupied port and left the existing listener alone. All four lifetime checks passed separately and again in the clean run.
- [Home sharing](tests/windows/home-sharing.spec.ts) used a real HTTPS listener restricted to loopback. A test-only provider simulated registration, DNS records, certificate orders, renewal and withdrawal. The checks covered consent, changing networks, a router blocking the name, a different DNS destination, staying on the same address after a retry, replacement of a live certificate, cancellation, expiry and removal. The [lifetime checks](tests/windows/sharing-lifetime.spec.ts) cover sleep and a crashed display.
- [Firefox](tests/home-browser.ts) read the QR address from the Windows dialog and connected directly. Only its disposable profile gained the extra test issuer. Normal certificate checks stayed on. The six digits matched, the phone created a household, a simulated Google grant returned to the real local callback and the household shared the selected calendar. After a reload with sharing off, an offline grocery edit reached the display when sharing resumed.
- In the same profile, the independent Family lists site had no Companion token. After closing the installer and the Windows trial, Firefox reloaded the saved site and added a purchase to a simulated sheet. [Phone photo checks](tests/windows/phone-photos.spec.ts) transferred a corrected recipe and a separate album image.
- The [upgrade exercise](tests/upgrade.ts) compared the original records and both JPEGs with the restored 0.2 sample, checked a first phone edit over HTTPS and restored its history. It used a test build of the older revision.
- The package checks compared 45 embedded files, 16 Windows ZIP entries and 10 static site entries. The trial contains a loopback-only sharing helper. Its hash and the production helper’s hash are each checked against the corresponding build. The other 44 embedded files match across builds. Both temporary shortcuts opened and the simulated upgrade left the first trial running. The seven illustrated setup screens and all internal guide links worked offline. The guide passed layout checks at 320, 768 and 1366 pixels.
- Each of two browsers started with blank settings from the extracted Family lists ZIP. With the site stopped, two pending changes survived two offline reloads and a complete browser restart. The other shopper updated the amount and renewed an expired simulated grant. Both shoppers agreed on six items after a lost response and retry, with eight changes and no extra row. An initial run during the Windows suite took 14.32 seconds for the first change. With the suite stopped, the first change arrived in 7.85 seconds and the lists agreed 7.74 seconds after retrying. These are foreground browser timings with simulated Google responses.
- [Edge, Firefox and WebKit](tests/mixed-trip.ts) opened the same packaged list with two simulated accounts. After the installation site stopped, a rename and a quantity change both survived. A delayed change from the offline browser left a removed item deleted. All three agreed on the final three purchases after nine changes.

### Repeat the connection checks

From `app` on x64 Windows, run the [standard setup](README.md) first. Run each command to completion before the next. The Windows suite, direct browser check and upgrade check share loopback ports 8748 and 8749. If another program is using either port, leave it alone and run the checks later.

```powershell
pnpm test
pnpm exec playwright install firefox
pnpm run test:home-browser
node tests/upgrade.ts
```

The first command builds the test executable. For only the direct check, use `pnpm run build:test` before installing Playwright Firefox. [The test certificate helper](tests/firefox-authority.ps1) creates a new database in the temporary test directory using the Playwright browser’s own libraries. The test name `cedar.test` resolves to loopback only in this isolated browser. The test closes the browser and removes the directory. No production credentials or test issuer ship with the calendar.

### Still needs a real home network

Follow the [real-device checklist](../docs/home-address.md#checks-on-real-devices) before relying on this setup. A successful trial cannot confirm public DNS on a particular router, certificate issuance, the Windows firewall prompt, camera scanning on a physical phone or Google accepting a household’s registered web addresses and consent. A phone-sized desktop browser cannot reproduce every Safari or Android storage or background behavior.

## Windows 0.4 preview

The [0.4 specification](../docs/companion-next.md) covers independent sharing, phone consent, recipe assistance, handwriting and [offline voice](https://github.com/malacon/family-calendar/issues/1). See [Family lists](CLOUD.md), [Offline tools](OFFLINE.md) and [Privacy](PRIVACY.md) before trying a live household. The 0.3 notes below describe the previous build.

### Results on the Fujitsu

On December 23, 2026 the Windows checks used the dual-core Intel i5-7200U with 8 GB of memory. They used synthetic households in disposable profiles. The installed calendar, Google accounts and microphone were left alone.

- A clean build passed TypeScript, all 72 shared-rule tests and all 219 Windows and browser scenarios. The Windows suite ran for 41.6 minutes with one worker and no retries. This includes two shoppers using separate simulated accounts while the display is closed, then the returning display catching up with private sharing off. The additional cross-browser, upgrade, timing and model checks are described separately below.
- The first independent shopping run lasted 59 minutes 40 seconds. One buyer kept two pending edits through 12 offline reloads while the other changed an amount and continued shopping. After the simulated one-hour grant expired, the owner signed back in. Both lists converged on 15 items from 17 change rows. The first shared item arrived in 7.55 seconds. Retrying after a lost reply took 7.73 seconds. Those numbers measure the app with a local Google substitute, including foreground polling.
- A second run lasted 59 minutes 42 seconds. This time the offline buyer reloaded eight times and fully restarted Edge four times with the installation site stopped. Both edits survived. The first change took 7.73 seconds. The owner renewed the expired grant without losing a purchase. Both shoppers agreed on 15 items in 17 change rows 7.70 seconds after retrying a lost reply. No duplicate row was added.
- The [mixed browser exercise](tests/mixed-trip.ts) ran Edge, Firefox and WebKit together on two simulated Google accounts with the installation site stopped. Firefox renamed a purchase while Edge changed its amount. WebKit checked it off offline, changed a second item that Edge removed and added another purchase. All three retained the new name, quantity and checkmark. The removed purchase stayed removed. Nine separate changes remained after a deliberately lost reply.
- Two clean Windows builds matched on 43 embedded resources, 14 other release files and 10 static site files. The executable itself has build-specific metadata. The isolated installer and both shortcuts passed a running-version upgrade. The ZIP checks compared every extracted member with its source. Family lists starts with a blank project and no household credentials.
- With the actual Lists ZIP extracted under a test site, two browser profiles entered their settings manually. The first purchase traveled in 8.35 seconds. The offline buyer restarted Edge with two edits pending and both lists agreed 7.67 seconds after the retry. The three-engine exercise also passed against this extracted ZIP. These were desktop browser engines with phone-sized viewports, a local test site and simulated Google responses.
- The [upgrade exercise](tests/upgrade.ts) built the 0.2 test display from `00d3e42` and exported a sample household with 23 events, 10 meals, seven recipes, nine chores and two JPEGs. The new version restored the data and both images exactly. Opening the old profile in place did not rewrite it. The first checkmark from a paired phone preserved all other data, created nine history entries and survived another export and restore.
- The capacity check compared a complete 54,621,111-byte backup and its restored pictures, covering 4,500 events, 12 people and 250 attachments. Date tests covered 219,145 days, all 1,440 clock minutes and 13,132,800 display-hour combinations. The rolling display ran through 400 simulated days with three clock changes and one leap day.
- **Read printed text** returned the same [generated soup page](tests/printed.ts) in 1.44–1.70 seconds in Edge, 4.39–5.18 seconds in Firefox and 1.65–2.62 seconds in WebKit on the Fujitsu. Each engine read the page three times in a paired session. Timing started before clicking the button and stopped when the draft was editable. Each result included the title, milk quantity and final instruction. No image chunks were sent until Save. These are desktop measurements on a clear sample, with the Windows checks running in the background.
- All 11 real local inference checks passed. In two runs the optional vision model took 52–59 seconds to read a synthetic cursive-style card and 84–131 seconds to return a printed recipe through a paired browser. The corrected quantity survived restart. A saved-recipe suggestion took 7.7–10.3 seconds. Startup is included. The local vision worker reached about 2.6 GiB during image reading. The optional model was appreciably slower than the built-in reader on the printed sample.
- A separate trial on a [public handwritten recipe](https://commons.wikimedia.org/wiki/File:Orange_cake_-_Handwritten_2024-05-21_103943_page_1.jpg) confused teaspoons with tablespoons. The app now flags spoon measures and uncertain lines for comparison with the page. The original public image is not part of the release. Always review the complete draft.
- In the three-model comparison, Whisper base.en gave 22 correct outcomes in 22 trials. The median estimate from the end of speech to a visible answer was 1.37 seconds over 27 paced trials with three recordings. Two exceeded two seconds. [Measurements and limits](tests/voice/README.md) include the slower repeat under load. The browser was offline for the paced checks. No live microphone, speaker playback or system-wide network capture was used.

An early WebKit run loaded Google’s public sign-in library with a dummy client. No live sign-in occurred or household data was provided. The browser tests now use a blocked outbound proxy in addition to the Google substitutes. See the live checks below before relying on this setup away from home.

### Repeat the checks

Start in `app/` on x64 Windows with Node 24, pnpm 11, .NET Framework 4.8, Edge and WebView2. Run `pnpm install --frozen-lockfile`, then `pnpm test`. It runs TypeScript, builds a separate test executable, tests the rules and exercises the app with disposable profiles. It never needs a live Google account or physical microphone.

| Exercise | Scope |
| --- | --- |
| [Shopping](tests/windows/cloud-shop.spec.ts) with [independent permissions](tests/windows/independent-access.spec.ts) and [returning display](tests/windows/shop-wall.spec.ts) | Independent browser grants, offline journal, simultaneous edits, lost append reply, permission changes, sign-out and rejoining the private owner archive |
| [Personal week](tests/windows/personal.spec.ts) and [rules](tests/unit/day-sheet.test.ts) | Assigned chores, optional meal names, separate accounts, untrusted plans and stale or reassigned tasks |
| [Installation](tests/windows/install-lists.spec.ts), [public settings](tests/windows/installation-setup.spec.ts) and [package](tests/windows/lists-bundle.spec.ts) | Loopback and simulated private network, QR decoding, fixed asset list, no household API, stopped installation, owner-only preparation, optional public settings and blank defaults |
| [Phone authorization](tests/windows/phone-google.spec.ts) and [public addresses](tests/windows/setup-address.spec.ts) | Fake Google Web client, callback and account flow, denied consent, setup expiration, owner-only Drive, calendar choices and canceling an import |
| [Recipe decisions](tests/windows/recipe-help.spec.ts), [corrections](tests/windows/recipe-review.spec.ts) and [meal shortlist](tests/unit/meal-ideas.test.ts) | Controlled interpretation results, original download, clean dimensions, correction and explicit approval, model cancellation and safe recipe references |
| [Voice decisions](tests/windows/voice.spec.ts) | Simulated speech and capture failures, off by default, confirmation, repeated commands, timing and focus loss |
| [Layout](tests/windows/preview-layout.spec.ts) and [offline guide](tests/windows/guide.spec.ts) | Small phone and wall sizes, accessible labels, no network for the guide and all internal links present |

Across Edge, Firefox and WebKit on Windows, all 27 checks of shopping, permissions and setup addresses passed. All 24 phone authorization checks also passed. These groups repeat some Windows suite cases on other engines. The account pages and remote Google services were simulated. The callback, one-time cookie, permission checks and Windows storage ran in the app. In WebKit the fake consent page navigates back using HTML because Playwright cannot supply the redirect response used in Edge and Firefox. The photo privacy check in each engine distinguishes the public Web client ID in the sign-in URL from private photo URLs and credentials.

To repeat these checks, first provision the matching Playwright browsers and their Windows runtime libraries. Run `pnpm exec playwright test --browser all cloud-shop.spec independent-access.spec setup-address.spec phone-google.spec` to run each case per engine. To test all three engines editing one shopping sheet together, run `node tests/mixed-trip.ts`. The Chromium project uses installed Edge. WebKit can bypass browser routing for requests controlled by a service worker. Its test injects the same fake Google libraries and API at the fetch boundary, keeping the real app, local storage, service worker and network block. Firefox and Edge intercept the HTTP requests. WebKit and Firefox can fail navigation with the Windows driver's offline switch enabled. The test turns that switch off before reloading in these engines, with the static site shut down and the simulated Google account unable to transfer.

To repeat the [upgrade exercise](tests/upgrade.ts) after `pnpm test`, run `node tests/upgrade.ts` from `app/` in a Git checkout with `00d3e42` available locally. It needs Windows `tar.exe`, the current dependencies and the WebView2 SDK already saved by the test build. It extracts the old source into a temporary folder, builds it with the test flag, then compares an old export, an in-place upgrade and a new export in disposable profiles. Do not substitute an installed executable. Only test builds honor the temporary profile setting.

After building, run `pnpm test:independent-trip` for an hour-long disconnected shopping exercise or `node tests/independent-trip.ts --quick` for a shortened grant. It runs two Edge profiles, takes down the installation site, changes an amount and a checkmark separately, reloads the offline buyer and fully restarts its Edge process every third pass, waits for a simulated grant to expire and loses an acknowledgment on purpose. The owner must renew access. The buyer must retain pending edits and retry without duplicating the purchase.

### Online cookbook reader

Run `pnpm run build:test` and `pnpm exec playwright test online-reader.spec.ts`. The test host looks for clients only in the disposable profile. The scenarios compile [stand-in clients](tests/ReaderClient.cs) there to exercise the real Windows process boundary, JPEG transfer, sign-in checks, cancellation, incomplete results and draft review. No live account or model is needed.

For a separate live check, the subscription holder can use the release build and a nonprivate [sample recipe](COMPANION.md#try-one-page-before-sharing-family-photos). Check setup and sign-in for each available client. Cancel at the confirmation, then try one confirmed reading if you agree to send that image and use the plan. Check the fractions, edit a line, verify the review check resets and save. Reopen the page and turn online reading off. Check the printed reader with networking disconnected. Keep private photographs and provider credentials out of test reports.

### Real local inference

Provision only the test cache. The setup script requires download access for the pinned engines and weights. Both voice and recipe tests fail if the requested pack is absent. The test executable has no physical microphone capture path.

```powershell
.\scripts\setup-offline.ps1 -Pack Both -TestTools
pnpm test:offline
.\scripts\setup-offline.ps1 -Pack Benchmark -TestTools
pnpm benchmark:voice
```

Use `pnpm test:voice` or `pnpm test:recipes` for a single pack. [Voice fixtures and results](tests/voice/README.md) document the synthetic clips, measured latency, memory and sampling limits. [Recipe tests](tests/offline/recipes.spec.ts) use a synthetic script font and a clean printed page through a paired browser. They use the real local model and check an edited recipe after restart. They cannot determine accuracy on handwriting from a particular family.

### Live acceptance still required

1. With consenting owners and a disposable household, try the [phone setup](CLOUD.md#authorize-the-display-on-a-phone) on an actual private network. Check the exact Google client origins, redirect, cookie return, allowed APIs, named editor invitations, renewal and removal. Check that no files are transferred after revocation.
2. On iPhone and Android, add the app to the home screen, open from the icon and wait for offline readiness. Stop the site. Move to cellular, change lists in both directions, sleep the PC, reconnect and compare Windows. Test cache eviction with no pending work. Repeat with an expiring browser session.
3. Try difficult recipe pages, fractions and spoon sizes against the paper. Check a camera original, a resized page and a file backup. Try a noisy room and the real microphone only with the people present agreeing. Test voice on a disconnected machine and use a network monitor separately. Keep no audio or transcripts.

## Windows 0.3 companion preview

Use [the companion guide](COMPANION.md) to try the preview. See [issue #9](https://github.com/malacon/family-calendar/issues/9) and the [implementation spec](../docs/companion.md) for the intended household behavior.

### Preview verification

Checked December 22–23, 2026 (Central time) in isolated Windows profiles. The [companion review](../docs/companion-review.md) records the findings and the regression checks they led to. The checks below span the development builds of this preview.

TypeScript and all 57 shared-rule tests passed. Of 174 Windows and browser scenarios in the broad run, 173 passed. The [Google Photos caption test](tests/windows/google-photos.spec.ts) timed out waiting for the picker after loading a simulated client file. It passed three consecutive isolated retries and passed again in a fresh build. The cause of the timeout remains unconfirmed.

All 43 checks in that follow-up passed with the same embedded resources and offline guide as the ZIP. They included a new test for closing the last shopping tab during an outage. Matching the two runs by test name confirms a pass for each of the **175 distinct scenarios**. Earlier failures involving the series editor and a mid-run change to browser settings also passed together when repeated with `pnpm test:ui --last-failed`.

- A 72-minute [shopping trip](tests/paired-wall.ts) crossed local midnight. A disconnected browser reopened 12 times with a checkmark and a chore completion still pending. The second browser changed the quantity and added 12 purchases while the wall showed its idle slideshow. All devices agreed within about 10 seconds of reconnecting. The daily chore was complete on December 22 and open on December 23. Two separate 18-minute runs with three purchases each converged in 5.4 and 5.7 seconds. These are local browser timings.
- Playwright WebKit 26.5 and Firefox 153 on Windows both passed first household setup, personalized chores, two-way shopping with a restart, local cookbook OCR and a [disconnected shopping check](tests/windows/offline-trip.spec.ts). Turning on Playwright’s simulated offline mode produced an internal WebKit reload error. When the Windows listener actually stopped, the browser retained a pending checkmark through a reload and a fresh tab. An installed iPhone app still needs a field test.
- [Reconciliation](tests/unit/grocery-sync.test.ts) produced identical items and history in all 5,040 delivery orders of seven changes with duplicates. [Serving calculations](tests/unit/servings.test.ts) matched independent teaspoon totals in 1,008 combinations of yields, diners and extra servings.
- Four rendered English pages used three fonts and one slight tilt. Both English models misread fractions, including `1½` as `172` and `1 1/4` as `11/4`. The review highlighted these lines. Neither the warnings nor the generated samples establish accuracy for real books. Check every amount against the photograph before saving.
- The [capacity check](tests/capacity.ts) exported and restored a 54,621,058-byte backup with 4,500 events, 12 people and 250 attachments. The restored calendar and every image matched. The [rollover run](tests/rollover.ts) crossed 400 simulated days, three clock changes and a leap day with 33 writes. [Calendar checks](tests/date-range.ts) covered 219,145 days, 14,400 month grids and 13,132,800 clock and display-hour combinations.
- The [Apple oatmeal example](COMPANION.md#try-one-page-before-sharing-family-photos) ran through a generated image, the packaged reader, phone transfer and a five-day review. The original four servings with two extras needed three cups of oats, six cups of milk, three apples and three quarters of a teaspoon of cinnamon. Cancel kept the planned breakfast and left the empty grocery list unchanged.
- Four generated 4,032 × 3,024 JPEGs used sideways pixels, EXIF rotation, colored headers and a source comment. The first original downloaded byte for byte. Each display copy was upright at 1,725 × 2,300 with the expected header color and no source EXIF or comment. The reader picked up a header stripe as underscores. The recipe draft correctly used the title beneath it.
- A clean rebuild of the 0.2.0 test executable at `00d3e42` produced a household backup with 23 appointments, 10 meals, seven recipes, nine chores, a renamed grocery list and two JPEGs. The preview restored the records and both files exactly. Opening the old profile left its household file byte-for-byte unchanged. A phone checkmark, new export and fresh restore retained all earlier data and the new grocery history.
- A synthetic grocery list with 4,000 earlier purchases added, checked and removed, plus 100 active purchases, started with 12,100 changes. The browser kept only the active list. The activity view showed 50 changes. A new checkmark and backup restored all 12,101 changes. History still counts toward the 12 MiB household document limit. Compaction needs a recovery design for late devices.
- The Windows package check verified 34 embedded resources and all 12 files in the ZIP. The test installation matched both shortcuts and all 12 files in a separate directory. A second build used a clean directory, the frozen lockfile, cached packages and the pinned WebView2 SDK, with no downloads. All 34 embedded resources and all 11 files alongside the executable matched the preview.

### Repeatable checks

Run `pnpm test` from this folder. This type-checks the TypeScript, builds a Windows test executable, runs the domain tests and drives the compiled app with Playwright. Tests use disposable Windows profiles. A second headless Edge browser stands in for phones. Real consent, a real phone and a working home Wi-Fi connection require the separate checks below.

| Area | What the test does |
| --- | --- |
| [Offline setup guide](tests/windows/guide.spec.ts) | Open the packaged HTML guide with networking disabled. Require all four embedded screenshots, intact internal links and no outside requests. Check 320, 768 and 1,366 pixel widths and run accessibility checks at phone and desktop sizes. |
| [Sharing](tests/windows/private-network.spec.ts), [lifetime](tests/windows/sharing-lifetime.spec.ts), [shopping QR](tests/windows/list-copy.spec.ts) and [PIN](tests/windows/admin.spec.ts) | Decode displayed QR images, compare the address, exercise real HTTPS with a temporary authority, reject an unexpected origin, leave an occupied port alone, close sharing after a crash and check which controls need the administrator PIN. |
| [Narrow screens](tests/windows/phone-layout.spec.ts) | Check pairing at 960 × 540 and scan setup, shopping, My day and cookbook review for accessibility issues and horizontal overflow at 320 × 640. |
| [Setup](tests/windows/phone-setup.spec.ts) | Create a household from another browser, adjust display defaults, preserve conflicting wall edits, choose a weather location, expire setup access, restore a damaged household and verify event visibility and credential boundaries. |
| [Home Screen pairing](tests/windows/companion.spec.ts) | Start an isolated icon with only the launch address’s cookies, including over private HTTPS. Verify one Windows pairing, access to cookbook pages, permission changes, separate offline edits, one-use transfer, offline forgetting, revocation and guidance for an older icon. Playwright models the cookie copy. Actual iPhone installation is a separate check. |
| [Assigning chores](tests/windows/companion.spec.ts) | Choose another member, assign a chore, check it off from their phone and verify the first phone’s read-only list updates. Restart the display, remove a member during entry and retry a lost reply after a wall checkmark. Verify that a whole-week chore follows the display’s date and week start and can stay off Home. Reject unpaired requests and attempts to include a completion in a new chore. |
| [Shopping and chores](tests/windows/companion.spec.ts) and [long shopping queue](tests/windows/offline-trip.spec.ts) | Stop the Windows listener, check off an item, reload, close the last tab and reopen the pending change. Separately, change an amount on the wall, lose an acknowledgment, open another tab, simulate damaged storage, revoke a device and send a late chore completion. Retry a 53-item queue across two batches, preserve a purchase through an open wall confirmation, repeat a chore delivery after a correction and read the most recent 50 changes by keyboard. |
| [Drive](tests/windows/drive.spec.ts) and [merge rules](tests/unit/ledger.test.ts) | Simulate consent, 401 and 429 responses, token renewal, the wrong owner, interrupted writes including the first report, changes during a list edit, changed history, a replaced report and a restart. Reconcile two independent replicas in memory. No household data goes to Google. |
| [Cookbook transfer](tests/windows/phone-photos.spec.ts) | Read generated English print with the packaged OCR engine, flag suspect amounts, correct a flagged line on the phone and display, check a corrected multipage draft, compare an original download byte for byte, interrupt the hundredth slideshow upload, retry it, preserve a different caption draft and carry a four-person dinner through an offline shopping trip. |
| [Meals](tests/windows/meal-planning.spec.ts), [recipes](tests/windows/cookbooks.spec.ts) and [arithmetic](tests/unit/servings.test.ts) | Reserve portions, open two batches of one recipe with their own amounts, swap dishes, preserve the printed yield, handle fractional amounts, check staples, choose a shopping window across year end and keep similarly named amounts independent. |

After the test build, `node tests/paired-wall.ts 72` keeps one shopper offline with grocery and chore edits while another changes quantities and adds an item every six minutes. It checks the idle slideshow and saved data throughout, reopens the offline list, then reconnects and compares the final state. This is a real-time check. The faster [rollover test](tests/rollover.ts) advances only the isolated WebView clock.

To repeat the phone checks in a different browser engine, install the matching Playwright browser and run the command below after creating the test build. The wall still runs in Windows WebView2. Replace `webkit` with `firefox` to run the same cases in Firefox.

```powershell
pnpm exec playwright test --browser webkit -g 'a wall-approved phone|items added on a paired phone|a permitted phone reads|a paired member sees|a phone keeps a pending|Home Screen|an older unlinked icon'
```

### Checks still needed on a household’s own devices

1. **Home address.** Review [the home test checklist](../docs/home-address.md#checks-on-real-devices) before registering with an owner. Confirm the PC and phone can connect on the same trusted network, using port 8748 for the Companion and 8749 for installation. Scan the live address, compare the digits, approve only the intended browser and check shutoff.
2. **Phone behavior.** On iOS 17.2 or later, pair in Chrome and wait for **Synced**. Tap **Share → Add to Home Screen → Add**. Open the icon, check the household and photo permission with no second approval, then revoke the one pairing on Windows and reconnect both copies. Repeat with Safari on iPhone and Chrome on Android. Also try installing before pairing. Check the keyboard, camera orientation, retake, user-chosen photo formats, long text, real cookbook fractions and a page in shadow. Compare the saved display copy with the original.
3. **Away from home.** From a synced phone move from Wi-Fi to cellular. Check off an item offline, change its amount on the PC, reopen the installed icon and reconnect. Verify both edits. Repeat after sleep and after a lost device is revoked. Confirm no cached Google events.
4. **Google.** With account-owner consent, use an isolated household and a new owner folder. Verify the per-file permission, folder ownership, contents, token renewal, disconnect and restore behavior. Separate-owner visibility and editing need validation before direct phone-to-Drive sync can be designed. The preview keeps only the Windows app connected to Drive.
5. **Physical wall.** Check touch targets and the keyboard at the real display scaling. Exercise sleep and wake, overnight rollover, camera transfer during the slideshow, and an upgrade from a backed-up household.

## Series, family assignments and weather

The [series assignment test](tests/windows/assignments.spec.ts) waits on a deliberately delayed series response. While the details are loading, the original occurrence’s **Show for** action must stay disabled. The fully loaded editor must retain both people, allow changing the assignment and preserve the change after restart.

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

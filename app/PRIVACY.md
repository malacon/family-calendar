# Family Calendar privacy notice

Family Calendar is a shared Windows household display. A person standing at the screen can see its contents and use any editing permission you enable. Use a dedicated Windows profile and choose the calendars and pictures suitable for the people who can reach it. People using the screen can clear display filters.

## Information the display uses

- **Weather.** Searching sends a city or ZIP code to Open-Meteo. After selection, Open-Meteo receives the city coordinates for forecasts and air quality, and the National Weather Service receives them for alerts. Opening radar requests imagery for the visible area from NOAA nowCOAST and USGS. No calendar or household records are sent with these requests. This Windows profile stores the location and last successful forecast in WebView2 local storage outside backups. Use **Settings → Weather location → Turn off weather** to clear both. Previously loaded images may remain in the WebView2 cache.

- **Google calendars.** When you connect, the native app receives access to your calendar list and the event scope you chose. It reads the names and access levels of available calendars. For selected calendars it retrieves the schedule, times, titles, places, notes and limited metadata needed to handle repeat dates, guest notifications, editing permissions and concurrent changes. Events can contain sensitive details. Edits and confirmed deletions go to Google Calendar and can notify guests.
- **Google Photos.** A separate sign-in lets you pick photos for this display. The app asks for the selected items, downloads still pictures, converts them to display-sized JPEGs and requests deletion of the temporary picking session. Google’s session expiry also applies. Videos are skipped. The display stores no original filenames, picker URLs, photo refresh grants or Google media library index.
- **Display labels.** The dashboard compares event titles with family names and nicknames on this PC. It sends no title or name to a matching service. Calendar defaults and your choices for events, series and individual dates stay in the protected calendar copy. They make no change to the Google event or guest list.
- **Household.** Names, nicknames, colors, lists, chores, meal plans, recipes, file imports, earlier local events and settings stay in the Windows profile until changed or removed. Demo has a separate household file.
- **Browser.** Google sign-in opens in your default browser. The browser may keep you signed in or keep its own history. Sign out separately on a shared PC. Family Calendar receives an authorization response through the loopback network interface and never asks you to type your Google password in the app.

## Optional phone sharing

The **shopping copy** code contains only unchecked item text, quantities and sections. Anyone who scans it can keep a copy. A QR reader may offer to search the web for that text.

The **pairing** code contains a site address. It carries no credential or household data. Family Calendar starts with sharing off. The Windows helper serves HTTPS on the selected Private network, accepts devices from the same local IPv4 subnet and checks the site address. Only approve a device after comparing the six digits. A remembered browser can reconnect when you share again.

### Optional home address

- **Before you agree**, Windows checks local network profiles. Choosing **Create address and share** or **Create address and install** registers one local IP with [Lancert](https://lancert.dev/privacy). The provider publishes a random name and that local IP in public DNS. It can also publish the DNS proof used to obtain a certificate. DNS operators may see lookups. The service keeps registration details and usage information. It provides DNS, without carrying your household traffic.
- **Certificates** come from [Let’s Encrypt](https://letsencrypt.org/privacy/). The random name can appear permanently in public certificate logs. The external services can see connection metadata such as the public IP. Family Calendar sends neither household names, grocery items nor photos for registration or renewal. As with other websites, you rely on the DNS operator and certificate authority. Stop if your browser warns about the certificate.
- **On this PC**, Windows protects the address credentials and private keys for the current Windows user. Family Calendar keeps these outside the household backup and Google files. The display can renew the certificate over the internet while sharing. It checks for network changes and stops serving if the chosen connection is lost. **Stop sharing** closes the Companion. Close the installer separately. Neither step withdraws the DNS entry.
- **Remove address** asks the provider to disable the registration permanently. After confirmation Windows deletes the local address file and forgets paired devices. This cannot remove past DNS caches, certificate logs, provider records, issued certificates or downloaded copies. Do this before retiring the Windows profile if possible. A backup cannot restore the credentials.
- **To avoid registration**, use the display and the text shopping code. Optional Google features and other services described here are separate choices.

### What a paired browser keeps

- A paired browser stores a secret, household and member names, groceries including the family note, that day’s meals and assigned chores, and unsent grocery or chore changes in its site storage. Anyone with access to the browser profile can use the pairing. Its cached program files contain no household data.
- A paired browser can pass its approval to a Home Screen icon using a one-use cookie that expires within 24 hours. This cookie contains a random value. The browser sends it over HTTPS and page scripts cannot read it. Windows saves only its fingerprint and expiry. The address and QR code contain no pairing secret. The icon has its own secret and offline edits. The browser and linked icons share the same permissions, temporary setup window and revocation. A phone that forgets access offline can keep a one-day opt-out cookie to prevent automatic reconnection.
- With event permission, the live companion can show today’s shared and assigned titles and times. Obtain permission from calendar owners first. The offline copy excludes events. The phone never receives Google credentials, appointment notes, locations or calendar controls.
- A temporary setup editor can see or change household names, nicknames, colors, display settings and the weather location, see connection progress and ask Windows to open Google screens. An unfinished settings form stays in that tab’s memory during temporary access, including a brief disconnect. It stays out of saved browser storage. With approval, the person can also sign in on this phone and select view-only calendars for the display. Owner Drive and photo selections require their own permissions.
- Photo permission allows adding photos and recipes. The companion prepares a JPEG locally. Optional English text recognition runs on-device. Saving transfers cleaned images, captions or reviewed recipes over the private connection. Asking for local AI sends a cleaned page to the PC for a draft before you save. Sending a page to another service is a manual choice subject to that service's privacy terms.
- Windows stores remembered browser fingerprints, permissions and Drive sync information in the embedded browser profile. The optional settings PIN is protected for this Windows account in `Data/settings-pin.bin`. Other people with access to your Windows profile can still access household files.

## Optional Drive sync

Connecting Drive saves a generated list and the recorded grocery changes, including checked or removed items, quantities, sections, writer identifiers and available timestamps, in the owner's account. Anyone with access to those files may see the history. This owner archive excludes family notes, other lists, events, meals, recipes and pictures. See [Google setup](GOOGLE.md#sync-groceries-with-google-drive).

## Independent lists and Google setup

- **Family lists** can install from a separate, temporary home website on port 8749, or from your own static site. This app can run when the PC is off. It contacts Google directly after you sign in. Choose a trusted, dedicated origin. Anyone who replaces that site's code could read this browser’s copies. Keep the device locked.
- Each account grants per-file Drive access to items the app creates or the user opens with Picker. A shopping sheet contains the complete grocery history. Everyone with access may copy it. An editor can also alter it. Only invite trusted people. Google can keep earlier versions. Restricted editors cannot always inspect the complete sharing list.
- The optional personal sheet holds a rolling week of one person’s assigned chores, completion information, household time zone and optionally meal titles and times. Only checkmarks return to Windows. Anyone with access to that file can read its history. Keep each file restricted to the owner and that person.
- Each browser keeps offline copies, pending changes, anonymous device and item identifiers, file identifiers, a Google account identifier and public Google settings. Sign-in tokens are held in memory only. Ending a session leaves the local copies available. Removing access in Drive cannot erase existing downloads. Unlinking the display, revoking a pairing and removing sheet access are separate actions.
- An owner can save public Google project settings on Windows, directly or through a phone allowed to connect the owner’s Drive. These settings stay in Windows browser storage outside backups. With **Include public settings** enabled, anyone who can access the temporary installation site can read the Web client ID and Picker browser key. Restrict the key to the app’s origin and API. Sharing these values never grants account or household access.
- During [authorized phone setup](CLOUD.md#authorize-the-display-on-a-phone), the private Web client file goes to Windows over private HTTPS. Google receives the authorization request. A short-lived browser cookie binds the return to the signing-in browser. Windows holds ongoing credentials under the Windows account. The app never asks for your Google password. The Family lists site receives no display client secret or display refresh token.

## Recipe and voice privacy

The optional [offline tools](OFFLINE.md) download engines and models once when you run setup. Printed text, local AI, meal ideas and speech run locally. Windows hears the wake phrase only if you choose hands-free listening. The app passes a temporary recognition result to the dashboard, retains no microphone recordings or raw transcripts, and uses no online speech service. Spoken responses can be heard by people nearby. Confirmed purchases and checkmarks follow normal sync rules. Cookbook images, accepted text and saved meal choices become ordinary household data.

**[Online cookbook reading](OFFLINE.md#read-a-page-with-chatgpt-or-claude)** starts off. The display stores the reader choice separately from household files and backups. The official Windows client handles your account. Family Calendar checks the sign-in method without saving your credentials. Only the subscription holder should use this feature. On a shared display, set an administrator PIN to guard setup and each reading. Demo and paired phones cannot start online readings.

When you confirm **Send to OpenAI** or **Send to Anthropic**, the client receives a new JPEG of the selected page and transcription instructions. The copy omits the original filename and camera metadata. Everything visible, including notes or names in the picture, goes to the provider. Family Calendar leaves out other pages, recipe fields, plans, recordings and album pictures. Windows removes the temporary Codex image when its handles close. Claude Code receives the image in memory. The app asks both clients to avoid saving a session. Your provider’s account, retention and billing settings still apply. Canceling cannot recall a sent page. Turning the reader off does not sign you out of either client.

## Storage and sharing

The application has no developer-operated server, advertising or analytics service. Google data is used for the calendar, permitted edits, household slideshow, optional grocery sync and personal weeks. Family Calendar follows the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) and [Google Photos APIs User Data and Developer Policy](https://developers.google.com/photos/support/api-policy), including the Limited Use requirements.

Google connections, the last complete calendar snapshots, selected Google photos and their captions are protected for your current Windows user under `%LOCALAPPDATA%\Family Calendar\Google`. Signing in to this Windows profile permits use of those connections. Protect the PC and your Windows sign-in. Keep downloaded client files private.

Regular household files under `Data` and exported `.familycalendar` backups are unencrypted. They include local photos, cookbook pages, earlier local events and the full recorded grocery history. Each browser’s last acknowledged chore number is kept under a short device identifier so retries cannot repeat old edits. They omit the PIN, pairings and pending phone changes. They exclude Google connections, event copies and selected Google pictures. If you save an export to a cloud-synced folder such as OneDrive, that service may upload it. Restoring a household backup keeps the Google data on this display, revokes pairings and detaches Drive sync.

## Manage or remove information

| To remove | Where to go |
| --- | --- |
| A paired browser and linked icons | **Settings → Phone companion → Revoke** or **Forget device** while connected. Each copy clears its saved data and loses unsent edits when it reconnects. Clearing site data removes only that local copy. |
| Installation defaults | Open **Settings → Google Drive → Install Family lists → Forget project settings**. Change the browser key separately in Google Cloud if needed. |
| A Family lists copy | In **Sharing & account** or **Personal sheet & account**, forget the local file. Remove access in Drive separately. Losing unsynced edits is possible. |
| The Drive connection | **Settings → Google Drive → Disconnect Drive**. Existing files stay in Drive. Delete unwanted folders there separately. The recorded grocery history stays in local files and earlier backups. |
| A calendar from the wall and its offline copy | **Settings → Google calendars → Manage → Stop showing**. The account stays connected. |
| A connected account, its grant on this PC and its offline event copies | **Google calendars → Disconnect** beside that person. This leaves Google originals and separately selected photos alone. |
| The project’s permissions at Google | [Google Account → Third-party connections](https://myaccount.google.com/connections). This may affect other devices using the same OAuth project. |
| A picked picture and caption from the display | **Photo album → picture → trash → Remove**. The original stays in Google Photos. Replacing the selection also removes omitted pictures from this display. |
| A household photo imported from a file | Remove it from **Photo album**. Prior local recovery copies can still rely on its saved JPEG. Delete any exports you no longer want separately. |

Switching to Demo, restoring a backup, uninstalling the program and deleting a photo at Google do not erase the Google selection on this PC. Before giving the display to someone else, disconnect accounts, sign out of the browser and remove your selected pictures. To erase all Google data on this PC after closing the app, remove only `%LOCALAPPDATA%\Family Calendar\Google` and any separate downloaded client JSON you no longer need. Reopening then requires a new setup. Erasing the entire `%LOCALAPPDATA%\Family Calendar` folder also permanently removes this PC’s saved household, recovery copies and local pictures. Keep needed private backups first.

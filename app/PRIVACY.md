# Family Calendar privacy notice

Family Calendar is a shared Windows household display. A person standing at the screen can see its contents and use any editing permission you enable. Use a dedicated Windows profile and choose the calendars and pictures suitable for the people who can reach it. People using the screen can clear display filters.

## Information the display uses

- **Weather.** Searching sends a city or ZIP code to Open-Meteo. After selection, Open-Meteo receives the city coordinates for forecasts and air quality, and the National Weather Service receives them for alerts. Opening radar requests imagery for the visible area from NOAA nowCOAST and USGS. No calendar or household records are sent with these requests. This Windows profile stores the location and last successful forecast in WebView2 local storage outside backups. Use **Settings → Weather location → Turn off weather** to clear both. Previously loaded images may remain in the WebView2 cache.

- **Google calendars.** When you connect, the native app receives access to your calendar list and the event scope you chose. It reads the names and access levels of available calendars. For selected calendars it retrieves the schedule, times, titles, places, notes and limited metadata needed to handle repeat dates, guest notifications, editing permissions and concurrent changes. Events can contain sensitive details. Edits and confirmed deletions go to Google Calendar and can notify guests.
- **Google Photos.** A separate sign-in lets you pick photos for this display. The app asks for the selected items, downloads still pictures, converts them to display-sized JPEGs and requests deletion of the temporary picking session. Google’s session expiry also applies. Videos are skipped. The display stores no original filenames, picker URLs, photo refresh grants or Google media library index.
- **Display labels.** The dashboard compares event titles with family names and nicknames on this PC. It sends no title or name to a matching service. Calendar defaults and your choices for events, series and individual dates stay in the protected calendar copy. They make no change to the Google event or guest list.
- **Household.** Names, nicknames, colors, lists, chores, meal plans, recipes, file imports, earlier local events and settings stay in the Windows profile until changed or removed. Demo has a separate household file.
- **Browser.** Google sign-in opens in your default browser. The browser may keep you signed in or keep its own history. Sign out separately on a shared PC. Family Calendar receives an authorization response through the loopback network interface and never asks you to type your Google password in the app.

## Storage and sharing

The application has no developer-operated server, advertising or analytics service. Google data is used for the calendar, permitted edits and household slideshow. Family Calendar follows the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) and [Google Photos APIs User Data and Developer Policy](https://developers.google.com/photos/support/api-policy), including the Limited Use requirements.

Google connections, the last complete calendar snapshots, selected Google photos and their captions are protected for your current Windows user under `%LOCALAPPDATA%\Family Calendar\Google`. Signing in to this Windows profile permits use of those connections. Protect the PC and your Windows sign-in. Keep downloaded client files private.

Regular household files under `Data` and exported `.familycalendar` backups are unencrypted. They include local photos, cookbook pages and earlier local events. They exclude Google connections, event copies and selected Google pictures. If you save an export to a cloud-synced folder such as OneDrive, that service may upload it. Restoring a household backup leaves the Google data on this display intact.

## Manage or remove information

| To remove | Where to go |
| --- | --- |
| A calendar from the wall and its offline copy | **Settings → Google calendars → Manage → Stop showing**. The account stays connected. |
| A connected account, its grant on this PC and its offline event copies | **Google calendars → Disconnect** beside that person. This leaves Google originals and separately selected photos alone. |
| The project’s permissions at Google | [Google Account → Third-party connections](https://myaccount.google.com/connections). This may affect other devices using the same OAuth project. |
| A picked picture and caption from the display | **Photo album → picture → trash → Remove**. The original stays in Google Photos. Replacing the selection also removes omitted pictures from this display. |
| A household photo imported from a file | Remove it from **Photo album**. Prior local recovery copies can still rely on its saved JPEG. Delete any exports you no longer want separately. |

Switching to Demo, restoring a backup, uninstalling the program and deleting a photo at Google do not erase the Google selection on this PC. Before giving the display to someone else, disconnect accounts, sign out of the browser and remove your selected pictures. To erase all Google data on this PC after closing the app, remove only `%LOCALAPPDATA%\Family Calendar\Google` and any separate downloaded client JSON you no longer need. Reopening then requires a new setup. Erasing the entire `%LOCALAPPDATA%\Family Calendar` folder also permanently removes this PC’s saved household, recovery copies and local pictures. Keep needed private backups first.

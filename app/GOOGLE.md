# Set up Google on your Family Calendar

Family Calendar opens full screen in Windows. Make a household first using **Home → Demo → Use my household**. Demo stays separate. If you already have a household, use **Home → Settings**.

You can connect several Google accounts or sign in once to an account that other people have shared calendars with. **Everyone at this display** can read the selected schedules and use the editing access you enable. Choose calendars with that in mind.

**Choose where to sign in.** Sign in on the display with the steps below. For shopping or a personal week while the display sleeps, use [Family lists](CLOUD.md) on each phone. Neither needs your own Google project. With your own project, you can also [sign the display in from a phone](CLOUD.md#authorize-the-display-on-a-phone).

## Sign in

1. Open **Settings → Connections → Google calendars** and tap **Connect a Google account**. Clear **Request editing access** first if the account should be view-only.
2. Sign in on the Google page that opens in your browser. Allow both permissions so the app can list your calendars and show their events.
3. Return to Family Calendar and tap **Add** beside each calendar you want to see.

Google Photos and Google Drive work the same way and ask for their own permission. The sign-in goes straight from this PC to Google. Your calendars and saved sign-ins stay on this PC.

## Family calendars

After signing in, open **Settings → Connections → Google calendars → Family calendars**. Use separate calendars for plans you want on the wall. Leave work and private calendars off the display.

1. Tap **Set up** beside **Everyone**. Choose the account that should own the shared calendar. Pick an existing calendar or choose **Create a new calendar**. The suggested name is your household name. You can edit it before creation.
2. Choose **Allow edits on this display** only if everyone at the wall may change events. Tap **Create calendar** or **Use calendar**. For creation, sign in again with the same account on this PC if prompted. If the connection drops during creation, refresh the calendar list before trying again.
3. Repeat for each person. One adult can own several calendars, including a child’s. Set colors under **Family → Family members**. Each person’s filter includes shared plans. The shared calendar’s name replaces **Everyone** on the shared events filter. The filters still follow [display labels](#who-an-appointment-is-for).
4. **+ Event** on Home or an unfiltered calendar starts with the shared calendar. Select a person on Calendar to start with theirs. If the destination is missing or view-only, choose an editable one. Check **Google calendar** before saving. **Show for** changes only the display label.

**Change** switches the destination. The earlier calendar stays visible until you use **Manage → Stop showing**. Changing the people under **Manage** clears that destination. Neither action changes Google sharing. Remove access first if someone should stop seeing a calendar.

### Sync calendar colors

1. In **Family → Family members**, choose each person’s color. The shared calendar uses Teal.
2. Open **Settings → Connections → Google calendars → Family calendars → Sync calendar colors**. Expand **Preview** to check the family calendars and any displayed primary calendars assigned to one person.
3. Choose **Use phone** by the account, or enter a Google email under **Another phone account** and choose **Use phone**. Follow the one-time setup below if prompted. On home Wi-Fi, scan the code, tap **Continue to Google** and choose the matching account. Leave the window open on the display until it shows the result. To sign in on the PC instead, choose **Enable colors** or **Sign in for colors**.
4. Check the count beside each account. Only calendars already in that account’s list can match. Accept outstanding sharing invitations, turn on the calendars in the phone app, then tap **Sync now**. A missing calendar may be private to someone else.

**One-time phone setup.** If a QR code appears, your Web client is already set up. Otherwise, the display needs its private home address and a Google Web application client. In the same Google Cloud project with the Calendar API enabled, open **Google clients** and create a **Web application**. Paste the exact address from **Copy redirect URI** into **Authorized redirect URIs** and save. Download the JSON privately to this PC and select **Choose Web client file**. A Desktop client cannot receive this phone callback. After a successful sign-in, the display can reuse the Web client for the next person.

Each code works once for ten minutes. Closing the window cancels pending consent. The phone needs no pairing or household setup access. If the display started private sharing just for this step, it stops when the window closes. Google asks for calendar list access without event access.

Colors flow from the display to Google after a saved change and on calendar refresh, normally every ten minutes. While syncing is on, the display replaces custom calendar colors set elsewhere. **Stop syncing** forgets the color sign-in on this PC and leaves the last colors in Google. Disconnecting the same calendar account also stops its color sync.

Google stores a [calendar color for each account](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList). A different phone theme, a custom event color or a local **Show for** label can make an event look different. The display never changes individual event colors. [Apple Calendar](https://support.apple.com/guide/iphone/iph3d1110d4/ios) uses the server’s colors for Google accounts.

### Phone sharing

1. In **Family calendars**, tap **Phone sharing**. Choose the calendar owner and family member. Enter the Google email they use on their phone and tap **Check access**. Sign in as the calendar owner when prompted. This saves the address on this PC. Checking sends no invitation.
2. Choose **View only**, **Can edit** or **No direct access** separately for each calendar. Check the address and calendar before confirming each change. Editors can see private event details and change or delete events. For example, give a child viewing access to the shared calendar and editing access to their own. Leave other personal calendars unshared.
3. Have the recipient [accept Google’s invitation](https://support.google.com/calendar/answer/37082) in their email, then enable the calendar in Google Calendar on their phone. This works away from home while Windows sleeps. No Companion pairing is needed. Use **Refresh now** on the dashboard to check a change made from the phone.

This screen manages direct invitations for separate calendars you manage through a sign-in on the display. Manage primary calendars, groups, public access and other special permissions in Google Calendar itself. If you connected from a phone, use Google Calendar to manage sharing there. A calendar owner already has access. Removing direct access leaves other routes such as groups alone. Changing or forgetting an address, removing a family member or disconnecting a calendar leaves existing Google permissions intact.

Creation and sharing each use a separate Google sign-in when needed. The display can reuse that setup permission for up to ten minutes while **Family calendars** stays open. Closing it ends this setup session. Ordinary calendar sync keeps its original access.

## Who can sign in

Anyone with a Google account can sign in. A work or school administrator might need to allow the app first.

Google hasn’t reviewed the app yet, so it may say it **hasn’t verified this app**. Check that the page names **Family Calendar** or its project, **Baker Calendar**. Then choose **Advanced** and continue to the app. Until that review, Google also limits the shared sign-in to 100 people. If it turns you away, [add a calendar link](#show-a-calendar-without-signing-in) or use your own project as described below.

## Show a calendar without signing in

Google, iCloud and Outlook can each give a calendar a private iCal link. The display reads that one calendar and can’t change it. **Anyone who has the link can read the calendar**, so treat it like a password.

1. Copy the link on a computer or phone:
   - **Google Calendar:** open the calendar’s **Settings and sharing** on a computer. Under **Integrate calendar**, copy **Secret address in iCal format**. A work or school administrator can turn this off.
   - **iCloud:** in Calendar, open the calendar’s information, turn on **Public Calendar** and copy the link.
   - **Outlook.com:** in **Settings → Calendar → Shared calendars**, publish the calendar with all details and copy the **ICS** link.
2. On the display, open **Settings → Connections → Calendar links → Add a calendar link**. Paste the link, choose who the events are for and tap **Show calendar**.

**It’s easier on a phone.** [Pair it](COMPANION.md) and allow setup on the display. In **Household setup**, open **Calendar link** and paste it there.

The display checks for changes every ten minutes, but the calendar service decides how soon the link shows them. Google can take several hours. For quick updates or editing, sign in instead.

To stop, choose **Manage → Remove link**. That deletes the link and the events from this PC. If a link got out, reset it at the calendar service.

## Use your own Google project

Most households can skip this section. Use it if you’d rather not rely on the shared sign-in, if your copy shows **Choose client file**, or if you want to [sign in to Google from a phone](CLOUD.md#authorize-the-display-on-a-phone). A display that already has its own client file keeps using it.

For links to each step on the display, use **Google calendars → Use your own Google project**. A copy without the shared sign-in calls this button **Google setup**. These buttons open Google in your usual browser. Return to the app after each step.

The person managing the display needs a Google Cloud project. The other people only need to sign in or share their calendars.

1. Create or choose a dedicated project in the [Google Cloud console](https://console.cloud.google.com/projectcreate). Keep this same project selected for the remaining steps.
2. Enable [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) for events and [Google Photos Picker API](https://console.cloud.google.com/apis/library/photospicker.googleapis.com) for pictures. For optional grocery sync, enable [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). You can enable just the service you use.
3. In [Google Auth Platform](https://console.cloud.google.com/auth/branding), choose **Get started** if prompted. Supply an app name and support contact that people signing in will recognize. For personal Google accounts choose **External**. In [Audience](https://console.cloud.google.com/auth/audience), add each person who will sign in as a **Test user** while the project is in Testing. A work or school administrator might need to allow the app.
4. In [Data Access](https://console.cloud.google.com/auth/scopes), add the scopes for the features you intend to use from the table below. Google’s [consent guide](https://developers.google.com/workspace/guides/configure-oauth-consent) explains the settings and possible verification requirements.
5. In [Clients](https://console.cloud.google.com/auth/clients), choose **Create client → Desktop app**. Create it and download the JSON. The desktop file chooser accepts a Desktop app client. Keep the two Web clients for their respective phone routes. Google documents the [desktop flow](https://developers.google.com/identity/protocols/oauth2/native-app).
6. On the display, open **Settings → Connections → Google calendars** or **Photo album → Google Photos**. Tap **Choose client file** and select the downloaded JSON. Set up the file once for both services. Keep the original private and outside the project and shared folders. Never paste its contents into chat.

| Feature | Requested scope |
| --- | --- |
| Discover personal and shared calendars | `https://www.googleapis.com/auth/calendar.calendarlist.readonly` |
| [Sync calendar colors](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/patch) | `https://www.googleapis.com/auth/calendar.calendarlist` |
| Read-only sign-in | `https://www.googleapis.com/auth/calendar.events.readonly` |
| Sign-in with editing requested | `https://www.googleapis.com/auth/calendar.events` |
| [Create a separate calendar](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert) | `https://www.googleapis.com/auth/calendar.app.created` |
| [Manage direct calendar sharing](https://developers.google.com/workspace/calendar/api/v3/reference/acl/insert) | `https://www.googleapis.com/auth/calendar.acls` |
| Pick photos, requested separately | `https://www.googleapis.com/auth/photospicker.mediaitems.readonly` |
| Grocery sync, requested separately | `https://www.googleapis.com/auth/drive.file` |

Calendar sign-in requests the list and **one** of the event scopes. The editor permission is account-wide at Google. Family Calendar further restricts the display to calendars selected for editing. Creation, sharing and color syncing request their own permissions separately. See Google’s [Calendar permissions](https://developers.google.com/workspace/calendar/api/auth).

To return to the shared sign-in, disconnect your calendars and Drive, then choose **Use your own Google project → Use the included sign-in** and connect them again.

If you imported the wrong Desktop app client, go to **Google setup → Change client file**. This option appears when the client is configured and there are no connected calendar accounts. Disconnect existing calendars and Drive first if necessary. You can keep previously selected pictures.

**Testing has a time limit.** For these scopes an external project in Testing normally gets refresh tokens that [expire after seven days](https://developers.google.com/identity/protocols/oauth2#expiration). Use **Reconnect** with the same Google account. For long-term use, review Google’s production publishing and verification requirements for your project. Publishing an OAuth project is a separate decision for its owner.

## Show a calendar and make changes

1. Open **Settings → Connections → Google calendars**. Leave **Request editing access** checked for a person who wants to edit here, or uncheck it for a read-only connection. Choose **Connect a Google account**. Look for the expected app name and account in your normal browser. Review Google’s consent screen, then return to the Windows app.
2. Tap **Add** next to a calendar. Pick one or more people under **Show events for**, or **Everyone** for shared events. Check **Allow edits on this display** only if the household may edit this calendar. Tap **Show calendar**. Use **Manage** to change these choices later.
3. Repeat for other calendars and other people. A shared calendar already displayed through one account is marked **Already shown** on another. To switch which account supplies it, stop showing the original first.
4. To create an appointment use **+ Event** on Home, Calendar or a day’s agenda. Pick the destination and choose **Save to Google**. A start without an end gives a one-hour appointment. Choose an end date for an overnight event. For an all-day trip, enter the last day you want included.
5. Tap an event for details, then **Edit event** to change it. For a repeating event, choose **Edit occurrence** for one date or **Edit series** for the whole schedule. Use the trash button and confirm **Delete from Google** to delete an event or one occurrence across devices. When there are guests, Google can send them updates. Invitations organized elsewhere, locked and special Google events, Demo and earlier PC-only entries stay view-only.
6. Verify the event in [Google Calendar](https://calendar.google.com/) on another device using the same calendar. Changes made elsewhere arrive on a refresh. To check immediately tap **Google calendars → Refresh now**.

### Move to another calendar

1. Open the event and choose **Edit event**, or **Edit series** for all past and future dates. **Edit occurrence** only changes details for one date.
2. Change **Google calendar**. The display offers other selected calendars with editing enabled when one connected account can write to both. If a calendar is missing, check its sharing permissions and **Allow edits on this display**, then refresh.
3. Check **Shown for**. Automatic labels follow the event title and the new calendar’s defaults. Explicit choices move with the event, including labels for individual dates.
4. Choose **Move event** or **Move series**, check who can see the destination, then **Confirm move**. The destination becomes the organizer and Google may notify guests. Save edits to the title, schedule, location or notes separately.

The app uses [Google’s move operation](https://developers.google.com/workspace/calendar/api/v3/reference/events/move). Google may reject a series previously split into separate schedules. The display never copies and deletes the original to work around a refusal. If the connection drops during a move, refresh and check both calendars before trying again.

### Change a repeating event

Open an occurrence and tap **Edit series**. The editor loads the first date and the time zone of the original series, even if you opened a date that was moved. On the dashboard the times still follow the household clock.

Choose a pattern under **Repeat**. For example, choose **Weekly**, enter **2** in **Repeat every** and select the weekdays for an every-other-week schedule. The first date must fall on a selected day. Choose **Never**, **On a date** (inclusive), or **After** a number of occurrences. The first date counts toward the total.

Tap **Save series**, review the effect on past and future dates, then tap **Update series**. The dashboard refreshes the dates from Google. If someone else changed the series, reopen it to review the latest version. **Keep Google pattern** preserves a custom schedule unless you choose a replacement. A change to the name, location or notes alone leaves the schedule intact.

### Who an appointment is for

Give each person a name in **Family → Family members**. Open their name to add optional **Other names** such as Mom, Mama or a nickname. Separate these with commas. You can set this up for a child who has no Google account.

With Christina as the calendar default, the display handles these titles as follows.

| Google title | Shown for |
| --- | --- |
| Dentist appointment Claire | Claire only |
| Clarie’s piano lesson | Claire if the spelling has a single clear match |
| Claire and Ben swimming | Claire and Ben, once on Home and under both filters |
| Appointment at 10 | Christina |

The display checks **only the title** on this PC. It uses whole names, a unique first name and other names you enter. It ignores case and accents. For longer names it can recognize a single typo after the first two letters, including swapped adjacent letters. An ambiguous name by itself leaves the calendar default in place. Names that are also ordinary words or place names can cause mistakes. Matching does not try to infer family relationships or who is driving.

**Shown for** previews the label while you create or edit an appointment. Tap **Show for** to choose one or more people, **Everyone**, or **Automatic**. On an existing appointment, you can also use **Show for → Apply to display** without editing the Google event. This works on view-only calendars too. These choices stay on this PC and send no invitations.

On a repeating appointment, choose **This occurrence** or **Entire series**. An individual date keeps its own label when you change the series label. Pick **Automatic** on that date to follow the series again. When the series has no label, the title and then the calendar default determine who appears. Each person’s filter includes the appointment, which appears only once on Home.

Choices persist through refreshes while the event or series remains in the calendar copy. If a person is removed from the household, the chosen recipient takes over their chores, calendar defaults and manual labels. Automatic labels are recomputed using the remaining names.

### When an event is missing

- Clear the person filter and check which calendars are selected. The display refreshes on startup, when the connection returns and every ten minutes. It requests roughly the previous 12 and next 18 months. Search covers that downloaded range. The editor warns before saving outside the range. You can still save to Google, but the appointment may disappear from this display on the next refresh. Dates and times follow the Windows time zone. Canceled and declined events are omitted.
- Each calendar keeps its last complete refresh. **Check sync** opens the status panel. An offline copy stays readable through a temporary failure. A revoked grant or lost calendar access clears the affected copy. Reconnect if prompted and review the editing setting again.
- The app waits for Google to acknowledge changes. It never queues offline edits or saves them as household events. Keep the form open to retry an unconfirmed save. Check Google first if the result is uncertain. If the app says Google confirmed the change but the offline copy could not be saved, check free disk space and refresh. Avoid submitting the same change again. A conflicting phone edit prevents an overwrite. Copy any draft text you need, cancel and reopen the updated event.
- **Manage → Stop showing** removes the displayed copy. **Disconnect** forgets a person’s calendars and saved sign-in on this PC. To revoke access at Google, visit [third-party connections](https://myaccount.google.com/connections). Neither control deletes Google events.
- **Settings → Backup & demo → Earlier on this PC** appears if a previous version saved household events locally. It includes both past and future entries. These stay available for reference. Nothing is uploaded automatically. Recreate any event you want to share using **+ Event** and the intended Google calendar.

## Update the slideshow

Open **Photos → Manage album → Google Photos**. Choose **Choose in Google Photos**, sign in and select still pictures in the browser. Finish with **Done** and return to Family Calendar. People can choose pictures from different accounts on separate visits.

The default adds pictures. **Replace the Google selection** replaces all Google pictures in this household’s display album, including those picked by other people. Photos added from files and cookbook pages stay separate. The app keeps existing captions for matching images. A failed download leaves the previous selection intact. The album has room for up to 100 pictures. Videos are skipped.

Tap a thumbnail to add a caption or remove the display copy. Google originals stay unchanged. Picking again updates the display. Google Photos edits, deletions and new uploads do not automatically update the display. [Google Photos Picker](https://developers.google.com/photos/picker/guides/sessions) shares explicitly chosen items. Google restricts automated frame feeds through the [Ambient API partner program](https://developers.google.com/photos/partner-program/overview).

## Privacy and moving the display

- Google sign-in runs in your Windows default browser. The native app handles the return on a temporary loopback port. If the browser stays open on a shared PC, sign out of the browser separately. Protect the Windows account and lock the computer when necessary.
- The desktop credentials, calendar refresh grants, selected event data and Google picture captions live under `%LOCALAPPDATA%\Family Calendar\Google`. Windows protects them for the current Windows user. Selected pictures are converted to display-sized JPEGs and protected separately. A Photos permission is requested for each selection. The app does not save a Photos refresh token or the temporary download addresses.
- A household backup contains earlier local entries, lists, chores, meals, recipes and pictures imported from files. It excludes the Google folder. Restoring or switching to Demo does not replace the Google connections or Google pictures. Disconnect first if someone else will use the PC. On a new PC, set up the client and choose calendars and photos again.
- Family Calendar uses Google data for the schedule, slideshow and optional grocery sync. With permission a paired browser can display today’s assigned and shared event titles and times. It has no analytics service or developer-operated data server. Its use of Google data follows the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) and the [Google Photos API policy](https://developers.google.com/photos/support/api-policy), including Limited Use. See the [privacy notice](PRIVACY.md) for storage and deletion details.

## If setup stops

| What you see | What to check |
| --- | --- |
| File rejected | Download the JSON for a Desktop app OAuth client. The app ignores endpoints embedded in the file. |
| Access blocked | The shared sign-in may have reached [Google’s limit](#who-can-sign-in), or a work or school administrator may need to allow it. In your own project, add the account as a test user. |
| Access denied | Check the selected Google account, the project’s test-user list, API enablement and administrator policy. |
| No calendars listed | Allow both requested Calendar permissions, then connect again. Calendars limited to free/busy are omitted. |
| Browser cannot return | Use the default browser on the same PC and allow the temporary return to `127.0.0.1`. Cancel and retry after a timeout. |
| No edit button | Check the account grant, **Manage → Allow edits on this display**, Google permissions, event type and refresh status. |
| Photos unavailable | Open the picker with the same account you used for Photos consent. Start a new selection if the browser session expired. |

## Sync groceries with Google Drive

This preview works without Drive. Choose this option if the household owner wants a readable list and a record of grocery changes in their account. A phone can pair without Google sign-in. The paired Companion updates a running display. For phones syncing with each other while Windows sleeps, [add a shopping sheet](CLOUD.md#share-one-shopping-sheet). With your own project, enable the Sheets API, Drive API and Picker API for that path. Optional [personal weeks](CLOUD.md#share-a-personal-week) each use a separate, restricted file.

1. With the shared Google sign-in, skip to the next step. With your own project, follow [its setup](#use-your-own-google-project) with the Drive API and the [per-file scope](https://developers.google.com/workspace/drive/api/guides/api-specific-auth). A single Desktop app client file can be used for all three features. Google grants the app access to files it creates or that you explicitly open with it.
2. In **Settings → Connections → Google Drive**, choose the client file if needed. Tap **Connect Google Drive**, then sign in as the household owner in the Windows browser. Review consent. Use **Open Drive folder** to inspect the newly created **Family Calendar - Groceries** folder. Keep it private.
3. The app writes a readable `Groceries.md` and numbered `changes-…json` files. Edit groceries in Family Calendar. Editing Markdown does not update the app. Deleting or changing a history file can pause sync. Keep the original Markdown file in the folder. The app pauses if it disappears or a different file takes its name. Windows [reserves a file ID](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/generateIds) before the first upload. If the reply is lost, **Sync now** can recover the same document. A checkmark or deletion stays in the history. This folder contains no pictures or recipe documents.
4. The app normally attempts an upload a few seconds after an edit and checks for changes about once a minute while idle. **Sync now** requests a check. A failure leaves local groceries usable. The app spaces out retries after errors. **Reconnect Drive** renews access to the original owner’s folder. Google can expire a testing project’s grant after [seven days](https://developers.google.com/identity/protocols/oauth2#expiration).
5. **Disconnect Drive** removes the PC’s Drive access and leaves files at Google. A fresh connection creates a new folder. Restoring a household detaches the old folder to avoid copying one household’s groceries into another account. Disconnect before creating the new link. Keep the regular household backup for recovery.

Files use the owner’s storage. Stay on the [Drive API Standard Tier](https://developers.google.com/workspace/drive/api/guides/quotas) for no-charge API usage within quotas. Family Calendar does not enable billing, upgrade a plan or pay for storage. Test live consent and reconnect on your own project before relying on this preview.

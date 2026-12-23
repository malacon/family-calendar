# Set up Google on your Family Calendar

Family Calendar opens full screen in Windows. Make a household first using **Home → Demo → Use my household**. Demo stays separate. If you already have a household, use **Home → Settings**.

You can connect several Google accounts or sign in once to an account that other people have shared calendars with. **Everyone at this display** can read the selected schedules and use the editing access you enable. Choose calendars with that in mind.

## One-time setup for this PC

For links to each step on the display, use **Google calendars → Google setup** or **Photo album → Google Photos → Google setup**. These buttons open Google in your usual browser. Return to the app after each step.

This build ships without a Google client or family credentials. The person managing the display needs a Google Cloud project. The other people only need to sign in or share their calendars.

1. Create or choose a dedicated project in the [Google Cloud console](https://console.cloud.google.com/projectcreate). Keep this same project selected for the remaining steps.
2. Enable [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) for events and [Google Photos Picker API](https://console.cloud.google.com/apis/library/photospicker.googleapis.com) for pictures. You can enable just the service you use.
3. In [Google Auth Platform](https://console.cloud.google.com/auth/branding), choose **Get started** if prompted. Supply an app name and support contact that people signing in will recognize. For personal Google accounts choose **External**. In [Audience](https://console.cloud.google.com/auth/audience), add each person who will sign in as a **Test user** while the project is in Testing. A work or school administrator might need to allow the app.
4. In [Data Access](https://console.cloud.google.com/auth/scopes), add the scopes for the features you intend to use from the table below. Google’s [consent guide](https://developers.google.com/workspace/guides/configure-oauth-consent) explains the settings and possible verification requirements.
5. In [Clients](https://console.cloud.google.com/auth/clients), choose **Create client → Desktop app**. Create it and download the JSON. A web client, API key, service account or calendar export will not work. Google documents the [desktop flow](https://developers.google.com/identity/protocols/oauth2/native-app).
6. On the display, open **Settings → Google calendars** or **Photo album → Google Photos**. Tap **Choose client file** and select the downloaded JSON. Set up the file once for both services. Keep the original private and outside the project and shared folders. Never paste its contents into chat.

| Feature | Requested scope |
| --- | --- |
| Discover personal and shared calendars | `https://www.googleapis.com/auth/calendar.calendarlist.readonly` |
| Read-only sign-in | `https://www.googleapis.com/auth/calendar.events.readonly` |
| Sign-in with editing requested | `https://www.googleapis.com/auth/calendar.events` |
| Pick photos, requested separately | `https://www.googleapis.com/auth/photospicker.mediaitems.readonly` |

Calendar sign-in requests the list and **one** of the event scopes. The editor permission is account-wide at Google. Family Calendar further restricts the display to calendars selected for editing. The app does not request permission to change sharing, create calendars or administer Google accounts. See Google’s [Calendar permissions](https://developers.google.com/workspace/calendar/api/auth).

If you imported the wrong Desktop app client, go to **Google setup → Change client file**. This option appears when the client is configured and there are no connected calendar accounts. Disconnect existing calendars first if necessary. You can keep previously selected pictures.

**Testing has a time limit.** For these scopes an external project in Testing normally gets refresh tokens that [expire after seven days](https://developers.google.com/identity/protocols/oauth2#expiration). Use **Reconnect** with the same Google account. For long-term use, review Google’s production publishing and verification requirements for your project. Publishing an OAuth project is a separate decision for its owner.

## Show a calendar and make changes

1. Open **Settings → Google calendars**. Leave **Request editing access** checked for a person who wants to edit here, or uncheck it for a read-only connection. Choose **Connect a Google account**. Look for the expected app name and account in your normal browser. Review Google’s consent screen, then return to the Windows app.
2. Tap **Add** next to a calendar. Pick one or more people under **Show events for**, or **Everyone** for shared events. Check **Allow edits on this display** only if the household may edit this calendar. Tap **Show calendar**. Use **Manage** to change these choices later.
3. Repeat for other calendars and other people. A shared calendar already displayed through one account is marked **Already shown** on another. To switch which account supplies it, stop showing the original first.
4. To create an appointment use **+ Event** on Home, Calendar or a day’s agenda. Pick the destination and choose **Save to Google**. A start without an end gives a one-hour appointment. Choose an end date for an overnight event. For an all-day trip, enter the last day you want included.
5. Tap an event for details, then **Edit event** to change it. For a repeating event, choose **Edit occurrence** for one date or **Edit series** for the whole schedule. Use the trash button and confirm **Delete from Google** to delete an event or one occurrence across devices. When there are guests, Google can send them updates. Invitations organized elsewhere, locked and special Google events, Demo and earlier PC-only entries stay view-only.
6. Verify the event in [Google Calendar](https://calendar.google.com/) on another device using the same calendar. Changes made elsewhere arrive on a refresh. To check immediately tap **Google calendars → Refresh now**.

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
- **Settings → Earlier on this PC** appears if a previous version saved household events locally. It includes both past and future entries. These stay available for reference. Nothing is uploaded automatically. Recreate any event you want to share using **+ Event** and the intended Google calendar.

## Update the slideshow

Open **Photos → Manage album → Google Photos**. Choose **Choose in Google Photos**, sign in and select still pictures in the browser. Finish with **Done** and return to Family Calendar. People can choose pictures from different accounts on separate visits.

The default adds pictures. **Replace the Google selection** replaces all Google pictures in this household’s display album, including those picked by other people. Photos added from files and cookbook pages stay separate. The app keeps existing captions for matching images. A failed download leaves the previous selection intact. The album has room for up to 100 pictures. Videos are skipped.

Tap a thumbnail to add a caption or remove the display copy. Google originals stay unchanged. Picking again updates the display. Google Photos edits, deletions and new uploads do not automatically update the display. [Google Photos Picker](https://developers.google.com/photos/picker/guides/sessions) shares explicitly chosen items. Google restricts automated frame feeds through the [Ambient API partner program](https://developers.google.com/photos/partner-program/overview).

## Privacy and moving the display

- Google sign-in runs in your Windows default browser. The native app handles the return on a temporary loopback port. If the browser stays open on a shared PC, sign out of the browser separately. Protect the Windows account and lock the computer when necessary.
- The desktop credentials, calendar refresh grants, selected event data and Google picture captions live under `%LOCALAPPDATA%\Family Calendar\Google`. Windows protects them for the current Windows user. Selected pictures are converted to display-sized JPEGs and protected separately. A Photos permission is requested for each selection. The app does not save a Photos refresh token or the temporary download addresses.
- A household backup contains earlier local entries, lists, chores, meals, recipes and pictures imported from files. It excludes the Google folder. Restoring or switching to Demo does not replace the Google connections or Google pictures. Disconnect first if someone else will use the PC. On a new PC, set up the client and choose calendars and photos again.
- Family Calendar uses Google data for the schedule and slideshow on the display. It has no analytics service or developer-operated data server. Its use of Google data follows the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) and the [Google Photos API policy](https://developers.google.com/photos/support/api-policy), including Limited Use. See the [privacy notice](PRIVACY.md) for storage and deletion details.

## If setup stops

| What you see | What to check |
| --- | --- |
| File rejected | Download the JSON for a Desktop app OAuth client. The app ignores endpoints embedded in the file. |
| Access denied | Check the selected Google account, the project’s test-user list, API enablement and administrator policy. |
| No calendars listed | Allow both requested Calendar permissions, then connect again. Calendars limited to free/busy are omitted. |
| Browser cannot return | Use the default browser on the same PC and allow the temporary return to `127.0.0.1`. Cancel and retry after a timeout. |
| No edit button | Check the account grant, **Manage → Allow edits on this display**, Google permissions, event type and refresh status. |
| Photos unavailable | Open the picker with the same account you used for Photos consent. Start a new selection if the browser session expired. |

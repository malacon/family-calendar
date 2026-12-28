# Get the shared Google sign-in verified

Until Google reviews the `baker-calendar` project, people see **Google hasn't verified this app** and only 100 of them can sign in. The app is published and its name and home page are verified. One step is left: a demo video and the request itself.

## Before recording

- [ ] Google expects the video to [cover every OAuth client](https://support.google.com/cloud/answer/13804565) in the project. Move the Fujitsu to the included sign-in, then delete the old client **Baker Calendar Fujitsu** in [Clients](https://console.cloud.google.com/auth/clients?project=baker-calendar). Two remain: **Family Calendar for Windows** and **Family lists on phones**.
- [x] Deploy [the shared Family lists address](../app/RELEASING.md#family-lists-address), so the second client can be shown working.
- [ ] Use a test Google account with invented events and photos. Reviewers and anyone with the link can watch the video.
- [ ] Set the consent screen to English, using the menu at its lower left.
- [ ] Include `calendar.app.created`, `calendar.acls` and `calendar.calendarlist` in Data access for Family calendars. Check the published privacy notice covers creation, recipient emails, sharing and ongoing per-account color syncing.
- [ ] Check that the browser's address bar is visible. It has to show the client ID on the consent page.

## What to show

Record the screen in one take if you can. Speak or add captions. About four minutes is plenty.

1. **The app.** Show `craigbaker.dev/familycalendar`, then Family Calendar with its version in Settings.
2. **Calendar sign-in on Windows.** Choose **Connect a Google account**. Pause on the consent screen. Show the name **Family Calendar**, both permissions and the client ID in the address bar. Allow them.
3. **`calendar.calendarlist.readonly`.** Show the list of calendars and choose one.
4. **`calendar.events`.** Show its events on the wall. Create an event, open Google Calendar to show it there, then edit and delete it.
   - **`calendar.app.created`.** Open Family calendars, set up Everyone and show the separate sign-in for creating a calendar.
   - **`calendar.acls`.** Open Phone sharing, show consent and check a second test account’s access. Share the new calendar, accept on the test phone, change access and remove it.
   - **`calendar.calendarlist`.** Open Sync calendar colors, review the preview and authorize a test account. Show both the PC sign-in and Use phone with a registered Web application client on home Wi-Fi. Confirm that the phone needs no pairing and a mismatched account is rejected. Change a family color and show the matching calendar in Google. Show that a separate calendar stays unchanged. Stop syncing and confirm the last color remains.
5. **`calendar.events.readonly`.** Disconnect. Clear **Request editing access**, connect again, pause on the consent screen and show that the events have no Edit button.
6. **`photospicker.mediaitems.readonly`.** Choose **Photo album → Google Photos**. Show the consent screen, pick two pictures and play the slideshow.
7. **`drive.file` on Windows.** Connect Google Drive. Show the consent screen, then the grocery folder it creates.
8. **`drive.file` on a phone.** Open `lists.craigbaker.dev`. Show the consent screen and its client ID, create a shopping sheet, add an item and show it in the sheet.
9. **Removing access.** Show **Disconnect** and Google's third-party connections page.

## Submit

1. Upload the video to YouTube as **Unlisted**.
2. In [Data access](https://console.cloud.google.com/auth/scopes?project=baker-calendar), paste its link beside the saved explanation. Check that the listed scopes match the video exactly.
3. Open the [Verification Center](https://console.cloud.google.com/auth/verification?project=baker-calendar), choose **Prepare for verification** and submit.
4. Watch the support and developer contact addresses. Google sends its questions there.

Afterwards, remove the warnings about the review from [GOOGLE.md](../app/GOOGLE.md#who-can-sign-in), [SETUP.md](../app/SETUP.md) and the website.

Google's own pages: [sensitive scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification), [the demo video](https://support.google.com/cloud/answer/13804565) and [verification requirements](https://support.google.com/cloud/answer/13464321).

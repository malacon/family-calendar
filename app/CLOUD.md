# Family lists on your phone

For shopping with the display asleep, set up **Family lists** once. Keep **Phone companion** for setup, photos and other work on the display. A pairing and a Google invitation are separate permissions. You can also keep using Windows on its own.

| What you want | What needs to be running |
| --- | --- |
| Take a fixed shopping copy | Show the shopping QR on Windows once. The copy works on its own. |
| Shop together | Open Family lists on each phone. Once saved, the app syncs directly with Google even while Windows is off. |
| Check off personal chores | Use **My day** in Family lists. Windows publishes a week in advance and catches up later. |
| Set up the display, change the household, see permitted events, transfer a page or import photos | Use the paired Companion. The display must be awake with private sharing on. Both devices must be on the same home network. |

**Start with one harmless purchase.** Keep the display awake during installation. Before a real shopping trip, close the installation window, turn off sharing, reopen the app on each phone and try adding and checking off an item. Try it again with the phone offline, then reconnect and sign in. Check that the display catches up. The account owner should verify this on the actual phones.

## Install Family lists

1. On the household dashboard, choose **Settings → Phones → Family lists → Install Family lists**.
2. Scan the code. It opens `lists.craigbaker.dev`, which works from any network.
3. Add the app to your home screen and open it from that icon. Use the same icon from then on.
4. Tap **Continue with Google** and sign in with your own account. Google [may warn](GOOGLE.md#who-can-sign-in) that it hasn’t verified the app.
5. [Create or choose a shopping sheet](#share-one-shopping-sheet). Wait for **Available offline**.

Your first Google sign-in needs internet. If you reopen Family lists offline before signing in, leave it open and reconnect. **Continue with Google** becomes available automatically. If it stays dim, tap **Retry sign-in setup**. You can stay on Groceries or My day.

That address only hands out the app. Your lists travel between your phones and your household’s Google Drive. Connect the display’s [Google Drive](GOOGLE.md#sync-groceries-with-google-drive) with the included sign-in too, so it can open the same sheets.

The next three sections are for a household with **its own Google project**. Otherwise, continue with [Share one shopping sheet](#share-one-shopping-sheet).

## Choose your own address for Family lists

**From Windows** is the simplest option if you already use the [paired Companion](COMPANION.md#pair-a-phone-or-another-computer).

1. On the household dashboard choose **Settings → Phones → Family lists → Install Family lists**. If you see a code for `lists.craigbaker.dev`, choose **Install from this display with your own Google project**. Then choose **Show installation code**. This works before connecting the display to Drive. Join the display’s home Wi-Fi. If prompted, [review the home address](COMPANION.md#what-happens-to-the-address) and choose **Create address and install**. This uses a separate website and leaves pairing off. Keep the installation window open. The code lasts for up to ten minutes.
2. Scan this code in the phone’s normal browser. This address ends in `:8749/`. Its only purpose is serving the app. The pairing address ends in `:8748/`. Keep each address dedicated to its own app. If the installation expires, open it again.
3. Add Family lists to the home screen. Open it **from that icon** while the window is still open. A home screen app can have separate storage from the browser tab. Use this same icon on future trips.
4. Complete the Google steps below, select a sheet and wait for **Available offline**. Close the installation window. Reopen it for updates or after browser storage loss. The app can work from cached files only as long as this device keeps them.

**With a site you control** you can install Family lists without the display. Serve only the extracted contents of `Family-Calendar-Lists.zip` at a dedicated, trusted HTTPS origin. Use the same folder for the HTML, JavaScript, icons, manifest and worker. Keep their filenames, serve JavaScript with a JavaScript content type and use the URL with a trailing slash. A static host sees visits and can change the delivered code. Never put other apps, household files, the Windows ZIP, credentials, or exports there. The dashboard and paired setup still use a separate private connection.

## One-time Google setup for lists

The household owner needs a Google Cloud project. Reuse the same **project** on all devices so files opened by the app can also be used by the display. Different roles use different clients. Use personal accounts the household controls.

1. In the [Google Cloud console](https://console.cloud.google.com/) enable the Drive API, Sheets API and Google Picker API. Configure the consent screen and add each participating account as a test user if the project is in Testing. Request the per-file scope `https://www.googleapis.com/auth/drive.file`. Check [Google’s consent requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance) before inviting other households.
2. Create an OAuth client of type **Web application** for Family lists. Under **Authorized JavaScript origins** add the exact origin shown in **Google setup**, including HTTPS and the port if shown, with no path or trailing slash. Choose **Copy origin** in **Google setup** on the phone to get the exact address. For installation from Windows it looks like `https://example-name.lancert.dev:8749`. Replace that example with your own origin. [Google’s setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) describes the browser settings.
3. Create a **browser API key** for [Google Picker](https://developers.google.com/workspace/drive/picker/guides/overview) in that project. Restrict it to the Google Picker API and the app’s website referrer, such as `https://example-name.lancert.dev:8749/*`. Choose **Copy website rule** for the address with `/*` at the end. Enter the Web client ID and restricted browser key in **Google setup** or use the [shared settings](#prepare-family-lists-once) below. Both values are visible to site visitors. **Never paste a client secret, token or client download into Family lists.**
4. Tap **Continue with Google** in a regular browser that allows popups and site storage. Use your own account on each phone. Tap again if prompted after the sign-in library loads. The [browser grant](https://developers.google.com/identity/oauth2/web/guides/use-token-model) expires. Expect another tap after reopening the app or when the grant ends. The app keeps no Google refresh token on the phone.

No Firebase project, hosted household database or paid AI subscription is needed. Google account storage, API quotas, network availability, consent renewal, DNS service availability and any hosting terms still apply. If a provider asks you to enable billing, pause and use a local option while checking the project and selected APIs.

Google can require [domain verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification) when publishing an app. A home address does not give you ownership of the provider’s parent domain. Check that the project accepts the exact address before distributing instructions. If registration fails, use the desktop sign-in for the display and a dedicated HTTPS site you control for Family lists, or use the private Companion without cloud sharing. Leave the household private.

## Prepare Family lists once

The owner can spare other people the typing. Skip this if you prefer entering the values separately on each phone.

1. Open **Prepare Family lists** under **Install Family lists** on Windows, or in **Household setup** on a [paired owner phone](#authorize-the-display-on-a-phone) with **Allow connecting the owner’s Drive** enabled. If the display already uses a desktop Drive connection, use Windows for this step.
2. Enter the **Lists Web client ID** and **Restricted Picker browser key**. Check the restrictions in Google Cloud. Both apps check the format of a standard browser key. Only the project owner can verify its restrictions in Google Cloud. Choose **Save on display**. This does not sign anyone in.
3. On Windows, open **Install Family lists**. Confirm the project number, then choose **Include public settings** before showing the code. Anyone who can reach the private installation address can see these two values until installation ends. The QR contains only the site address. On each new phone, check the project number and choose **Continue with Google**. Saved phone settings take priority over installation defaults.
4. Each new installation starts with sharing these values off. **Forget project settings** removes them from the display. Already configured phones keep their own copy. To change these values on a phone, end the Google session and open **Google setup** before signing in again.

A household using its own dedicated HTTPS site may fill the two public fields `clientId` and `apiKey` in the extracted `config.json` instead. Keep the private client file for display sign-in separate.

## Share one shopping sheet

1. The owner opens **Groceries → Create shopping sheet**. Review the preview, then tap **Use this shopping sheet**. If creation is interrupted, check Drive before creating another.
2. Open **Sharing & account → Open sheet to manage sharing**. Keep general access **Restricted**. Invite each trusted person’s own Google account as an **Editor**. Keep the separate owner archive private. Every invited editor can see the history, including removed items, and change the file.
3. Other people choose **Continue with Google → Choose shopping sheet** and select that same file in Picker. Check the item count, then choose **Use this shopping sheet**. Each person needs both the Drive invitation and permission for this app to use the file. Use only one tab for the app.
4. To include the display, the owner can paste **Shopping sheet link** while [connecting Drive on the phone](#authorize-the-display-on-a-phone). Alternatively, connect the owner’s Drive on Windows and choose **Settings → Phones → Family lists → Link shopping sheet → Merge groceries**. The two lists and their histories will combine. Save a backup first if you want a separate local copy.

Leave the sheet tabs and rows alone. Make changes in the app. Damaged, rearranged or missing history pauses sync. Keep the local copies and use Drive’s version history to restore the original file before retrying. A change made at the store can take several seconds to appear. **Synced** means the phone has confirmed its changes with Google. A sleeping display catches up when running again.

## Share a personal week

1. On Windows connect the owner’s Drive. Choose **Settings → Phones → Family lists → Share a personal week**. Pick one person and decide whether to **Include meal names and times**. Choose **Create private sheet**.
2. Match the code beside their name to the **Family Calendar · My day** file in Drive. Keep general access **Restricted** and leave sharing by editors off. Invite only that person as an editor. The display stops publishing if the editor changes or the file is shared more broadly. To switch people, stop the old share, remove old access in Drive and create a new sheet.
3. On their phone choose **My day → Choose personal sheet**. Review the week before accepting it. Use the same phone account for shopping and My day. The owner can also use a personal sheet without inviting anyone else.

Windows publishes the selected member’s assigned chores for seven days using the display’s time zone. A checkmark can come back to the display. The phone cannot change assignments or edit the meal plan through this file. Bring the display online to roll the week forward. Recheck very late updates or a task that was reassigned or renamed while the phone was away.

## Authorize the display on a phone

**This needs your own Google project.** Google only accepts a phone sign-in for the display through a Web client registered for your home address. With the included sign-in, sign in on the display itself. A phone with setup access can still [add a calendar by private link](GOOGLE.md#show-a-calendar-without-signing-in).

For [calendar colors only](GOOGLE.md#sync-calendar-colors), select **Use phone** beside the account on the display. Register the exact redirect URI shown there and choose the downloaded Web client JSON on the PC if prompted. The single-use QR code starts a separate sign-in without pairing or setup access.

For sharing events, photos or lists, use the **paired Companion**, with the PC awake. It works independently of Family lists. An administrator still approves pairing and setup access at the display. The person signing in then picks the Google account, grants consent and chooses what to share on their own phone.

1. In **Settings → Phones → Phone companion**, authorize a trusted phone for ten minutes with **Allow setup**. Enable **Allow connecting the owner’s Drive** only for the household owner. Google Photos requires photo permission. Close Windows dialogs. Keep private sharing on.
2. On that phone open **Household setup** and choose **Connect calendars on this phone**, **Connect Drive on this phone**, or **Connect Google Photos on this phone**. Enable the relevant Google API in the same project. For photos use the Photos Picker API. See the [Google instructions](GOOGLE.md) for desktop sign-in and API choices.
3. The first time, create a separate **Web application** client for the display’s [server-side Google flow](https://developers.google.com/identity/protocols/oauth2/web-server). Register the exact **Authorized redirect URI** shown on the phone. Tap **Copy redirect URI** on the phone. This address ends in `:8748/google-return`. If copying is blocked, select the address directly. Download that Web client’s JSON on the trusted phone and select **Web client file**. This private file goes to Windows over private HTTPS. It contains a secret. Keep the original secure and remove unnecessary copies from downloads and synced folders. Never upload it to a static site. A Desktop client file is for the Windows sign-in path only.
4. Tap **Continue to Google**, sign in and return to the same browser. Review and accept the sharing choice. If the timer expires, renew setup and start again. For a phone-managed connection, use the same route to reconnect.

For calendars, check only the calendars you want to show. Phone setup grants read access and leaves editing off. For Drive, review the owner’s account and the optional shopping sheet link before connecting. For Google Photos, pick only the pictures you want, return to the Companion, review the count and finish the import. Google Photos sign-in ends after that selection. No ongoing camera-roll access is needed.

## Changing the home address

Switching to this preview from a different address or replacing a home address creates a separate browser site. If possible, sync pending edits on every device first and keep the old app until you have checked the new one. Regular certificate renewals keep the same address.

1. For the paired Companion, pair again on home Wi-Fi. For Google setup on a phone, register the exact new **Authorized redirect URI** ending in `:8748/google-return` on the same server Web client. Re-download its JSON if you are prompted for a client file.
2. For Family lists installed from Windows, reopen the installer and add the new site to the home screen. Update the browser client’s authorized origin ending in `:8749` and the Picker key’s website rule ending in `:8749/*`. Use the copy buttons on the new site. If you use a separate static site and its address did not change, keep using it.
3. Sign in with the original account, pick the existing sheets and confirm the latest items. Wait for **Available offline**. Remove obsolete bookmarks and Google addresses once you have checked each device. Replacing the home address does not change Google file access.

## Pause, disconnect or recover

- **Offline or signed out** — Keep pending edits on the phone. Reconnect and sign in with the original account. Do not clear storage, switch origins or remove the home screen app while edits are pending. Browser eviction can remove an unsent change.
- **Paused** — Check the Google project, named editor access, file history and authorized origin. If you lose access to a single file, other authorized files can still sync. Open the app in the foreground. Use **Sync now** to reread the entire file. Automatic checks slow down on failures.
- **End Google session** stops this app’s access on the phone. Already submitted changes may still arrive. The local list remains available. **Forget shopping list** and **Forget personal sheet** remove their respective local copies. Clearing either can discard unsent changes.
- **Unlink on Windows** stops that connection. **Revoke a pairing** to stop direct access to the display. **Remove access in Drive** to stop a person using a particular file. These actions are independent. Copies already downloaded and file history can remain. See the [privacy notice](PRIVACY.md).

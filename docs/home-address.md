# Family Calendar 0.5 · Set up a phone on home Wi-Fi

This extends [the Companion](companion.md), [independent lists](companion-next.md) and [issue 9](https://github.com/malacon/family-calendar/issues/9). [Decision 0012](adr/0012-use-a-home-address-for-local-pairing.md) records the trade-off. The [illustrated guide](../app/SETUP.md) and [phone instructions](../app/COMPANION.md) serve household members.

## What a household can do

One Windows display can give a browser on the same home network a secure address. The owner can start from Demo before entering names, or pair a browser with an existing household. A friend setting up their own display gets their own address and credentials. No network account, phone software, public tunnel, domain purchase or paid backend is part of this path.

| Need | From home | With the display off or the phone away |
| --- | --- | --- |
| Set up a household, send a cookbook page or change display preferences | Use the Companion with the relevant approval. | Wait until the phone can reach the display again. |
| See the household list, meals and assigned chores | Pair the Companion. Approve event titles and photos separately. | Cached groceries and previously loaded chores can queue edits. Events stay out of the cache. |
| Shop together with live changes | Save Family lists and choose the same shopping sheet in Google. | Each browser talks to Google directly. The display catches up when it returns. |
| Take a personal week | Choose an individual sheet in Family lists. | The last published plan stays available. Checkmarks can travel through Google. |
| Avoid external registration | Enter the household on Windows. Scan the text shopping code. | Take the copied text with you. Changes stay in that copy. |

## Address lifecycle

1. **Off.** Starting Family Calendar, viewing the pairing help or scanning a shopping copy requires no registration. A stopped display opens no home listener. The optional administrator PIN protects access to Settings.
2. **Choose.** Identify an active Wi-Fi or Ethernet interface with a Windows Private profile, a private IPv4 address and a private gateway. Show the label and IP. If several connections qualify, require an explicit choice. Changing it clears consent. Never change Windows network categories, firewall settings, trusted certificates or the router.
3. **Review.** Show the [provider terms](https://lancert.dev/terms), [privacy details](https://lancert.dev/privacy) and certificate subscriber agreement. Inform the owner that the random name and local IP are public, that certificate records may persist and that the services need internet. Registration starts only after an unchecked agreement is accepted on the display.
4. **Reserve.** Recheck the chosen connection. Register one local address with Lancert over HTTPS. Save the returned credential and ACME account protected for the current Windows user before attempting issuance. Only public display fields reach the dashboard view. Stopping during registration lets that request finish so the owner can withdraw a successful registration.
5. **Issue.** Check the exact agreement offered by the certificate authority. Verify control through [DNS-01](https://letsencrypt.org/docs/challenge-types/). Check the certificate chain, name, dates and local key. Failure or cancellation leaves the saved name available to retry or remove. A changed agreement requires a revised review screen.
6. **Open.** Confirm DNS resolves only to the selected address. Bind only that address for one site. Reject other subnets and unexpected site names. Leave occupied ports alone. Never fall back to plaintext on the network. Verify the connection again before showing a QR code.
7. **Maintain.** Recheck the Windows network profile, adapter, address and subnet every two seconds while active. Close access when the connection no longer matches, Windows sleeps, the display closes or the sharing process ends. A Windows job ties the helper to its parent. A remembered pairing can reconnect after the owner starts sharing again.
8. **Renew.** In the last third of the certificate lifetime, automatically attempt renewal while serving a site. Keep the existing certificate usable while valid. Delay another automatic attempt by twelve hours after failure, including after a restart. Allow a manual retry. Replace the live certificate without losing an open invitation. Refuse expired certificates.
9. **Withdraw.** Stopping access keeps the reservation. Removing the address requires a separate confirmation and provider acknowledgment. Forget the local file and pairings after confirmation. Retry an interrupted withdrawal with the same credential. Household files, Google grants, cached copies, DNS caches and public logs have independent lifetimes.

## Keep the two websites separate

- The Companion on port 8748 serves a fixed set of assets, bounded household requests and the one-use Google return. Scanning the address grants no access. Compare six digits before approval. Keep the two-minute pairing window and separate ten-minute setup permission. No local Windows bridge, arbitrary files, backup tools or stored Google credentials reach the browser.
- The Family lists installer on 8749 serves fixed assets and, only by choice, two public browser settings. It closes after ten minutes or when dismissed. The installed app needs its own Google authorization. Ending the installer leaves an existing Companion session intact.
- The Windows process and its packaged helper exchange credentials over private pipes. Each HTTPS listener forwards only permitted requests to its own loopback endpoint, authenticated with a per-launch secret. Home credentials stay in a Windows-protected file separate from household data, Drive and exports.
- A new address changes both browser origins. Finish syncing on each old site before switching. Follow [the migration steps](../app/CLOUD.md#changing-the-home-address) for the redirect URI, browser origin and Picker key rule. Keep the same sheets. A routine certificate renewal preserves both origins.

## Checks on real devices

Use a willing household on its trusted Private network. These checks involve real consent and public DNS metadata. The automated [test notes](../app/TESTING.md) describe what can be verified in isolation.

1. Review the public records and provider policies. Reserve the display’s local IP in the router if practical. Let the owner approve registration. Confirm the actual DNS and certificate on the display and phone without bypassing warnings. If Windows asks, allow private networks only.
2. Pair from Safari on an iPhone and Chrome on Android. Include one wired Windows display if available. Deny one mismatched request. Verify a remembered browser and revoke it. Try a genuine cookbook page and a separate slideshow photo. Stop sharing and confirm direct access ends.
3. Check Google accepts the actual Web client redirect, browser origin and Picker restrictions. Use consenting test accounts with one shared shopping sheet. Verify the exact account and file displayed. Do not claim domain ownership for a provider’s parent domain.
4. Save Family lists to the home screen and wait for offline readiness. Close the installation site and let Windows sleep. Take one phone off home Wi-Fi. Edit on both phones, include an offline interval, then reconnect and confirm the display reconciles once. Verify the paired Companion waits for home Wi-Fi.
5. Check restart, certificate renewal and a blocked DNS answer without weakening network protections. If retiring the test address, finish pending changes and verify withdrawal. Do not expect public logs to disappear.

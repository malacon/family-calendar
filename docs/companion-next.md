# Family Calendar 0.4 preview

The [0.5 home address specification](home-address.md) updates how a browser reaches the display. The independent Google sync, permissions and offline features below continue to apply.

## Who it serves

A household owner sets up one Windows display. Family members use their own devices. Someone in a store can shop with another person even if the display is off. A cook can turn a printed page or handwriting into an editable recipe. Someone with wet hands can ask the display a question or confirm a single purchase. Core local use remains independent of accounts and extra downloads.

This extends [the companion specification](companion.md) and [issue 9](https://github.com/malacon/family-calendar/issues/9). [Issue 1](https://github.com/malacon/family-calendar/issues/1) defines offline voice. Craig brought these items into scope after the 0.3 preview. Keep the working local paths. Use disposable profiles and fictional shopping, cookbook and speech samples. No service deployment, household upload, live consent or microphone capture during automated testing.

## What to prove first

- Two phone browsers use distinct accounts and one household file. Shut the Windows listener down. Add on one, change the quantity on the other, check off offline, reload, lose an acknowledgment, reconnect both, then bring Windows back. Each device must see the same purchases. Simulated Google responses test integration and recovery. Live Picker grants, quotas, consent renewal, mobile storage and cellular switching need account-owner trials.
- Follow the separate phone and Windows setup paths through account choice and limited sharing. Never use the owner's refresh token as a member's credential. A revoked permission, an unreadable history or a different household stops transfer. Changes made offline remain available.
- Photograph printed and handwritten pages, compare with the original, correct a fraction and the directions, then save. Keep interpretation and meal ideas reviewable. Reject malformed results. Check canceled requests and service outages without changing saved records. Test with synthetic pages. A result on a rendered sample cannot establish accuracy on family handwriting.
- Send prerecorded commands through native Whisper on the Fujitsu. Exercise confirmed changes and failure paths through the existing Windows interface. Check restart, time boundaries, editors and Demo isolation. Record false actions, time and memory. Room acoustics, live capture and distance need a separate test.

## Storage decision

[Decision 0008](adr/0008-reconcile-changes-instead-of-replacing-household-files.md) still applies. A member's `drive.file` grant gives no dependable promise of access to future files another account writes in a folder. Use a single, explicitly selected Google spreadsheet in Drive as an additional transport. Append raw change records. Avoid read-modify-write of a shared Markdown file. The existing owner's separate Drive folder and Markdown remain an optional archive. Only the grocery list and its history belong in the shopping sheet. A personal week is a separate opt-in share with its own file and recipient. Sharing the file also shares prior activity, including removed purchases. Invite only trusted editors.

[Decision 0007](adr/0007-pair-a-companion-without-sharing-the-windows-host.md) keeps the privileged display and its protected grants separate from browsers. A Google connection in a personal browser is independent of a Windows pairing. A cloud shopper must not gain access to preferences, photos, calendars, pairings or local files just by being invited to groceries. The private connection remains useful for actions on the display itself.

Google documents [per-file grants](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Picker](https://developers.google.com/workspace/drive/picker/guides/overview), [appending rows](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append), [quotas](https://developers.google.com/workspace/sheets/api/limits) and [short-lived browser access](https://developers.google.com/identity/oauth2/web/guides/use-token-model).

## Choose the right connection

| Capability | Permission and path | Works with Windows asleep |
| --- | --- | --- |
| Standalone Windows household | Local save on one PC | Local state resumes on wake |
| Shopping copy | QR text copied to another device | Fixed copy only |
| Paired Companion | Revocable pairing through a private HTTPS listener | Cached groceries and pending changes wait for the display |
| Family lists shopping | Each person’s own per-file Google grant for the same shopping sheet | Yes, including two-way changes through Google |
| Family lists personal week | One separately restricted sheet for that person | Seven published days, offline checkmarks and phone-to-phone updates. New plans and household acknowledgments wait for Windows |
| Phone setup for calendar, photos and owner Drive | Temporary grant to a paired device, with separate owner and photo permissions | No |
| Recipe recognition | Printed reader on the current device or optional Windows model | The phone loads the print reader from the paired display. Local AI also runs on that display |
| Voice | Local opt-in on the active Windows profile | No |

[Decision 0010](adr/0010-share-separate-lists-without-delegating-the-display.md) separates these permissions. Changing one must never create another. Pairing, Google permissions and file sharing are revoked separately. Sharing a phone or Windows login is equivalent to granting access to its saved local copies.

## Install and reconcile

1. Ship the independent browser app with Windows and as a static ZIP. Serve the fixed asset list for up to ten minutes over a separate private origin. Never expose the dashboard, the Companion API or a user directory through this origin. End service on close or timeout. Do not replace a pre-existing service. A household with a trusted dedicated HTTPS site may use only the static ZIP. No public service is provisioned. To avoid entering project settings on each phone, let the display or a temporary owner-authorized phone prepare the public Web client ID and restricted Picker key. Store only these two values locally outside household backups. Serve them only when selected on the display for this installation, behind the same private route. Do not embed them in QR codes or the release. No phone inherits an account or a file invitation.
2. Cache the application shell once. Store change records in browser storage and reserve a single writer per origin. An offline reload must never depend on downloading a Google library. A fresh browser session renews the short-lived grant by user action. Bind unsent edits to both file and account. Refuse a different account. Stop outstanding work on sign-out and keep the local copy unless the person confirms removal.
3. Invite named editors to one shopping sheet. The owner alone links Windows. All writers read and validate earlier rows, append missing changes in bounded batches and read back the confirmed sequence. Detect a deleted or edited prefix before merging. Repeated delivery has the original effect. Independent quantity and checkbox changes survive. A removal ends that purchase. An unreadable file, quota failure or lack of permission preserves local work. “Synced” is specific to the currently connected destination.
4. For a personal week, the display creates a new file per member. Keep owner control of invitations. Only one named editor can join. Do not follow a change of editor. Publish seven local days, the household time zone and optional meal titles and times. Derive a different opaque task identifier per assignment and file. The display applies only valid, due checkmarks for that person. Ignore future days, changes older than seven days, a changed assignment or a stale override of a newer completion. Commit the receipt and the accepted work in the same household save. Keep plans authoritative on Windows.
5. Poll visible phones about every 7.5 seconds. Windows checks the shopping sheet about every eight seconds. Check personal files in turn about every nine seconds or longer for multiple people. The browser checks permissions every poll. An unchanged [Drive version](https://developers.google.com/workspace/drive/api/reference/rest/v3/files) can save a repeat download for up to one minute. Always read on resume, manual refresh and before writes. Never use the version as a substitute for validating the journal. A file-specific access failure pauses that file if the same account is still authorized. Slow down on errors. These are targets for active connected clients. Background suspension, provider limits, open editors, latency and reconnects can extend the interval.

The first transport uses a single column of RAW JSON records, one per change, with a versioned header. The shopping limit is 40,000 rows including the header. A personal file has a 40,000-character plan cell and at most 16,000 check rows including its header. The old private Drive archive uses separate device history files and readable Markdown. A new provider must be able to retain the identity and order rules without gaining the rest of the household.

## Phone authorization

Reuse Google’s supported Web server flow with the exact private return address, state, a one-use browser cookie and PKCE. Keep a Desktop client for the existing desktop path and a separate browser client for Family lists. The trusted setup phone may supply the display Web application JSON over private HTTPS. Only Windows keeps long-lived credentials. Setup ending, browser mismatch or revocation invalidates an unfinished acceptance. The calendar owner chooses sources, initially read-only. Owner Drive sharing requires explicit administrator permission and a review of the proposed history transfer. Photos require permission and a one-time Google Photos Picker selection followed by confirmation. An interruption must leave the previous album intact.

## Recipe drafts and meal ideas

Use [decision 0011](adr/0011-keep-capture-and-inference-on-the-display.md). Preserve camera originals on the capturing device when requested. Send a cleaned display copy to Windows for interpretation. Keep manually reviewed text and the original page visible in the editing workflow. Do not invent corrections to uncertain quantities. Require explicit comparison of AI measurements and directions. Editing the draft invalidates that confirmation. Never append a second recipe when a transfer acknowledgment is lost.

Rank a bounded shortlist of saved recipes by requested terms, ratings and recent use. Matching ingredient words can help find an otherwise overlooked dish. Omit private notes, book pages and entire ingredient lists from the model request. Interpret only a valid index into those saved recipes. A suggestion must never schedule a meal. The family chooses servings per dish, leftovers and the shopping range through [the usual planning rules](adr/0009-count-ingredients-when-a-dish-is-prepared.md).

## Speech and failure handling

Follow [issue 1](https://github.com/malacon/family-calendar/issues/1). The active Dashboard handles dates, a dinner answer, remaining chores, a proposed grocery addition or a proposed chore completion. Never switch out of an editor to act. Confirm writes by touch or speech within the active request, then revalidate the target and save. Silence, ambiguity, cancellation, timeout, context switches and failed saves cannot acknowledge an action. Wake listening is a separate session-only choice. No background speech service or transcript archive.

See the [Fujitsu sample method](../app/tests/voice/README.md), [setup instructions](../app/CLOUD.md), [model setup](../app/OFFLINE.md) and [release checks](../app/TESTING.md). Phone-specific sign-in, Drive grants, real photos, nearby and distant speech, and an interrupted private network require trials with consenting owners before making reliability claims.

## Boundaries for this preview

One Windows display per household. No shared Drive export of all household data, automatic photo-library access, remote setup over Google, public household site, notifications, subscription management, pantry inventory, remote speech, automatic grocery purchases or automatic AI edits. Deferred possibilities include another provider, a new owner handoff, a history rollover tool, and an explicitly consented external recipe provider. Continue to offer independent local backups, the basic QR shopping copy and manual entry.

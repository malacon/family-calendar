# Warm Modern family dashboard

Open **Family Calendar** from the Windows desktop or Start menu. For installation, see the [Windows guide](app/README.md). For the first connection, follow [Google setup](app/GOOGLE.md). The application lives in `app/`. Preserve [family-wall.html](family-wall.html) as the approved visual reference.

## Target

The Fujitsu LIFEBOOK T937 is the landscape countertop display and development PC. Open full screen by default, allow the family to opt out, and leave the ordinary Windows desktop available with F11 or Esc. The family can make the PC a [dedicated display](docs/adr/0017-turn-a-pc-into-a-dedicated-display-reversibly.md), which changes its startup and sleep settings until they turn it off. Windows sign-in stays with the owner.

## What the household can do

- Use Home, Calendar, Lists, Meals, Family and Photos. Keep the cream and terracotta palette, illustrated next-meal card, month grid, timed weekly columns, split agenda and expandable wall view. The 13.3-inch screen needs generous touch targets.
- Sign in with several Google accounts and choose personal or shared calendars. New appointments and edits go directly to Google Calendar. Each calendar can be view-only. A [private calendar link](app/GOOGLE.md#show-a-calendar-without-signing-in) shows an iCloud, Outlook or Google calendar without a sign-in. A complete offline copy remains readable through a temporary outage. Earlier PC-only events and the separate Demo calendar are view-only.
- Identify who an event is for independently of the calendar that holds it. A clear name in the title takes priority over the calendar default. Correct a display label without sending invitations or moving a Google appointment.
- Keep household chores, lists, meal plans, recipes and cookbook pages on this PC. Read pages locally or [confirm a single page for ChatGPT or Claude](app/OFFLINE.md#read-a-page-with-chatgpt-or-claude). Send reviewed ingredients to groceries. Back up the household separately from connected accounts.
- Choose pictures from Google Photos or local files for offline slideshows. Select again for new Google pictures. The frame opens after two idle minutes by default, waits for editors to close and consumes the first tap when returning to the dashboard.

## Companion preview

Choose how to [use a phone](app/COMPANION.md). The QR shopping copy works without a network. The paired Companion reaches a running display on home Wi-Fi for setup, chores, recipe photos and changes. The [0.5 home address](docs/home-address.md) needs a browser on the phone and one-time approval on the display. Its random name and the PC’s local IP are published in DNS. [Family lists](app/CLOUD.md) can sync groceries and a personal week through Google while Windows sleeps. Each path has its own permissions.

The [0.4 specification](docs/companion-next.md) covers the new paths, phone consent and [optional offline models](app/OFFLINE.md) for recipe pages, meal ideas and voice. These extend the [0.3 milestone](docs/companion.md). The dashboard still works without any model, phone or account.

## Acceptance on the display

Use the [Windows checks](app/TESTING.md) for sample accounts, offline recovery and launch behavior. Verify live Google consent, changes from a second device and the photo selection with the account owners. Confirm physical touch, touch keyboard behavior, Wi-Fi recovery and the screen's wake behavior on the Fujitsu.

## Later work

- Verify [offline voice](https://github.com/malacon/family-calendar/issues/1) with consenting speakers, actual microphone controls and kitchen noise. The Fujitsu benchmark uses non-private recordings. Review difficult handwriting against the original page before relying on any measurement.
- [Choose and schedule photo galleries](https://github.com/malacon/family-calendar/issues/10) from the Photo album. Play any gallery on demand or set an everyday default, switch to Nighttime across midnight and show Christmas on a single date or throughout a chosen date range. Let the family choose which gallery takes priority when schedules overlap.
- Evaluate automatic photo updates if Google grants access for ambient displays. Keep the current selection process available for households that prefer it.
- Verify the companion with physical phones, live Google consent and separately owned Drive accounts before relying on sync while the display sleeps.
- Finish [Google’s review of the shared sign-in](docs/google-verification.md) and get a [Windows signing certificate](app/RELEASING.md#sign-for-windows), so anyone can set up a display without warnings.

## What the reference does

The HTML is a self-contained visual prototype with embedded stock images and fictional data. Edits reset on reload. Its clock and dates are samples. Photo mode is manual. It has no connected accounts, durable storage, cross-device sync or OCR. Do not enter private data in the mockup.

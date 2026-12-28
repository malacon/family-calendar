<img src="app/assets/icon.svg" width="64" height="64" alt="">

# Family Calendar

A shared Windows dashboard for the kitchen or hallway. See who has practice, what’s for dinner and which chores are still due. Connect several Google calendars, plan meals and turn the display into a photo frame when it’s idle.

**[Set up Family Calendar on Windows](app/SETUP.md)** · [Use your phone](app/SETUP.md#use-a-phone-or-another-computer) · [Connect Google](app/GOOGLE.md) · [Refresh the screenshots](app/screenshots/README.md)

[![Home shows today’s appointments, tonight’s dinner and three chores for the sample Rivera family.](app/screenshots/home.png)](app/screenshots/home.png)

## What’s new in 0.6.3-preview.1

- **[Sync calendar colors](app/GOOGLE.md#sync-calendar-colors).** Match Google calendar colors to the display. Approve each account on the PC or scan a one-time code on home Wi-Fi. Syncing replaces custom colors on matching calendars.
- **[Family lists](app/CLOUD.md#install-family-lists).** If you open the app offline before your first sign-in, reconnect to enable **Continue with Google** without reloading.

### Added in 0.6.2

- **Three meals a day.** See breakfast, lunch and dinner together. Tap **Add** under an empty mealtime to plan it.
- **[Family calendars](app/GOOGLE.md#family-calendars).** Choose a calendar for each person and one for everyone. Manage viewing and editing access on family phones and [move events between calendars](app/GOOGLE.md#move-to-another-calendar).
- **Family colors.** The first two letters of each name help tell people apart.
- **[Automatic updates](app/SETUP.md#keep-it-up-to-date).** Check the current setting or change it in **Settings → Household → Updates**. For a ZIP or shortcut-only copy, run [Setup](https://github.com/malacon/family-calendar/releases/latest/download/FamilyCalendarSetup.exe) once.

### Added in 0.6.1

- **[A display that stays on](app/SETUP.md#make-this-pc-a-dedicated-display).** On a dedicated display that’s plugged in, the power button and a closed lid no longer turn the PC off. A new button opens the Windows page that keeps update restarts out of your day.
- **A smaller download.** The installer shrank from 10.7 MB to 9.1 MB, and the app opens a little faster.

### Added in 0.6.0

- **[One installer](app/SETUP.md#open-the-app).** Run `FamilyCalendarSetup.exe`. It adds the shortcuts and walks you through adding your family and calendars. It needs no administrator password.
- **[Turn a PC into a calendar](app/SETUP.md#make-this-pc-a-dedicated-display).** Choose this during setup or in Settings. The calendar opens when you sign in to Windows, reopens after a crash and keeps the PC from sleeping while plugged in. You can undo it at any time.
- **[Sign in with Google](app/GOOGLE.md#sign-in).** Connecting calendars and shared lists no longer needs your own Google Cloud project. Google hasn’t reviewed the app yet, so [it shows a warning](app/GOOGLE.md#who-can-sign-in).
- **[Private calendar links](app/GOOGLE.md#show-a-calendar-without-signing-in).** Show an iCloud, Outlook or Google calendar without signing in.
- **[Automatic updates](app/SETUP.md#keep-it-up-to-date).** An installed calendar updates itself overnight.

### Added in 0.5.2

- **[A simpler Settings menu](app/SETUP.md#set-the-opening-view).** Everything is in five sections: Household, Display, Phones, Connections, and Backup & demo. Each row shows its current choice, and a dot marks a section that needs attention.
- **[ChatGPT or Claude on your phone](app/OFFLINE.md#read-a-page-with-chatgpt-or-claude).** Any phone allowed to add recipe photos can read a cookbook page with the subscription signed in on the display. Confirm each page on the phone before it’s sent.

[![Settings open to the Display section with the clock, opening view, slideshow and photo choices.](app/screenshots/settings.png)](app/screenshots/settings.png)

### Added in 0.5.1

- **[Read a cookbook photo](app/SETUP.md#read-a-cookbook-photo)** with your ChatGPT or Claude subscription. On Windows, choose **Settings → Connections → Cookbook reader**. You decide which pages to send and review the draft beside the original before saving.
- **[Keep your iPhone pairing](app/COMPANION.md#add-a-home-screen-icon-after-pairing)** when adding the Companion to your Home Screen. On iOS 17.2 or later, wait for **Synced** in the paired Chrome tab, choose **Share → Add to Home Screen → Add** and open the new icon on home Wi-Fi. Keep your existing pairing on Windows.

After updating, close the previous window and reopen the desktop shortcut. Check the version below the list of sections in **Settings**.

## Screenshots

Select any image to see it at full size. These screenshots use a fictional household and the app’s sample photos.

| Month | Week |
| --- | --- |
| [![September calendar with color-coded events and a count of additional appointments on busy days.](app/screenshots/month.png)](app/screenshots/month.png) | [![Seven days of timed events with a color key for each person and everyone.](app/screenshots/week.png)](app/screenshots/week.png) |
| **Family** | **Shared lists** |
| [![Daily chores, completion progress and the next appointment for Alex, Sam and Maya.](app/screenshots/family.png)](app/screenshots/family.png) | [![Groceries grouped by aisle with quantities, checkboxes and a family note.](app/screenshots/lists.png)](app/screenshots/lists.png) |
| **Meals** | **Photos** |
| [![The weekly dinner plan with a recipe for lemon chicken and potatoes.](app/screenshots/meals.png)](app/screenshots/meals.png) | [![A mountain lake in the slideshow with a clock, date and playback controls.](app/screenshots/photos.png)](app/screenshots/photos.png) |
| **Review a cookbook page** | **Check a phone’s access** |
| [![A Summer Soup photo beside an editable draft with a reminder to check the amounts.](app/screenshots/reader-review.png)](app/screenshots/reader-review.png) | [![One remembered phone with Home Screen linked, Permissions and Revoke.](app/screenshots/phone-linked.png)](app/screenshots/phone-linked.png) |

## Get started

1. [Run the installer](app/SETUP.md#open-the-app) and choose whether to make this PC a family calendar.
2. [Add your family](app/SETUP.md#create-your-household) when the app opens. To look around first, close that window and explore **Demo**.
3. Open **Settings → Connections → Google calendars** to [choose which calendars appear](app/SETUP.md#choose-your-calendars). You can keep each one view-only or allow edits where Google permits them.

## Guides

- [Open and use the Windows app](app/README.md)
- [Pair a phone for setup, calendar choices and photos](app/COMPANION.md)
- [Shop together and check off chores while the display sleeps](app/CLOUD.md)
- [Read cookbook pages, suggest meals and use offline voice](app/OFFLINE.md)
- [Review the 0.5 home Wi-Fi setup](docs/home-address.md), [the 0.4 preview design](docs/companion-next.md) or [the original companion specification](docs/companion.md)
- [Connect Google calendars and choose photos](app/GOOGLE.md)
- [Review what stays on this PC](app/PRIVACY.md)
- [Check the Windows test record](app/TESTING.md)

## Working on the project

This project follows [Matt Pocock’s skills](https://github.com/mattpocock/skills), a set of working instructions for coding agents. Start with [AGENTS.md](AGENTS.md), then use these documents:

| Document | What it holds |
| --- | --- |
| [Project brief](START-HERE.md) | What the display does today, how to accept it and what comes later |
| [Glossary](GLOSSARY.md) | The words to use in the app, issues, code and tests |
| [Decision records](docs/adr/) | Why the costly-to-reverse choices were made |
| [Issue tracker](docs/agents/issue-tracker.md) and [triage labels](docs/agents/triage-labels.md) | Where specs and tickets live and how to sort them |
| [Similar open-source dashboards](docs/open-source-dashboards.md) | Projects to compare before building something new |
| [Design reviews and mockups](outputs/README.md) | Dated reviews of earlier versions |

### From an idea to a release

1. **Agree on the idea.** [`grill-with-docs`](.agents/skills/grill-with-docs/SKILL.md) asks questions, then updates the glossary and decision records with the answers.
2. **Write it down.** For work that spans several sessions, [`to-spec`](.agents/skills/to-spec/SKILL.md) creates a spec and [`to-tickets`](.agents/skills/to-tickets/SKILL.md) splits it into GitHub issues. Skip this step for a small change.
3. **Build and review it.** [`implement`](.agents/skills/implement/SKILL.md) works test first and finishes with [`code-review`](.agents/skills/code-review/SKILL.md). Record the Windows checks in [TESTING.md](app/TESTING.md).
4. **Keep the documents current.** Update the guides, this README and the version with the change. [`domain-modeling`](.agents/skills/domain-modeling/SKILL.md) covers new terms and changed decisions.

For anything else, [`ask-matt`](.agents/skills/ask-matt/SKILL.md) suggests which skill to use.

The skills live in [`.agents/skills/`](.agents/skills/) under their [MIT license](.agents/skills/LICENSE). To restore the versions in [the lockfile](skills-lock.json), run `pnpm dlx skills@1.12.1 install -a codex --frozen-lockfile` at the repository root.

Created in [T3 Code](https://t3.codes).

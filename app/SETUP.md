# Set up Family Calendar on Windows

[See the dashboard](../README.md#screenshots) · [Google setup](GOOGLE.md) · [Privacy](PRIVACY.md)

Start with Demo to try the display. You can set up chores, lists, meals and local photos before connecting Google. The examples below use a fictional household and a simulated Google account.

## Open the app

Use a landscape Windows PC with x64 Windows, .NET Framework 4.8 and the Microsoft Edge WebView2 Runtime.

- **Already installed?** Open **Family Calendar** from the desktop or Start menu.
- **Have the Windows app ZIP?** Extract `Family-Calendar-Windows-x64.zip` and open **Family Calendar.exe** in the extracted folder.
- **Starting with the GitHub source?** Install Node.js 24 and pnpm 11, then run these commands in PowerShell from the repository root. The first build needs internet access.

```powershell
Set-Location app
pnpm install --frozen-lockfile
pnpm build:windows
pnpm install:windows
```

Open the new **Family Calendar** shortcut. You can also copy the portable ZIP from `app/release` to another PC. See the [build instructions](README.md#for-development) for testing and installation details.

## Create your household

On **Home**, tap **Demo** beside the clock, then **Use my household**. Enter a household name and add one person at a time. Tap **Create household**. To move an existing household from another PC, choose **Restore a household backup** on this screen instead.

![The household form filled in for Alex, Sam and Maya, with Add person and Create household controls.](screenshots/household.png)

To change a name or color later, go to **Family → Family members**. Initials on the color swatches show which colors are in use.

## Choose your calendars

**Signing in and showing a calendar are separate steps.** From Home, open the gear in the upper right and choose **Google calendars**.

1. On a new PC, tap **Google setup**. Follow the [one-time Google instructions](GOOGLE.md#one-time-setup-for-this-pc) to create a Desktop app client. If the project is in Testing, add each account that will sign in to the test users. Keep the downloaded JSON private.
2. Tap **Choose client file** and select that JSON. If the display already has a client, start with **Connect a Google account**. Clear **Request editing access** first if the account should be view-only.
3. Finish signing in through your browser and return to Family Calendar. Tap **Add** beside a calendar you want to see. Leave the others alone.

| First time on this PC | After sign-in |
| --- | --- |
| [![Google calendars with Choose client file and Google setup.](screenshots/google-setup.png)](screenshots/google-setup.png) | [![The signed-in account lists two calendars with an Add button beside each.](screenshots/calendar-list.png)](screenshots/calendar-list.png) |

4. Under **Show events for**, choose one or more people or **Everyone**. Turn on **Allow edits on this display** only if everyone using the display should be able to change that Google calendar. Tap **Show calendar**.
5. Repeat for each calendar or connect another account. **Manage** lets you change an existing choice. Return to **Calendar** and open a date with a known event to check the result.

![Alex’s calendar with Sam and Maya selected under Show events for, and the Show calendar button.](screenshots/calendar-people.png)

The people you choose are the calendar default. A name in an event title can take priority. Open an appointment and tap **Show for** to override the label on this display. A label change sends no invitations. [How labels work](GOOGLE.md#who-an-appointment-is-for)

## Set the opening view

Open **Home → Settings → Wall display**. Pick Home, Month, Week or Agenda. To start like the example below, choose **Calendar · Week**, check **Open in full screen** and tap **Save**. Close and reopen the app to see your starting view. **F11** toggles full screen for the current window.

![Wall display configured to open the weekly calendar in full screen with the menu visible.](screenshots/wall-display.png)

- **Photos** — Add pictures under **Settings → Photo album**. Choose the idle delay under **Display & time**. Tap the idle slideshow once to return.
- **Weather** — Choose a city or ZIP code under **Settings → Weather location**. [Weather and alerts](README.md#weather)
- **Help** — Open **Settings → Quick guide** or press **F1**.

## Try two everyday tasks

| Give someone a chore for one week | Change a recurring appointment |
| --- | --- |
| Open **Family → Chore**. Choose a person and set **Repeat** to **Whole week**. Check the dates, choose whether to pin it to Home and tap **Add chore**. Each day starts unchecked. The chore stops after the seventh day. | Open a repeating event on an editable Google calendar. Choose **Edit series**, set the pattern and ending, then choose **Save series → Update series**. This can change past and future dates. Use **Edit occurrence** for just one date. |
| [![Sam is assigned to water the garden for seven days, starting next week.](screenshots/whole-week.png)](screenshots/whole-week.png) | [![The series editor shows a piano lesson every Tuesday that ends after twelve occurrences.](screenshots/edit-series.png)](screenshots/edit-series.png) |

See the [Windows guide](README.md) for backups, updates and the rest of the controls.

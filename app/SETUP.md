# Set up Family Calendar on Windows

[See the dashboard](../README.md#screenshots) · [Google setup](GOOGLE.md) · [Privacy](PRIVACY.md)

Start with Demo to try the display. You can set up chores, lists, meals and local photos before connecting Google. The examples below use a fictional household and a simulated Google account.

## Open the app

Use a landscape Windows PC with x64 Windows, .NET Framework 4.8 and the Microsoft Edge WebView2 Runtime.

**Already have a household?** Before opening the preview, choose **Settings → Backup & recovery → Save backup** in the existing version and keep the file private. Finish edits and close the old window. Builds under the same Windows account use the same household files. An older app may reject new fields.

- **Have the installer?** Run `FamilyCalendarSetup.exe`. Choose **Make this PC a family calendar** or **Just install the app**, then follow the steps on screen. The preview may not be signed yet, so Windows may show **Windows protected your PC**. If you got the file from someone you trust, choose **More info → Run anyway**.
- **Already installed?** Open **Family Calendar** from the desktop or Start menu. It [updates itself](#keep-it-up-to-date) from then on.
- **Have the Windows app ZIP?** Extract `Family-Calendar-Windows-x64.zip`. Open **Start here.html** for the offline guides for phone setup, Family lists, recipes, voice, Google and privacy. Open **Family Calendar.exe** to start the app.
- **Starting with the GitHub source?** Install Node.js 24 and pnpm 11, then run these commands in PowerShell from the repository root. The first build needs internet access.

```powershell
Set-Location app
pnpm install --frozen-lockfile
pnpm build:windows
pnpm install:windows
```

Open the new **Family Calendar** shortcut. You can also copy the portable ZIP from `app/release` to another PC. See the [build instructions](README.md#for-development) for testing and installation details.

## Make this PC a dedicated display

Choose **Make this PC a family calendar** in the installer. You can also turn it on later under **Settings → Household → Dedicated display**. The calendar then:

- opens in full screen when you sign in to Windows
- reopens after a crash
- keeps the PC from sleeping while plugged in
- stays on while plugged in if someone presses the power button or closes the lid

New households start with the screen on from 7 AM to 9 PM. Change this under **Settings → Display → Awake hours**. Outside those hours, Windows turns the screen off as usual.

**Turn the PC off.** Use **Start → Power → Shut down**. Holding the power button down still forces the PC off, so save that for emergencies.

**Set active hours.** Windows restarts for updates outside its active hours, and nobody sees the calendar until someone signs in again. In **Settings → Household → Dedicated display**, choose **Set active hours in Windows** and cover the hours you use the calendar. Windows may ask for an administrator.

**Undo it.** Choose **Settings → Household → Dedicated display → Return this PC to normal**. Uninstalling the app does this too. Both put back the sleep, power button and lid settings the PC had before. If you’ve changed them in Windows since, your change stays.

**Already using 0.6.0?** A dedicated display keeps its current power button and lid settings after the update. To change them, choose **Return this PC to normal**, then turn the display on again.

**After a power cut.** Windows still asks for your PIN or password before the calendar opens. Family Calendar never stores or changes your Windows password. If the PC only shows the calendar, you can set up a separate standard Windows account for it, without email or saved passwords.

**Uninstall.** Use **Windows Settings → Apps → Installed apps → Family Calendar**. Your household stays on the PC. To erase it, delete `%LOCALAPPDATA%\Family Calendar`.

## Keep it up to date

An installed calendar looks for a new version once a day. It installs between 2 and 5 AM, after ten minutes without use, then opens again. If the PC is off at night, the update waits two days and then uses any quiet moment. It never closes an open form. Phone sharing resumes for paired devices.

In **Settings → Household → Updates**, **Update automatically** starts on. Turn it off to choose when to update. For an immediate update, choose **Check for updates**, then **Update now** when a new version is ready.

If that screen says the copy can’t update itself, it came from the ZIP or a shortcut-only installation. Run [FamilyCalendarSetup.exe](https://github.com/malacon/family-calendar/releases/latest/download/FamilyCalendarSetup.exe) once and open the new shortcut. Setup keeps your household and settings.

## Create your household

After the installer finishes, the app asks for your household name and each person. Next, connect Google calendars, set awake hours and add a weather location, or skip any of these. If you close this window early, it returns the next time you open the app.

Prefer to type on another device? Choose **Demo → Use my household → Set up on a phone** before typing any names. Follow [Use a phone or another computer](#use-a-phone-or-another-computer) below.

On **Home**, tap **Demo** beside the clock, then **Use my household**. Enter a household name and add one person at a time. Tap **Create household**. To move an existing household from another PC, choose **Restore a household backup** on this screen instead.

![The household form filled in for Alex, Sam and Maya, with Add person and Create household controls.](screenshots/household.png)

To change a name or color later, go to **Family → Family members**. Initials on the color swatches show which colors are in use.

In **Meals**, check the date beside **Breakfast**, **Lunch** and **Dinner**. Tap **Add** under an empty mealtime, choose a recipe or name a quick meal, then tap **Plan meal**. Repeat for the other meals that day. To edit a saved meal, tap its name and choose **Change meal**. Use **Add dish** for a side served with that meal.

New households start with one serving per person. To change the default, or to set one after upgrading, open **Settings → Household → Name & servings**. Leave it blank to start from the recipe’s yield. You can change servings for a single dish when planning a meal.

## Use a phone or another computer

For a quick copy of the shopping list, tap the phone icon beside **Groceries** in **Lists**. Scan each code and copy the text to your notes. This works without a network.

To shop together with Windows asleep, [install Family lists](CLOUD.md). It connects directly to Google. A personal week can also share assigned chores and optional meal names with one person. Check for **Available offline** before you leave home.

| [Shared shopping sheet](CLOUD.md#share-one-shopping-sheet) | [Personal week](CLOUD.md#share-a-personal-week) |
| --- | --- |
| [![Three items left to buy, lemons in the cart and groceries available offline.](screenshots/phone-lists.png)](screenshots/phone-lists.png) | [![My day with chores and a dinner time for one person.](screenshots/phone-day.png)](screenshots/phone-day.png) |

For direct access to the display, join your home Wi-Fi. On Windows choose **Settings → Phones → Phone companion → Start sharing**. The display needs a Private network profile on a trusted connection. Review the optional [home address](COMPANION.md#what-happens-to-the-address) before continuing. A random name and the PC’s local IP appear in public DNS. Scan the code in a browser on the same home network and compare all six digits before approving.

![Phone companion on Windows with the Start sharing and How to connect controls.](screenshots/phone-companion.png)

Choose **Start sharing**. If the display has multiple connections, select your home network. Read the terms and review the local IP before continuing.

![Review a fictional Wi-Fi address, DNS visibility, the certificate agreement and the unchecked consent box.](screenshots/phone-address.png)

If you agree, choose **Create address and share**. When Windows asks about network access, allow private networks only. Scan the display’s code with your phone camera. Give the browser a name, request pairing and compare the six digits on both screens. On the display, approve only a matching request. Turn on photo permission if you want to send cookbook or album pictures.

While connected, open **My day** on the paired phone. Choose anyone under **Chores for** to see today’s chores and completion status. Tap **Add chore**, check **Assigned to**, the date and repeat options, then tap **Save chore**. Only the paired person’s checkmarks are editable. [More about assigning chores](COMPANION.md#assign-a-chore-from-a-paired-phone).

On iPhone with iOS 17.2 or later, wait for **Synced** in the paired Chrome tab. Choose **Share → Add to Home Screen → Add** and open the new icon right away on home Wi-Fi while Windows is sharing. If an older icon asks to pair, keep your Windows pairing and [add a new icon from the paired browser](COMPANION.md#add-a-home-screen-icon-after-pairing). Sync any pending edits before removing an old icon.

On Windows, check **Settings → Phones → Paired devices**. Look for **Home Screen linked** under the original phone. **Revoke** removes access for the browser and its linked icons together.

[![One remembered Kitchen phone with Home Screen linked. The link remains visible when sharing is off.](screenshots/phone-linked.png)](screenshots/phone-linked.png)

| Enter names on the phone | Shop with the family | Capture a cookbook page |
| --- | --- | --- |
| [![The Rivera household with three people, colors, nicknames and display preferences.](screenshots/phone-household.png)](screenshots/phone-household.png) | [![Shopping shows four purchases left, apples in the cart and an offline copy ready.](screenshots/phone-shopping.png)](screenshots/phone-shopping.png) | [![A sample soup recipe with two choices for reading the page and a link to save the original.](screenshots/phone-cookbook.png)](screenshots/phone-cookbook.png) |

The first phone can create the household. Existing households open to Shopping. Allow temporary setup access on Windows when you want to edit people or display preferences again. Wait for **Synced** and **Available offline** before heading to the store. This paired view updates while the PC is awake and sharing. With approved setup access you can [sign in to Google on the phone](CLOUD.md#authorize-the-display-on-a-phone) and choose what to share.

## Read a cookbook photo

Printed text and [local AI](OFFLINE.md#read-a-cookbook-page-or-handwritten-card) work without a subscription. Online reading starts off. Try the [sample recipe](COMPANION.md#try-one-page-before-sharing-family-photos) before using a personal photo.

1. In your Windows household, open **Settings → Connections → Cookbook reader**. [Connect ChatGPT or Claude](OFFLINE.md#read-a-page-with-chatgpt-or-claude) on this PC and choose **Save reader**. The examples below use a simulated ChatGPT sign-in.
2. Open **Meals → Cookbooks → Choose scan or photo**. On a paired phone that can add recipe photos, open **Photos → Cookbooks** and choose the page there instead.
3. Select a page and choose **Read with ChatGPT** or **Read with Claude**. Check the entire photo, including handwritten notes. Choose **Cancel** to keep it private or confirm the provider to send just that page. The limits and charges of the subscription on the PC apply.

| Connect a reader | Confirm the selected page |
| --- | --- |
| [![Cookbook reader finds a ChatGPT sign-in in Codex CLI.](screenshots/reader-setup.png)](screenshots/reader-setup.png) | [![The Summer Soup photo with Cancel and Send to OpenAI buttons.](screenshots/reader-confirm.png)](screenshots/reader-confirm.png) |

Compare the draft against the photo, especially fractions, units, servings and cooking times. Correct the text, tick the review box and choose **Use corrected text**. Review additional pages separately, then choose **Save recipe**.

[![An editable Summer Soup draft beside its original page. Use corrected text stays disabled until the review box is checked.](screenshots/reader-review.png)](screenshots/reader-review.png)

## Choose your calendars

For [matching phone colors](GOOGLE.md#sync-calendar-colors), choose **Family calendars → Sync calendar colors** in Google calendar settings. Review the preview, then sign in for each participating Google account. **Use phone** shows the one-time Google Web client setup if needed, then a code to scan on home Wi-Fi. The display shows which calendars synced.

Under **Family → Family members**, choose a color for each person. The circles show the calendar color and the first two letters of the name. To [move an existing event](GOOGLE.md#move-to-another-calendar), enable editing on both calendars and make sure one account can write to both.

**Want a calendar for each person and a shared one?** After connecting Google on Windows, open **Google calendars → Family calendars**. Set up **Everyone** and each person. Choose an existing calendar or create a separate one. Open **Phone sharing** to check each person’s Google email and decide which calendars they can see or edit. Follow the [family calendar steps](GOOGLE.md#family-calendars) for invitations and changes.

**Only want to view a calendar?** You can [add its private link](GOOGLE.md#show-a-calendar-without-signing-in) instead of signing in. This also works for iCloud and Outlook.

**Signing in and showing a calendar are separate steps.** From Home, open the gear in the upper right and choose **Google calendars**.

1. Tap **Connect a Google account**. Clear **Request editing access** first if the account should be view-only. Google [shows a warning](GOOGLE.md#who-can-sign-in) until it has reviewed the app.
2. If you see **Choose client file** instead, your copy has no shared sign-in. Follow [Use your own Google project](GOOGLE.md#use-your-own-google-project) first.
3. Finish signing in through your browser and return to Family Calendar. Tap **Add** beside a calendar you want to see. Leave the others alone.

| First time on this PC | After sign-in |
| --- | --- |
| [![Google calendars with Choose client file and Google setup.](screenshots/google-setup.png)](screenshots/google-setup.png) | [![The signed-in account lists two calendars with an Add button beside each.](screenshots/calendar-list.png)](screenshots/calendar-list.png) |

4. Under **Show events for**, choose one or more people or **Everyone**. Turn on **Allow edits on this display** only if everyone using the display should be able to change that Google calendar. Tap **Show calendar**.
5. Repeat for each calendar or connect another account. **Manage** lets you change an existing choice. Return to **Calendar** and open a date with a known event to check the result.

![Alex’s calendar with Sam and Maya selected under Show events for, and the Show calendar button.](screenshots/calendar-people.png)

The people you choose are the calendar default. A name in an event title can take priority. Open an appointment and tap **Show for** to override the label on this display. A label change sends no invitations. [How labels work](GOOGLE.md#who-an-appointment-is-for)

## Set the opening view

**Settings** groups everything into five sections and shows each current choice. Clock and week start save as soon as you tap them. A dot marks a section that needs attention.

![Settings open to the Display section with the clock, opening view, slideshow and photo choices.](screenshots/settings.png)

Open **Home → Settings → Display → Opening view**. Pick Home, Month, Week or Agenda. To start like the example below, choose **Calendar · Week**, check **Open in full screen** and tap **Save**. Close and reopen the app to see your starting view. **F11** toggles full screen for the current window.

![Opening view configured to show the weekly calendar in full screen with the menu visible.](screenshots/wall-display.png)

- **Photos** — Add pictures under **Settings → Display → Photo album**. Choose the idle delay under **Slideshow timing**. Tap the idle slideshow once to return.
- **Weather** — Choose a city or ZIP code under **Settings → Household → Weather location**. [Weather and alerts](README.md#weather)
- **Help** — Open **Settings → Quick guide** or press **F1**.

## Try two everyday tasks

| Give someone a chore for one week | Change a recurring appointment |
| --- | --- |
| Open **Family → Chore**. Choose a person and set **Repeat** to **Whole week**. Check the dates, choose whether to pin it to Home and tap **Add chore**. Each day starts unchecked. The chore stops after the seventh day. | Open a repeating event on an editable Google calendar. Choose **Edit series**, set the pattern and ending, then choose **Save series → Update series**. This can change past and future dates. Use **Edit occurrence** for just one date. |
| [![Sam is assigned to water the garden for seven days, starting next week.](screenshots/whole-week.png)](screenshots/whole-week.png) | [![The series editor shows a piano lesson every Tuesday that ends after twelve occurrences.](screenshots/edit-series.png)](screenshots/edit-series.png) |

See the [Windows guide](README.md) for backups, updates and the rest of the controls.

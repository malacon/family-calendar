# Take Family Calendar with you

**Before trying the preview**, use **Settings → Backup & recovery → Save backup** in your current app. Keep the backup private. Different builds run under the same Windows account and share the same household files. An older build can reject the new meal, recipe and grocery fields. Keep a pre-upgrade copy if you might go back.

## Choose how to shop

| I want to… | What to do | What it needs |
| --- | --- | --- |
| Take a quick copy | Open **Lists → Groceries** and tap the phone icon next to the count. | A reader that can copy QR text. No account or network required. |
| Check items off together | At home, pair a browser and open **Shopping**. For live edits at the store use **Family lists**. | The Companion syncs on home Wi-Fi. Previously loaded groceries work offline. |
| Shop while Windows sleeps | Install [Family lists](CLOUD.md) and open the same shopping sheet. | Google accounts, one-time app setup and internet for sync. No live connection to the display. |
| Keep a readable copy in my Drive | Open **Settings → Connections → Google Drive** on the display. | The household owner’s optional [Google setup](GOOGLE.md#sync-groceries-with-google-drive). |

The quick code contains the unchecked items, quantities and sections. If your camera offers to search the web, choose **Copy** instead and paste into your notes. Scan each part of a long list in order. Changes you make to the copy stay in your notes. The code shares no pairing credentials.

## Pair a phone or another computer

If you only want [matching calendar colors](GOOGLE.md#sync-calendar-colors), skip pairing. On the display, open **Google calendars → Family calendars → Sync calendar colors** and choose **Use phone**. After one-time Web client setup, scan the code on home Wi-Fi. This does not give the phone access to the household.

Family Calendar runs a small HTTPS website on the Windows display. It starts off. Your phone needs a browser and a connection to the same home network. No VPN, extra phone app or router port forwarding is required. **For a strictly local setup**, enter your household on Windows and use the quick shopping code. Leave the optional home address off.

1. Connect the display to your home Wi-Fi or a wired connection on the same network. On Windows, check the connection’s **Properties → Network profile type**. Use **Private** only on a trusted home network. Keep public and guest networks set to Public.
2. Choose **Settings → Phones → Phone companion → Start sharing**. On a new display choose **Demo → Use my household → Set up on a phone** before typing anything. If Windows shows more than one eligible connection, choose your home network. Review the local address and terms below before continuing.
3. If you agree, choose **Create address and share**. This one-time step needs internet and can take a couple of minutes. If Windows asks about **Family Calendar Sharing**, allow access on private networks only. Keep the pairing panel open. If you choose **Stop setup** while waiting, the display saves any reserved name for retry or removal.
4. Scan the address with a phone camera, or type it into a current browser on the other device. Use the browser where you want to keep your pairing.
5. Give the browser a recognizable name and tap **Request pairing** within two minutes. Compare the six digits on both screens. Deny an unexpected request or a different code. On Windows choose the person, optional permissions and **Approve device**.
6. For a new household, enter yourself first, add names, choose colors and nicknames if useful, and tap **Create household**. The first person is assigned to this phone. The phone cannot read Demo. Existing households open straight to shopping.

Keep the private address bookmarked. With the same address and browser storage, the phone remembers its pairing. Start sharing again after Windows wakes, you reopen Family Calendar or you return from Demo. There is no need to scan again. **Stop sharing** ends the connection for everyone and keeps each shopping queue for later.

### Add a Home Screen icon after pairing

1. Leave sharing on. In the paired browser, open **Shopping** and wait for **Synced**. If you just updated Windows, let the browser reconnect first.
2. In [Chrome on iPhone](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DiOS&hl=en), tap **Share → Add to Home Screen → Add**. Other browsers may offer **Install**.
3. Open the new icon now on home Wi-Fi. On [iOS 17.2 or later](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/), it can use the existing approval. Once the icon shows **Synced**, it remembers its own copy. Wait for **Available offline** before leaving home.

**An older icon still asks to pair?** Keep the pairing on Windows. Return to the original paired tab and add a new icon using the steps above. The phone copies sign-in information only when adding the icon. Open it promptly because the one-use transfer expires. If the browser blocks cookies or cannot transfer them, you can keep using the paired browser. For a new phone with no transfer support, install first and request pairing from the icon.

The display shows **Home Screen linked** when it links a separate copy. **Permissions** applies to the browser and its linked icons together. Each can have its own unsent edits. Sync both before removing either. **Revoke** on Windows or **Forget device** while online ends access for all copies of that pairing. Each discards unsent edits when it reconnects. If you forget a device offline, also revoke it on Windows.

### What happens to the address

[Lancert](https://lancert.dev/terms) provides a random name for the display. The name and this PC’s local IP are visible in public DNS. [Let’s Encrypt](https://letsencrypt.org/docs/challenge-types/) checks a DNS record and issues a certificate so your browser can verify the connection. The name appears in public certificate logs. Neither service carries your calendar or photos. Both services are external and availability can change. Read the [privacy notice](PRIVACY.md) before opting in.

The display listens on one Private network. The phone must be on the same local IPv4 subnet. The Companion uses port 8748. The separate **Family lists** installation site uses 8749 for up to ten minutes. Windows closes both sites on sleep and checks for network changes while sharing. Leave your router’s internet ports closed.

- **Keep this address** by reserving the PC’s current IPv4 address in the router if you can. The display checks for certificate renewal while sharing, in the last third of the certificate’s life. It retries later if the internet is down. Open **Home address** while sharing is stopped to see the expiry or retry.
- **Stop sharing** closes direct access and preserves your name and pairings. Closing the separate installation window stops that site.
- **Remove address** is for a permanent move or retiring the display. First sync each phone and keep any unsent changes. Stop sharing and close the installer. Choose **Settings → Phones → Phone companion → Home address → Remove address → Disable address**. Windows waits for the provider to confirm, then deletes the local credentials and forgets paired browsers. You can retry after an outage. Downloaded copies, Google file permissions, existing certificates and public records can remain.
- **Changing from an older preview or replacing the address** changes the website your phone remembers. Finish syncing under the old address before switching. Pair again, update bookmarks and [Google addresses](CLOUD.md#changing-the-home-address), then open the same shared files. The browser cannot transfer unsent edits to the new site.

### Finish setup in stages

After creating a household, the first device gets ten minutes to continue setup. For any remembered device, the administrator can open **Settings → Phones → Paired devices → Allow setup → Allow for 10 minutes** while sharing. Only one device has setup access at a time. Close the Windows dialogs before saving settings from the phone.

- Tap **Setup → People and display** to edit names, nicknames, colors, household servings, clock, week start, opening view and slideshow delay. Remove members on Windows. If the wall changed while you were typing, review the newer settings before saving.
- During temporary setup you can check Shopping or My day and come back to your unfinished **People and display** form. If the connection drops, return to **Setup** once it comes back. Closing or reloading the page, ending setup or letting access expire discards the unsaved draft.
- **Weather location** sends a U.S. city or ZIP search through the PC when you tap Search. Pick a result or skip it.
- From the checklist you can paste a [private calendar link](GOOGLE.md#show-a-calendar-without-signing-in) or open Google sign-in on the display. With your own Google project, you can also [sign in and choose what to share on this phone](CLOUD.md#authorize-the-display-on-a-phone). Phone setup supports read-only calendars, approved Google Photos selections and the owner’s Drive with separate permission. Windows also offers desktop sign-in. Enter passwords only at Google.
- **Finish setup** leaves the shopping list paired. The administrator can end access early from the display. A PIN set under **Settings → Household → Administrator PIN** helps prevent accidental changes on the touchscreen. Windows sign-in protects the profile.

## At the store

These steps describe the paired Companion. For independent cloud shopping, follow [Family lists](CLOUD.md) instead.

Wait for **Synced** and **Available offline** before leaving home. **Synced** means the PC acknowledged your changes. Drive has its own status in Settings. At the store the paired Companion keeps edits on this phone. Return to the home network with the display awake, Family Calendar open and sharing on. Reopen the Companion to send pending changes. It checks roughly every five seconds while active.

Tap a checkbox to move an item into the cart. Use the pencil for its name, quantity, section or removal. If the signal drops, the pending count tells you what is still on this phone. Reopen in the same browser to finish syncing. Close another active tab if asked. Avoid clearing site data, private browsing or forgetting a device with pending edits. A storage warning means you need to keep the page open until it syncs.

Two people can change different details of one item. A removal wins over a late edit. Add the item again to buy it next time. **Settings → Phones → Grocery activity** on Windows shows the last 50 changes. Phone and PC clocks can differ.

## Assign a chore from a paired phone

With the display awake and sharing on home Wi-Fi, open **My day** in the Companion. Under **Chores for**, choose a family member to see what’s due today and what they’ve finished. The list updates while you’re connected. You can check off or reopen only your own chores. Changing the person leaves your schedule and pairing alone.

1. Tap **Add chore**. **Assigned to** starts with the person you’re viewing. Choose another name to review their chores or enter the new chore for the current person. Every paired device can do this without setup access.
2. Check the date and **Repeat**. A new chore is due once, today on the display. **Whole week** uses the display’s week start and gives the person a fresh checkmark each day for seven days.
3. Leave **Pin to Home when due** on to show the chore on the display’s Home screen. Tap **Save chore** and wait for confirmation. If the connection drops during the save, keep the form open and tap **Retry save** when reconnected.

After saving, you’ll see the chosen person’s list. A future chore appears when due. Select your own name to return to your checkboxes. Offline, only your own chores are available. To change, reassign or delete a saved chore, use **Family → All chores** on the display. The separate **Family lists** app still shows only your personal week.

You can check off or reopen your own chores offline. A late checkmark applies to its original day. Retrying a saved checkmark leaves a later correction on the display alone. My day also shows the household’s meals and, with permission and calendar owners’ agreement, titles and times of your events and shared events. Those event details stay out of the phone’s saved offline list.

## Bring in a recipe or a family photo

On the display enable **Allow recipe and album photos** for this device. On the phone open **Photos**.

- **Cookbooks** accepts up to four pages in order. Tap **Take a photo** to request the rear camera or choose JPEG, PNG or WebP files up to 32 MB each. **Retake photo** replaces the displayed page and keeps your notes and typed details. Check the text against the new picture. Some browsers show a file picker instead of opening the camera. Use **Save original on this device** for each page you want to preserve. The display keeps a cleaned JPEG. A cookbook page can retain its original dimensions within size limits. Larger copies are reduced. The original file and location metadata stay out of the transfer.
- Use **Read printed text** on one well-lit page at a time. The English reader runs on the device using files fetched from the display. Check fractions, headings, temperatures, directions and yield. Use **Use corrected text** to fill the draft, then review it before **Save to Cookbooks**. Expand **Food types, rating & notes** to tag a recipe or leave a reminder for the family. You can also give a page a name and save it without typing ingredients.
- **Check these amounts** calls out possible misreads. Tap a line to edit it. Use **Enlarge page** to inspect a fraction, then **Fit page** to see the whole sheet. If the flagged lines match the book, check the confirmation box. Even clear-looking print can lose a digit or space. Always verify every amount, including the ones without a warning.
- **Read with local AI** uses the optional [Recipes pack](OFFLINE.md#read-a-cookbook-page-or-handwritten-card) on the display for print or handwriting. Verify the result against the photo before using it.
- **To use ChatGPT or Claude**, first [choose a Cookbook reader](OFFLINE.md#read-a-page-with-chatgpt-or-claude) on the Windows display. Any phone allowed to add recipe photos then shows **Read with ChatGPT** or **Read with Claude** while connected at home. Check the photo for private details and confirm each page before it’s sent. The display uses the subscription signed in there. To take this away from one phone, turn off **Allow recipe and album photos** under **Settings → Phones → Paired devices → Permissions**.
- **Use my own transcription** offers a prompt and a place to paste a draft. If you choose another tool, you decide what to send there and which subscription to use. No AI service is contacted automatically.
- **Slideshow** sends one picture and a caption to the family album. Cookbook pages stay separate. Keep the page open until the display confirms saving. Photo drafts are temporary. If the display saved the picture but the phone lost the reply, send the same draft again. To change the caption of an existing picture, use **Settings → Display → Photo album** on Windows.

## Plan a shopping trip on Windows

New households start with one serving per person. In an existing household, use **Settings → Household → Name & servings** to set a default. Leaving it blank uses the recipe’s yield.

1. Open **Meals → Cookbooks**. Search by cookbook, page, food type, ingredient, directions or notes. Filter by book, type or minimum star rating. A recipe has one optional household score and a separate space for personal notes.
2. Plan a meal. Set servings per dish, then **Add dish** for sides. For four dinners and two lunches, enter **4** for this meal and **2** extra. Choose **Leftovers** at a later lunch and select those two portions. The original recipe stays unchanged. If two dishes use the same recipe, **Open recipes** shows a dish number for each batch. Open the one you are making. Shopping combines the amounts.
3. Open **Weekly groceries**. Choose the next three, five or seven days, or use **Dates & meals**. Both dates count. The first-meal cutoff applies only to day one. A leftover-only lunch adds nothing to buy.
4. Tap an amount to check every source. Half a cup for four becomes three quarters for six. The app follows [U.S. kitchen measurements](https://www.nist.gov/pml/owm/metric-si/metric-kitchen/metric-kitchen-cooking-measurement-equivalencies) for cups, fluid ounces, tablespoons and teaspoons. It keeps weights and metric units separate. Spell out ambiguous measures such as “T” and “t” as “tbsp” and “tsp” after checking the book. Review ranges, uncertain packages and unknown yields. If two recipes each say “1 (14 oz) can beans”, you’ll see two lines to check. Select each one you need. Check your staples before selecting them. **Edit staples** changes the checklist for future trips.
5. **Add selected** keeps existing quantities and sections. An exact open match stays on the list. Reopening a checked item keeps its section. A different quantity can be added separately. A shopping trip adds items to the shared list and leaves unrelated purchases in place.

Use **Start cooking** to follow scaled ingredients and steps or consult the page. **Check amount** means that line still shows what the recipe originally said. The visual timer lasts while cooking is open. It sends no notifications.

## Try one page before sharing family photos

Open this example on a computer and zoom in, or print it. On a paired phone with photo access, choose **Photos → Take a photo**. Frame just the recipe. Tap **Read printed text** and compare the result with the page. Choose **Discard transcription** to stop before saving anything to the display.

```text
Apple oatmeal
Serves 4

Ingredients
2 cups rolled oats
4 cups milk
2 apples
1/2 tsp cinnamon

Directions
Dice the apples.
Simmer everything together until the oats soften.
```

To try meal planning, correct any differences, then choose **Use corrected text → Save to Cookbooks**. On the display, plan Apple oatmeal for an empty breakfast today with **4** servings and **2** extra. Open **Weekly groceries → Next 5 days**. For this recipe alone, expect **3 cups rolled oats**, **6 cups milk**, **3 apples** and **3/4 tsp cinnamon**. Check the sources if another meal uses the same ingredients. Tap **Cancel** to leave groceries unchanged. The recipe and meal remain saved.

## If something goes wrong

- **No eligible network** — use **Open network settings** to check the display’s trusted Private network. Both devices need the same home network. Guest Wi-Fi, cellular connections, isolation between devices and some routers can block access. Tap **Check again** after reconnecting.
- **No QR address** — confirm Windows allows private connections to Family Calendar Sharing. The Companion needs TCP 8748 and the installer needs 8749. If a port is occupied the app leaves the other service alone. Never forward it to the internet.
- **Certificate pending or expired** — check the Windows clock and internet connection. Choose **Retry certificate** to use the saved name. If your network blocks private addresses in DNS, use the Windows setup or the quick shopping code. Keep DNS protections on. A [phone](https://support.apple.com/en-us/102229) or [browser](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access) may ask to access devices on the local network. Only allow a request you recognize. Never bypass a certificate warning or install a root certificate.
- **Address changed** — check the original connection, adapter and local IP shown in **Home address**. Restore the original address in your router where possible. A different network with the same IP cannot reuse the site.
- **No pairing request** — tap **Pair another device**. Confirm that both screens show the same code. A new browser, cleared site data or changed PC address can require a new pairing.
- **Offline or busy** — reopen the app on Windows, resume sharing, finish any open edits and bring the phone page to the foreground. Allow a few seconds for a retry.
- **Lost Family lists phone** — remove its account’s access to each sheet in Drive and secure the Google account. A pairing revocation only applies to the paired Companion.
- **Lost device** — revoke it on Windows. This blocks future requests. An offline device can still hold its last saved list. **Forget device** on the phone clears local data and requests revocation when online.
- **Moving or restoring** — finish pending changes and save a fresh household backup. Restoring removes pairings and pauses the old Drive link. Reconnect on the destination, check person assignments and set up a fresh grocery folder if needed. See the [privacy notice](PRIVACY.md) and **Settings → Backup & demo → Backup & recovery** on Windows.

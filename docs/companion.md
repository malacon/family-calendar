# Pair a household companion and plan meals through a shopping trip

This records the 0.3 milestone. The [0.4 specification](companion-next.md) extends it with independent sharing, phone consent, local recipe assistance and offline speech. The limits below describe 0.3. The [home address specification](home-address.md) replaces the original network setup.

## Problem statement

Setting up a shared Windows display with a touch keyboard, file dialogs and browser sign-ins takes too much work. Someone standing in a store needs the latest groceries. Someone holding a physical cookbook needs a quick way to capture a page, check its measurements and use it for dinner. The household should keep working without a paid service, working internet or a technical administrator in another home.

## Preview status

Tracked in [issue #9](https://github.com/malacon/family-calendar/issues/9). The [household guide](../app/COMPANION.md) describes the working paths. See [testing](../app/TESTING.md) for the checks still needed on real hardware.

- The Windows app can show a text QR for a shopping copy without any service. Live pairing uses a separate browser app, private HTTPS through a separate network service and approval on the display. No household account on a developer server is required.
- One administrator can authorize one setup editor at a time. The phone can create the first household, edit people and preferences, set weather and guide Google setup. Actual Google authorization stays on Windows. Remembered members share groceries, see meals and check off or reopen their own chores. Creating, scheduling and assigning chores stays on the display. Each browser has separate permissions for sending pictures and viewing today’s event titles and times.
- The phone keeps a local shopping queue and connects to the display. Only Windows talks to Drive. The first provider uses the owner's app-created folder, immutable JSON batches and generated Markdown. There is no independent phone-to-Drive link or second dashboard. A sleeping PC delays new updates until it reconnects.
- Recipe capture, local English OCR, manual review and opt-in paste from an outside tool feed the cookbook. The display handles search, ratings, cooking, meal planning and grocery review. To preserve original camera files save them on the source device. The dashboard receives reduced copies.
- Deployment gates include live consent, real private HTTPS and cellular switching, installed iPhone and Android behavior, a physical camera and measurement on the Fujitsu. Separate-owner Drive visibility and renewal require an experiment before expanding beyond one display.

## Solution

Keep the Windows dashboard and its familiar local setup. Offer a private companion in the phone or computer browser, paired from the display, with a personal view of the same household. Begin with setup and a shopping list that survives a broken connection. Extend the same design to chores, recipes, meals and photos. A family can use the meal and shopping improvements entirely on the display.

## User stories

1. As the household administrator, I want to scan a QR code or type an address on another device so I can enter the household name and people using its keyboard.
2. As the administrator, I want a skippable checklist for names, colors, nicknames, Google connections, photos, weather and display preferences so setup can finish in stages.
3. As the administrator, I want to approve a particular pairing, optionally protect administration with a PIN and revoke a lost device so an old link cannot rejoin the household.
4. As a family member, I want my paired browser to remember me and show my schedule and chores alongside shared plans so I can find today's work quickly.
5. As a family member, I want to connect my own Google account and choose calendar sources, defaults, permissions and photos without handing a password to someone else.
6. As a family member, I want changes to groceries on another device to appear in about five to ten seconds while both are active and connected.
7. As a shopper, I want to reopen groceries offline and check off items while someone else adds bread, then see both changes after reconnecting, even if an upload is retried.
8. As a family member, I want household activity tucked away in settings so I can understand a change without a feed on Home.
9. As a family member, I want a chore completion to belong to its original local day so a late upload cannot check off tomorrow's chore.
10. As a household administrator, I want one household-owned Drive folder, portable backups and readable Markdown exports so I can keep my data without operating a database or editing sync files.
11. As a cook, I want to photograph one or more printed cookbook pages, retain the originals and save a photo-only recipe if I have no time for transcription.
12. As a cook, I want free recognition, optional help from my own authorized AI subscription and a chance to verify fractions, units and directions against the page before saving.
13. As a cook, I want to find a recipe by cookbook, page, category, ingredient, title, notes or text and narrow the results by star rating.
14. As a family member, I want one optional household rating from one to five stars and personal cooking notes alongside the original directions.
15. As a planner, I want one meal to contain an entrée, side dishes and quick additions so moving or swapping dinner moves all of it.
16. As a planner, I want a default household serving count and a quantity for each dish so the recipe keeps its original yield when guests come.
17. As a planner, I want to reserve extra servings for lunches or dinners so I buy ingredients for the full batch once.
18. As a shopper, I want a starting date and mealtime, three-, five- and seven-day shortcuts, custom dates and breakfast, lunch and dinner filters so I buy only for this trip.
19. As a shopper, I want compatible amounts combined with a breakdown by dish so I can verify the total. Incompatible quantities need to remain separate.
20. As a shopper, I want to check whether I have each staple before buying it, then add only the items I select without losing my existing grocery entries.
21. As a cook, I want readable scaled ingredients, checkmarks, steps, timers and access to the original page during cooking so I can follow a recipe on the kitchen display.
22. As a family member, I want to add local photos and captions from my phone without placing cookbook pages in the slideshow.
23. As the administrator, I want a view of connection health, recovery, backup and startup options so the PC can be maintained with little keyboard use.
24. As a household, we want to keep using the dashboard locally, skip every optional integration and preserve earlier saves when upgrading.

## Implementation decisions

### Access and setup

- Give the phone a dedicated small-screen interface and a narrowly scoped set of household actions. Keep the approved wall reference, the native bridge, operating-system controls and Google credentials private.
- The original release used a separate private networking service on the Windows host. The phone must be on the same private network and HTTPS must be available. No public tunnel, router forwarding, blanket firewall exceptions or certificate bypass. Make sharing explicit, visible and stoppable. Keep tests on loopback.
- Make each invitation short-lived and single use. Check the device on the wall before granting access. Remember the approved browser until revoked or reset. Explain what remains available offline. Separate setup permission from ordinary household edits. Never let a setup request replace an existing household.
- Keep Demo isolated. Switching profiles, restoring a different household or removing a family member must not give an old phone access to another person's data. A backup cannot grant a pairing. Keep credentials out of links, activity, backups and household exports.
- Pairing a browser does not move Google consent to that browser. Preserve desktop sign-in until a supported phone authorization flow has been validated. Calendar writes still require Google confirmation under decision 0004. Decision 0005 keeps Google Photos selections protected on the original display. A file upload and a Google Photos selection have different retention rules.

### Ownership and reconciliation

- Keep atomic local saves, separate media, existing backups and household local days under decisions 0001 and 0003. Introduce optional fields for existing households. Preserve old meals, names, quantities and all recovery paths.
- Record operations by device and stable item ID. Use explicit desired values, causal order and deterministic tie breaks. Independent fields survive, delivery is idempotent and a stale edit cannot resurrect a deleted item. A fresh purchase can reuse a name with a new identity. Show failed or pending changes honestly and keep them until acknowledged or deliberately discarded.
- Commit a phone’s last accepted chore sequence with the checkmarks for its local day. Ignore an acknowledged delivery after a wall correction, including a retry after restart. A temporary shutdown keeps unsent edits. Revocation clears them on reconnect. Live titles and temporary setup require a current successful response.
- Separate reconciliation from transport. Prove local behavior first, then exercise Google Drive with two independent Google accounts before relying on it when the PC sleeps. Validate shared-folder visibility for new files under minimal permissions, token renewal, revocation, quota backoff and interrupted transfers. If a file cannot be seen by another member, surface the failure. Never silently widen permissions.
- Use immutable per-device batches and verified snapshots for independent Drive replicas. Keep late devices recoverable before compacting history. The preview retains all changes in the household file, which has a 12 MiB limit. Test checkpointing, space warnings and recovery with an offline browser before expanding the ledger to more features. Generate readable Markdown from the recorded changes. Reserve the first Drive report ID before creating the file, recover an interrupted upload by that ID and reject a file substituted under the same name. Edits to that file stay outside the sync process. Upload pictures separately from small changes. Preserve originals locally or in the household's chosen storage and use smaller display copies.

### Cookbooks and shopping

- Start with printed pages. Treat OCR and AI results as drafts. Keep the original visible and allow enlargement. Highlight likely misread quantities for correction or explicit confirmation. Never silently infer a missing fraction or space. A provider is optional and needs personal consent before sending any page. No shared subscription credential or automatic paid fallback.
- Preserve each dish's original recipe and yield. Amounts scale using exact arithmetic where possible. Never multiply times or temperatures. Keep ranges, unknown yields, ambiguous packages and “to taste” visible for review. Only combine quantities with a known compatible measure and ingredient. Let the cook inspect every source. Repeated unparsed quantities stay separate even within one recipe. One item already on the list satisfies at most one such line. Preserve the warnings while cooking.
- A mealtime still holds one meal. Keep dish identity through swaps and prevent overbooking or dangling leftovers. Removing a recipe retains planned dish names. A dinner serving four now, two tomorrow and four on Wednesday requires ten portions on the day it is prepared.
- Shopping dates are inclusive household days. The first-meal cutoff applies only on the first day. Keep the existing week shortcut. Check staples each trip. Reconcile with open and checked grocery items without changing unrelated quantities or sections. A future AI assistant may suggest matches. Keep the arithmetic deterministic and require confirmation before adding groceries.

## Testing decisions

Use the public behavior of the Windows app and companion together, plus the public merge and meal-planning rules. Keep the existing isolated WebView2 profiles, browser interactions and Node domain tests. Compare independently calculated results and saved state after a restart. Test failures before implementing each slice.

- Try an expired link, mismatched approval, denied access, revocation, return visit, concurrent phones and a restore. Verify that no setup action can expose Demo, native commands, Google credentials, event details outside the opted-in titles and times, or unrelated files.
- Start offline, check off milk, add bread elsewhere, change a quantity and reconnect out of order. Repeat deliveries, disconnect before acknowledgement, skew clocks and reopen the browser. Check that a deleted entry stays gone and a new purchase works.
- Use an original recipe for four, plan six and check that half a cup becomes three quarters. Combine compatible amounts and preserve ambiguous ones. Exercise an entrée with sides, a swap, a deleted recipe and a leftover-only trip.
- Cross Sunday, midnight, year end and daylight saving. Verify the meal cutoff, staples, renamed groceries, existing sections, manual items, backup round trips and cancellation.
- Check the phone at narrow widths and the landscape Windows display with touch targets. Use sample household data. Test real networks, physical cameras, OCR quality and separate Google owners before claiming live readiness.

## Out of scope

No public household server, required subscription, automatic edits to Google while offline, editable Markdown round trips, pantry inventory, per-person ratings or nutritional tracking. Defer notifications, multiple Windows dashboards, alternative cloud providers, handwriting recognition, AI meal suggestions, automatic updates and remote restart. Offline voice commands have their own spec.

## Further notes

Ship in usable slices. First approve a phone, enter a household and share groceries. Then prove offline recovery and the Drive transport, extend the companion to chores and household management, capture and search recipes, plan servings and leftovers, review shopping trips and finally support cooking. Device administration and personal integrations require their own access checks. A shipped local feature does not depend on completing a cloud integration.

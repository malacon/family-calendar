# Windows companion preview review

Two independent read-only reviews compared the working tree with `00d3e42` on December 23, 2026. These are findings on the pre-release build. Each item includes the subsequent implementation or scope decision. The [verification record](../app/TESTING.md) separates the automated checks from trials still needed on physical devices.

## Standards

### Five documented breaches

1. **Acknowledged changes could disappear.** In [dashboard.tsx](../app/src/dashboard.tsx), a confirmation retained the household from when its dialog opened. Approving a meal removal could undo Bread added on the phone after the dialog opened. [Decision 0008](adr/0008-reconcile-changes-instead-of-replacing-household-files.md) requires independent changes to survive. The dashboard now creates the draft and records changes from the latest committed session. The [phone test](../app/tests/windows/companion.spec.ts) checks the purchase after confirmation and restart.
2. **A Drive change could be overwritten.** [Lists.tsx](../app/src/views/Lists.tsx) saved earlier items or checkmarks when an incoming change arrived before the first keystroke. Decision 0008 applies here too. A list rename now preserves current items. The item editor applies just the changed fields, including after a [remote purchase during editing](../app/tests/windows/drive.spec.ts).
3. **Revoked event access could briefly return.** [phone.tsx](../app/src/phone.tsx) considered a busy response sufficient after an outage. [Decision 0007](adr/0007-pair-a-companion-without-sharing-the-windows-host.md) and the [privacy notice](../app/PRIVACY.md) limit events to live permitted access. The [setup test](../app/tests/windows/phone-setup.spec.ts) revokes titles while offline and checks they stay hidden through a busy response.
4. **Some drafts could close without warning.** The [Windows guide](../app/README.md) promises a discard prompt for accidental dismissal. Applying OCR corrections, removing a page or dish, clearing a rating and restoring common staples were missing it. [Modal](../app/src/ui.tsx) now accepts changes from buttons and nested dialogs. [Cookbook](../app/tests/windows/cookbooks.spec.ts) and [meal planning](../app/tests/windows/meal-planning.spec.ts) tests check Escape after button-only changes.
5. **Ambiguous quantities collapsed.** The [glossary](../GLOSSARY.md) requires uncertain measures to be reviewed separately and [decision 0009](adr/0009-count-ingredients-when-a-dish-is-prepared.md) counts each dish. [Ingredients](../app/src/domain/ingredients.ts) and [shopping](../app/src/domain/shopping.ts) now keep separate numeric package lines through preview and purchase. The [test](../app/tests/unit/meals.test.ts) covers repeats within and across recipes.

### Two additional reliability concerns

- **A lost chore acknowledgement could undo a later correction.** The [phone protocol](../app/src/companion/protocol.ts) now carries a sequence for every chore edit. [Windows](../app/src/companion/access.ts) stores the last applied number for each browser with the change. Repeating an acknowledged delivery leaves newer edits intact.
- **A retry for the hundredth photo could be rejected.** The [photo inbox](../app/src/companion/inbox.ts) now checks for an existing copy before the album limit. The [upload test](../app/tests/windows/phone-photos.spec.ts) interrupts the reply after the final place is filled.

### Two judgment calls

- **Possible duplicated code.** The phone camera and wall editor repeated the rules for appending directions and ingredients. Both now use [applyPage](../app/src/domain/cookbooks.ts) with [replacement and continuation examples](../app/tests/unit/cookbooks.test.ts).
- **Possible primitive obsession.** The writer ID was sliced and validated in several places. Its derivation and validation now live in the [domain model](../app/src/domain/model.ts).

## Spec

The [specification](companion.md) review reported seven findings, including one partial requirement, and a revocation caveat. It found no clear expansion beyond the requested product features.

1. **High · Retried chore edits.** “Delivery is idempotent.” A lost reply could reverse a newer checkmark on the display. A [reload and redelivery test](../app/tests/windows/companion.spec.ts) verifies the receipt survives and a subsequent intentional edit still succeeds.
2. **High · Stale grocery editors.** “Independent fields survive.” A rename or quantity change could overwrite a newly arrived item or checkmark. The [Drive test](../app/tests/windows/drive.spec.ts) receives both kinds of change before typing, saves and restarts the display.
3. **High · Uncertain amounts undercounted.** “Let the cook inspect every source.” Identical lines such as “1 (14 oz) can beans” collapsed into one. The [shopping tests](../app/tests/unit/meals.test.ts) now require three purchases from three occurrences, including one already on the list. Repeated plain names such as Rice still combine.
4. **Medium · Interrupted first Drive report.** “Validate … interrupted transfers.” Windows could lose the new document ID after Drive saved the file. [GoogleDrive.cs](../app/windows/GoogleDrive.cs) reserves the ID before upload. [Drive tests](../app/tests/windows/drive.spec.ts) cover a lost reply, recovery after restart and refusal to overwrite someone else’s file of the same name.
5. **Medium · Cooking lost warnings.** “Keep ranges, unknown yields, ambiguous packages and ‘to taste’ visible for review.” [Cooking](../app/src/views/Cooking.tsx) carries the review flags from the recipe and explains unknown yields. The [cooking check](../app/tests/windows/cookbooks.spec.ts) uses scaled milk and an unchanged range of lemons.
6. **Medium · Duplicate photo captions.** “Add local photos and captions from my phone.” A different caption could be silently dropped. The [camera](../app/src/companion/Camera.tsx) now reports the difference, retains the draft and directs the user to edit the existing caption on the display. An exact retry succeeds.
7. **Partial · Chore management.** “Manage their chores” was ambiguous. The preview supports checking and reopening assigned chores on the phone. Creating, scheduling and assigning chores remain Windows actions. The [guide](../app/COMPANION.md) and [scope](companion.md) now say so explicitly.

**Revocation caveat.** A revoked phone clears unsent edits on reconnect. The [device panel](../app/src/views/PhoneSettings.tsx) and [member removal](../app/src/views/Family.tsx) explain this. A temporary shutdown preserves the queue.

**Preview boundaries.** Google sign-in and Drive access are on Windows. Display copies are smaller than the source photographs. Preserve originals separately and paste any outside transcription deliberately. Physical phone, private-network, independent-owner and live consent trials remain open.

**Summary** — Standards had nine findings, led by losing an acknowledged phone change during wall confirmation. Spec had seven findings, led by a retried chore change reversing a later wall correction.

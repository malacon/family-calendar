# Review of the Google calendar and photo update

Compared with [Windows 0.1.0](https://github.com/malacon/family-calendar/commit/589f4d2f44dd1c29844cf7b6e3a04040fbfdcfd8). The review used the household’s latest requests for Google-backed editing, a full-screen display, several people’s calendars, Google Photos and recognition of family names. The findings below came from separate code and requirements reviews. The [Windows test record](TESTING.md) distinguishes simulated Google responses from live account checks.

## Standards

| Finding in the review | Resolution |
| --- | --- |
| An incomplete event or missing calendar ID could replace the last complete copy, contrary to [decision 0004](../docs/adr/0004-keep-imported-events-apart-from-household-saves.md). | Validate date ranges and identity before replacing an event list or pruning manual labels. A partial response leaves the prior schedule in place. |
| A title edit could fail during the repeated hour at the end of daylight saving time. [Decision 0001](../docs/adr/0001-local-days-and-clock-times.md) separates clock time from the instant of the appointment. | Omit time fields from text-only edits. Preserve each original instant when only the other endpoint changes. |
| The repeat test used the same calculation as the program. | Read the rule as a UTC timestamp and check that adding one second reaches the next local day. |
| The sample service reused the most recent account’s permissions and returned events outside the requested dates. | Associate scopes with the account grant and filter by overlap with the requested interval before splitting results across pages. |
| Six glossary entries exceeded the project’s two-sentence limit. | Shorten the definitions and explain examples in the [Google guide](GOOGLE.md#who-an-appointment-is-for). |

The reviewer also identified three maintainability concerns. The label command now uses `sourceKey`, `eventId` and `memberIds` to identify its arguments. A single function formats the names used on event rows, in details and in the editor. Save confirmation and conflict handling now live together in [GoogleChanges.cs](windows/GoogleChanges.cs).

## Spec

| Finding in the review | Resolution |
| --- | --- |
| An editor and its child dialogs could display private information after access was revoked. | Dismiss the affected editor and its dialogs when the calendar loses access. A temporary outage keeps the draft and disables saving until the next successful refresh. |
| The title, dates or destination could change while Google was receiving an earlier version. | Lock the form during the request and keep it available for review after an unconfirmed write. |
| A date outside the downloaded range could disappear after refresh. | Warn before saving, show the range and confirm that the event was saved to Google. |
| Removing a person could imply that every automatic match was transferred to the chosen person. | Explain which defaults and manual labels transfer and that matching starts again using the remaining names. |
| A local clock time can refer to two different instants. | Verify a Chicago appointment from 06:30 to 07:30 UTC on November 1, 2026. Both endpoints read 1:30 AM locally. A title-only change preserves them and changing the start retains the second end instant. |
| An interrupted import could leave protected pictures outside the album. | After the saved selection unlocks at startup, remove unfinished photo copies while preserving the previous selection. |

The review also caught an overnight touch issue during implementation. The editor now lets someone choose tomorrow before entering a finish time, including when the start is 11:59 PM.

## Follow-up verification

Repeated Windows runs exposed a missed Home tap when removing a member during a calendar refresh. The confirmation now stays open while the protected calendar labels transfer. If this fails after the household change was saved, the display explains which labels to check. The regression test holds the sample calendar refresh open and then exercises the first tap after confirmation.

A trial upgrade in a deep Windows folder also exceeded the file path limit while copying a notice. The installer now stages each file under a short temporary name in its destination folder. The [shortcut test](tests/shortcuts.ps1) opens the desktop link, upgrades the trial while that window stays open, then opens the Start menu link and checks the extracted files.

Automatic Google Photos feeds still require acceptance into [Google’s Ambient API partner program](https://developers.google.com/photos/partner-program/overview). The current connection updates the slideshow from pictures the household selects in the Picker.

The standards review found five documented issues and three maintainability concerns, led by incomplete calendar copies. The requirements review found six issues plus the overnight touch issue fixed during review, led by private details remaining open after revocation.

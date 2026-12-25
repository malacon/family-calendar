# Host Family lists at one address

A Google project accepts sign-ins only from web addresses its owner registered. Every home address is different, so **Family lists** needed a Google project per **Household** even after the display stopped needing one. Released builds now send phones to one shared address, `lists.craigbaker.dev`, registered with Family Calendar's own project.

That address serves static files. It has no server code, database or logs of ours. Groceries and personal weeks still go straight between each phone and the household's Google Drive.

## Considered options

- **A sign-in server for phones.** This would also let a phone sign the display in to Google. Google requires a secret and a fixed return address for that, so our server would handle every family's grant. ADR 0016 rejected this and it still holds. With the shared project, Google sign-in happens on the display. A phone can add a **Calendar link** instead.
- **Keep installing from the display.** This remains for a **Household** with its own Google project.

## Consequences

- Whoever controls the address can change the code phones receive. The deployment needs the same care as an update.
- If the address goes away, installed phones keep working from their saved copy, but new phones can't install.
- Changing the address would separate phones from their unsent changes, so treat it as permanent.

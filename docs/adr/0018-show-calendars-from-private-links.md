# Show calendars from private links

Some people want an appointment on the wall without signing in, and iCloud and Outlook have no sign-in here at all. All three services can publish a calendar at a private iCal address. The display can now read one as a view-only **Calendar source** called a **Calendar link**.

The address works like a password for that calendar. It's stored with the Google sign-ins, protected for the Windows user, and never returns to the dashboard or a phone. A phone with setup access can hand over a link, which suits a long address better than typing at a wall.

The native app fetches the file and removes guests, organizers, alarms and old events before saving it. The dashboard works out repeating events with a small reader of its own. A general library was tried first. Some malformed repeat rules made it loop forever, which would freeze the wall, and it turned 30 February into 2 March. Our reader stops at the last visible date whatever a file says, and it matched the library on hundreds of ordinary rules.

## Consequences

- Links are view-only. Changing an event still needs Google sign-in or the calendar's own app.
- The calendar service decides how quickly a change reaches the link. Google can take several hours.
- Rules by week number or day of the year show only their first date. The common calendars don't create them.
- Someone who gets the link elsewhere can read the calendar. Resetting it at the calendar service is the only way to withdraw it.

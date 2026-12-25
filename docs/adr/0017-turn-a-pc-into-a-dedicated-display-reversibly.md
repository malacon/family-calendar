# Turn a PC into a dedicated display reversibly

The app used to leave Windows startup and power settings alone. A calendar on a wall needs them changed, and few families know where to look. The installer and Settings can now make a PC a **Dedicated display**. The app itself makes the changes, records the previous values first and puts them back when the choice is turned off or the app is uninstalled. It restores only the values it set, so a later change by the owner stays.

Limit the changes to what one Windows account can do without an administrator: open at sign-in, stay awake while plugged in and reopen after a crash.

## Considered options

- **Let the installer change Windows.** Undoing it later would then depend on the uninstaller, and Settings could not offer the choice.
- **Windows kiosk mode.** It locks the PC to one app. It also needs an administrator and particular Windows editions, and takes away the ordinary desktop the family can use today.
- **Sign in to Windows automatically.** This lets a display recover from a power cut on its own. It also stores a password and removes a lock from the PC, so the owner has to set it up in Windows.

## Consequences

- After a restart, someone has to sign in to Windows before the calendar opens.
- A small second process runs beside a **Dedicated display** to reopen it. It gives up after three crashes in quick succession.

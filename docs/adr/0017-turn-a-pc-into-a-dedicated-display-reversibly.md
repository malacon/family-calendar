# Turn a PC into a dedicated display reversibly

The app used to leave Windows startup and power settings alone. A calendar on a wall needs them changed, and few families know where to look. The installer and Settings can now make a PC a **Dedicated display**. The app itself makes the changes, records the previous values first and puts them back when the choice is turned off or the app is uninstalled. It restores only the values it set, so a later change by the owner stays.

Limit the changes to what one Windows account can do without an administrator: open at sign-in, stay awake while plugged in, ignore the power button and lid while plugged in, and reopen after a crash.

## Considered options

- **Let the installer change Windows.** Undoing it later would then depend on the uninstaller, and Settings could not offer the choice.
- **Windows kiosk mode.** It locks the PC to one app. It also needs an administrator and particular Windows editions, and takes away the ordinary desktop the family can use today.
- **Block shutdown while the app is open.** Windows lets people click past the warning, and it gets in the way of updates.
- **Set Windows Update’s active hours.** That needs an administrator, so Settings opens the Windows page instead.
- **Sign in to Windows automatically.** This lets a display recover from a power cut on its own. It also stores a password and removes a lock from the PC, so the owner has to set it up in Windows.

## Consequences

- Someone who presses the power button sees nothing happen. They need the Start menu to shut the PC down.
- A display set up before 0.6.1 has no record of its power button and lid settings, so an update leaves those alone.
- After a restart, someone has to sign in to Windows before the calendar opens.
- A small second process runs beside a **Dedicated display** to reopen it. It gives up after three crashes in quick succession.

# Install only updates signed by the project

A wall display has nobody maintaining it, so an installed copy now updates itself. That means it runs programs from the internet without asking, which is a serious power. Hosting them on GitHub isn't enough protection, because a stolen account could then reach every family's PC.

Each release therefore carries a small file describing one installer: its version, size and SHA-256. The project signs that file with a private key that is never on GitHub. The app contains the public half and refuses anything else. It also refuses an older version, an address outside GitHub and a file that changed after download.

The display checks once a day. It installs between 2 and 5 AM after ten minutes without use, or at any quiet moment once an update has waited two days. It never interrupts an open form. If phones were connected, sharing resumes for the paired ones after the restart.

## Considered options

- **Rely on Windows code signing.** It proves who published a program, but not that the version is newer or intended for these displays. The two signatures are separate and both are useful.
- **Ask before each update.** A calendar in a hallway would collect unanswered questions. Settings offers a switch and **Update now** instead.

## Consequences

- Losing the update key strands installed displays on their version until someone runs a new installer by hand. Keep a copy somewhere safe.
- Only copies installed with the setup program update themselves. Portable copies do not.
- GitHub sees each display's internet address once a day.

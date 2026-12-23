# Give each display an optional home address

A browser needs a stable, trusted origin to remember a pairing, reopen groceries offline and return from Google, and a household should be able to start with a phone camera and a browser. Keep the private Companion and separate installation site from [0007](0007-pair-a-companion-without-sharing-the-windows-host.md) and [0010](0010-share-separate-lists-without-delegating-the-display.md), and serve them from the display on its chosen Private network. With the owner’s agreement, use a random public DNS name for one local IP and prove control through DNS so a browser can trust the connection without installing software or opening the home router.

## Considered options

An overlay network required installation and an account on every phone. A bare local IP with an untrusted certificate would invite warnings and complicate Google returns. A public tunnel would put a third party in the household traffic path. The quick shopping copy remains available without networking.

## Consequences

The provider sees registration metadata, public DNS reveals the random name and private IP, and certificate logs may retain the name. The household depends on the DNS operator, certificate service and router behavior. The address belongs to the display and Windows account. Changing it affects browser storage, pairings and OAuth settings, so preserve pending changes before the move. The [home address specification](../home-address.md) describes setup, withdrawal and recovery.

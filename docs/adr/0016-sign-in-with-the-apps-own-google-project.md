# Sign in with the app's own Google project

Connecting a calendar used to require a Google Cloud project for every **Household**. That stopped most families before they saw an appointment. Released builds now carry one desktop OAuth client that belongs to Family Calendar, so each person only signs in. Sign-ins and calendar copies still stay on the display, and no server of ours sees them.

Google [treats a desktop client as public](https://developers.google.com/identity/protocols/oauth2/native-app), because anyone can extract it from the program. Each sign-in is protected by PKCE and a loopback redirect instead. The client file still stays out of this public repository and is added when the release is built. A build without it asks for a client file, as before.

A client the **Household** already chose keeps priority, because its saved sign-ins only work with that client.

## Considered options

- **One project per household.** This needs no shared quota or Google review. We keep it as an option, but it's too much to ask of most families.
- **A sign-in server.** This could hide the secret. It would also put a service of ours between every family and its calendar.

## Consequences

- One person owns the shared project, its quota and its review by Google. Until that review finishes, Google warns people that the app is unverified and limits sign-in to 100 of them.
- Replacing the client signs out every display that uses it.
- Phones and Family lists use Web clients tied to a web address. Family lists now has [a shared one](0020-host-family-lists-at-one-address.md). Signing the display in from a phone still needs the household's own project.

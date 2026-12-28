# Release a version

Families with the installed app receive each full release automatically, so treat publishing as pushing a program to their PCs.

## Private files

These stay out of the repository. Keep copies in a password manager.

| File in `app/` | What it does | If it's missing |
| --- | --- | --- |
| `google-client.json` | The shared Google sign-in for Windows | Each household needs its own Google project |
| `lists-project.json` | Public settings for the shared Family lists address | That site can't be built |
| `update-key.bin` | Signs updates. Its public half is `windows/UpdateKey.xml` | Installed displays refuse the update |
| `signing.json` | Names the Windows code signing certificate | Windows warns before the installer opens |

`update-key.bin` only opens for the Windows account that made it. **Make a copy now**, before anyone installs a version that trusts it:

```powershell
powershell -ExecutionPolicy RemoteSigned -File scripts\update-key.ps1 -Backup "$env:USERPROFILE\Downloads\update-key.xml"
```

Move that file into a password manager, then delete it from **Downloads** with **Shift+Delete**. Don’t save it to a desktop that OneDrive copies online. On another PC, run the script with `-Restore <file>`. Whoever holds the key can send programs to every installed display. If it's lost, families have to run a new installer by hand.

## Publish

1. Set the version in `package.json`, `windows/FamilyCalendar.cs` and `windows/FamilyCalendar.manifest`. The four-part Windows version must go up, or displays ignore the release.
2. Follow [the Windows test record](TESTING.md).
3. Build and sign:

   ```powershell
   pnpm build:windows
   pnpm build:installer
   pnpm prepare:update
   ```

4. Create a GitHub release tagged `v` plus the version, such as `v0.6.1-preview.1`. Attach `release/FamilyCalendarSetup.exe` and `release/update.json`. Leave **Set as a pre-release** off. Displays only read the latest full release.
5. On one installed display, choose **Settings → Household → Updates → Check for updates**.

**To withdraw a release,** delete it on GitHub before the night. Displays that already installed it need a newer version with the fix, because they never go back.

## Sign for Windows

Windows shows **Windows protected your PC** for an installer it doesn't know. A certificate puts a publisher's name on it. The warning can still appear for a while, until enough people have installed signed copies.

[Azure Artifact Signing](https://learn.microsoft.com/en-us/azure/artifact-signing/) is the simplest option for one person in the US or Canada. It costs [about $10 a month](https://azure.microsoft.com/en-us/pricing/details/artifact-signing/) and needs a paid Azure subscription and an identity check.

1. In the Azure portal, create an **Artifact Signing** account and complete an individual **Public Trust** identity validation.
2. Create a **Public Trust** certificate profile. Give yourself the **Artifact Signing Certificate Profile Signer** role on the account.
3. Install the [Azure CLI](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli-windows) and run `az login`.
4. Save `app/signing.json` with the values from the portal:

   ```json
   {
     "endpoint": "https://eus.codesigning.azure.net",
     "account": "your-account",
     "profile": "your-profile"
   }
   ```

Both builds now sign the app, the installer and the uninstaller. To use a certificate already in Windows, including one on a USB token, save `{ "thumbprint": "…" }` instead. [The signing check](tests/signing.ps1) tests that route with a temporary certificate. The Azure route needs a real account and hasn't been tried.

## Family lists address

Phones install Family lists from `https://lists.craigbaker.dev`. It holds static files on Cloudflare and nothing about any household.

```powershell
pnpm build
pnpm build:lists-site
Set-Location lists-site
pnpm dlx wrangler deploy
```

Deploy this before releasing a build that points phones to it, and again when Family lists changes. Its Google client accepts only this address, and its Picker key works only there.

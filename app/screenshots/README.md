# Refresh the GitHub screenshots

The [project gallery](../../README.md#screenshots) and [illustrated setup guide](../SETUP.md) use the PNG files in this folder. Run the capture command on a Windows PC whenever the interface changes.

## Capture the screens

Use x64 Windows with .NET Framework 4.8, the Microsoft Edge WebView2 Runtime, Node.js 24 and pnpm 11. From the repository root in PowerShell, run

```powershell
Set-Location app
pnpm install --frozen-lockfile
pnpm screenshots
```

The first build downloads the pinned WebView2 and Go SDKs and the certificate library. On later runs, use **`pnpm screenshots`** from `app` to rebuild the test app and replace the images. The installed calendar can stay open. No Google sign-in, client file or desktop capture is needed.

The [capture script](../tests/screenshots.ts) opens a temporary Windows test profile with a fictional family, a fixed date and the bundled sample photos. The [simulated Google service](../tests/google.ts) supplies two example calendars. A second temporary profile pairs with a headless Microsoft Edge browser on the same PC. It uses a generated printed page for the recipe example. The [Family lists test service](../tests/shop.ts) supplies fictitious shopping and personal sheets in a separate browser. The script stops the installation site after confirming offline readiness. Only the app windows are captured. The home address screen uses a simulated Private network and a fictional local IP. Captures need no live registration, camera or public pairing address. Run `node tests/screenshots.ts --home-only` after a test build to refresh only the two Windows phone setup images. The script collects the images in memory and writes them after the screen checks pass. `pnpm screenshots` then makes small WebP copies in `screenshots/guide` for the guide that ships with the app. After a `--home-only` capture, run `pnpm pictures` yourself.

The phone example opens a separate browser context with the initial cookies of the paired tab. The Windows capture waits for **Home Screen linked** and stops the test listener to keep the pairing address and QR code out of the image. The [test reader](../tests/reader-client.ts) simulates sign-in and returns a draft for the generated Summer Soup page. Capturing the setup, consent and review dialogs uses no subscription or private photo.

## Review and publish

1. Open the PNGs in `app/screenshots`. Check that text is legible and that only example data appears. The dashboard images are 1366 × 768. The five phone examples use a 390-pixel-wide browser window. The recipe view is 938 pixels tall and the other views are 972 pixels tall. The examples must omit live addresses and approval codes. The setup images show individual dialogs with enough space to read every field.
2. Preview [the main README](../../README.md) and [the setup guide](../SETUP.md). Select an image to check its full-size link.
3. Review and commit the changed images. From `app`, the following commands stage updates to existing images only.

```powershell
git status --short -- screenshots
git add -u -- 'screenshots/*.png' 'screenshots/guide/*.webp'
git diff --cached --stat
git commit -m "Refresh the Windows screenshots"
git push
```

If Git reports no changes, the images are already current.

## Add another screen

In [screenshots.ts](../tests/screenshots.ts), open the view using the same controls as the Windows tests. Wait for a distinctive element to appear, then call `capture` with a short filename. For a dialog, include its title so the script checks that the right form is open and fits.

```ts
await button(p, 'Agenda').click();
await expect(p.locator('.event-rows')).toBeVisible();
await capture(p, 'agenda');
```

Run `pnpm screenshots` again. Add a relative link and descriptive alt text to the guide that uses the image. For example, the root README would use

```markdown
[![Agenda showing the selected day's appointments.](app/screenshots/agenda.png)](app/screenshots/agenda.png)
```

Stage new files explicitly, for example `git add -- screenshots/agenda.png tests/screenshots.ts ../README.md` from `app`. Keep real accounts, household backups and personal pictures out of the screenshots.

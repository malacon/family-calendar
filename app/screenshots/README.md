# Refresh the GitHub screenshots

The [project gallery](../../README.md#screenshots) and [illustrated setup guide](../SETUP.md) use the PNG files in this folder. Run the capture command on a Windows PC whenever the interface changes.

## Capture the screens

Use x64 Windows with .NET Framework 4.8, the Microsoft Edge WebView2 Runtime, Node.js 24 and pnpm 11. From the repository root in PowerShell, run

```powershell
Set-Location app
pnpm install --frozen-lockfile
pnpm screenshots
```

The first build downloads the WebView2 SDK. On later runs, use **`pnpm screenshots`** from `app` to rebuild the test app and replace the images. The installed calendar can stay open. No Google sign-in, client file or desktop capture is needed.

The [capture script](../tests/screenshots.ts) opens a temporary Windows test profile with a fictional family, a fixed date and the bundled sample photos. The [simulated Google service](../tests/google.ts) supplies two example calendars. Only the test window is captured. The script collects the images in memory and writes them after the screen checks pass.

## Review and publish

1. Open the PNGs in `app/screenshots`. Check that text is legible and that only example data appears. The dashboard images are 1366 × 768. The setup images show individual dialogs with enough space to read every field.
2. Preview [the main README](../../README.md) and [the setup guide](../SETUP.md). Select an image to check its full-size link.
3. Review and commit the changed images. From `app`, the following commands stage updates to existing PNGs only.

```powershell
git status --short -- screenshots
git add -u -- 'screenshots/*.png'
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

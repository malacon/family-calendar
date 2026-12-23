# Share the online reader with devices that add recipes

[Decision 0011](0011-keep-capture-and-inference-on-the-display.md) keeps inference on the display by default. Some handwriting needs a stronger reader than the display can run. Cooks take their photos on a phone, so they need that reader there too. Allow one exception. The household administrator can choose an online reader on the display, using the [Codex CLI](https://developers.openai.com/codex/auth/) or [Claude Code](https://code.claude.com/docs/en/legal-and-compliance) subscription signed in on that PC. Any device whose [Pairing](0007-pair-a-companion-without-sharing-the-windows-host.md) allows recipe photos can use it.

Each reading needs a separate decision about the visible page and the named recipient, made where the cook is reading. The display sends a cleaned copy of that one page and a transcription prompt. Tools that can act on the household stay disabled. The draft gets the same comparison and acceptance as a local reading. Refuse the page if the display has switched readers or cannot verify the subscription. Never fall back to a different provider or API billing, and never send a page twice for a repeated request. Account tokens stay with the official client. A phone receives only the draft. Voice, meal ideas and Demo stay outside this exception.

## Considered options

- **Limit reading to the subscription holder at the display.** We did this first, to keep use with the person who owns the account. We dropped it because a cook had to save the page, walk to the display and reopen the recipe there. The household owner decided that anyone who can add recipes should be able to read them.
- **Add a separate permission for online reading.** This gives finer control over cost. It also adds another switch to pairing for a choice the household treats as part of adding recipes.

## Consequences

- Turning off photo access, revoking the device or turning off the reader ends access.
- An administrator PIN guards each reading at the shared touchscreen. An approved phone does not ask for it.
- Every reading counts toward one person's subscription. Providers may restrict sharing an account, so the guide tells the owner to check their terms.

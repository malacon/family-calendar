import { readFile, writeFile } from 'node:fs/promises';
import { Marked } from 'marked';

const phones = ['companion', 'address', 'household', 'shopping', 'cookbook', 'lists', 'day'].map(
  (name) => 'phone-' + name,
);
// scripts/pictures.mjs makes a small copy of each of these.
export const guidePictures = [
  ...phones,
  'phone-linked',
  'reader-setup',
  'reader-confirm',
  'reader-review',
];

// Build a single offline file from the same guides used in the repository.
// Include only named example screenshots. No local profile or network.
export async function writeGuide() {
  const picture = async (name) =>
    'data:image/webp;base64,' +
    (await readFile('screenshots/guide/' + name + '.webp')).toString('base64');
  const icon = 'data:image/svg+xml;base64,' + (await readFile('assets/icon.svg')).toString('base64');
  const css = await readFile('scripts/guide.css', 'utf8');
  const { version } = JSON.parse(await readFile('package.json', 'utf8'));
  const [connect, address, people, shop, photo, lists, day] = await Promise.all(phones.map(picture));
  const examples = new Map([
    [
      'finish-setup-in-stages',
      [people, 'The household form with names, nicknames and display preferences.'],
    ],
    [
      'share-one-shopping-sheet',
      [
        lists,
        'A shared shopping sheet with three groceries left, lemons in the cart and the list available offline.',
      ],
    ],
    [
      'share-a-personal-week',
      [day, 'My day showing assigned chores and a dinner time in a personal week.'],
    ],
    ['at-the-store', [shop, 'A synced grocery list with four items left and apples in the cart.']],
    [
      'bring-in-a-recipe-or-a-family-photo',
      [photo, 'A printed recipe with separate buttons for reading print and using local AI.'],
    ],
  ]);
  // Let readers compare the Windows dialogs without interrupting the numbered steps.
  async function example(name, alt, caption) {
    return `<figure><img src="${await picture(name)}" alt="${alt}"><figcaption>${caption}</figcaption></figure>`;
  }
  const walkthroughs = new Map([
    [
      'add-a-home-screen-icon-after-pairing',
      `<details><summary>Check the linked phone on Windows</summary>
      ${await example(
        'phone-linked',
        'Kitchen phone listed once with Home Screen linked and Can send photos.',
        'Look under Settings → Phones → Paired devices. The link remains visible when sharing is off.',
      )}</details>`,
    ],
    [
      'read-a-page-with-chatgpt-or-claude',
      `<details><summary>See the reader setup, confirmation and draft</summary>
      ${await example(
        'reader-setup',
        'Cookbook reader showing a ChatGPT sign-in found in Codex CLI.',
        'Choose your provider and save the reader. This example uses a simulated ChatGPT sign-in.',
      )}
      ${await example(
        'reader-confirm',
        'Preview of Summer Soup with Cancel and Send to OpenAI buttons.',
        'Review the whole page. You can still cancel here without sending it.',
      )}
      ${await example(
        'reader-review',
        'The original page beside an editable transcription and an unchecked review box.',
        'Compare the draft with the photo. Correct the text before checking the box and choosing Use corrected text.',
      )}</details>`,
    ],
  ]);
  async function section(file, root) {
    const first = root === 'start';
    const renderer = new Marked({
      renderer: {
        heading({ depth, text, tokens }) {
          const id =
            depth === 1
              ? root
              : text
                  .toLowerCase()
                  .replace(/[^a-z0-9 -]/g, '')
                  .replace(/ /g, '-');
          const level = first ? depth : depth + 1;
          const title =
            first && depth === 1 ? 'Set up Family Calendar' : this.parser.parseInline(tokens);
          const shot = examples.get(id);
          return (
            `<h${level} id="${id}">${title}</h${level}>` +
            (shot ? `<img class="phone" src="${shot[0]}" alt="${shot[1]}">` : '') +
            (walkthroughs.get(id) ?? '')
          );
        },
      },
    });
    const markdown = await readFile(file, 'utf8');
    const html = await renderer.parse(markdown);
    return html.replace(
      /href="(COMPANION|CLOUD|OFFLINE|GOOGLE|PRIVACY)\.md(#[^"]+)?"/g,
      (_, page, anchor) =>
        'href="' + (anchor ?? (page === 'COMPANION' ? '#start' : '#' + page.toLowerCase())) + '"',
    );
  }
  const steps = `<div class="intro">
    <h2>On the Windows display</h2>
    <p>Extract the ZIP and open <strong>Family Calendar.exe</strong> on an x64 PC with .NET Framework 4.8 and Microsoft Edge WebView2.</p>
    <p><strong>First time?</strong> Choose <strong>Demo → Use my household</strong>. Enter names here or choose <strong>Set up on a phone</strong> before typing.</p>
    <p><strong>Already set up?</strong> Open <strong>Settings → Phones → Phone companion</strong>.</p>
  </div>
  <figure><img src="${connect}" alt="The Phone companion dialog on Windows offers Start sharing and How to connect.">
  <figcaption>Connect both devices to your home network. Choose <strong>Start sharing</strong> to review setup.</figcaption></figure>
  <figure><img src="${address}" alt="Review the home address, the local IP and the terms before enabling shared access.">
  <figcaption>The example uses a fictional home network. <a href="#pair-a-phone-or-another-computer">Follow the pairing steps below</a> to approve a device.</figcaption></figure>`;
  const companion = (await section('COMPANION.md', 'start')).replace('</p>', '</p>' + steps);
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<link rel="icon" href="${icon}"><title>Set up Family Calendar</title><style>${css}</style></head>
<body><a class="skip" href="#start">Skip to instructions</a>
<header><img width="40" height="40" src="${icon}" alt=""><strong>Family Calendar</strong><span>Windows ${version}</span></header>
<div class="guide">
<nav aria-label="Guide">
  <a href="#start">Start here</a>
  <a href="#pair-a-phone-or-another-computer">Pair a phone</a>
  <a href="#add-a-home-screen-icon-after-pairing">Add a Home Screen icon</a>
  <a href="#finish-setup-in-stages">Household setup</a>
  <a href="#at-the-store">At the store</a>
  <a href="#assign-a-chore-from-a-paired-phone">Assign a chore</a>
  <a href="#bring-in-a-recipe-or-a-family-photo">Photos &amp; recipes</a>
  <a href="#read-a-page-with-chatgpt-or-claude">ChatGPT or Claude</a>
  <a href="#plan-a-shopping-trip-on-windows">Plan a shopping trip</a>
  <a href="#try-one-page-before-sharing-family-photos">Try a sample recipe</a>
  <a href="#if-something-goes-wrong">Troubleshooting</a>
  <a href="#cloud">Family lists</a>
  <a href="#offline">Offline tools</a>
  <a href="#google">Google setup</a>
  <a href="#sync-groceries-with-google-drive">Google Drive</a>
  <a href="#privacy">Privacy</a>
</nav>
<main>
${companion}
<a class="back" href="#start">Back to start ↑</a>
${await section('CLOUD.md', 'cloud')}
<a class="back" href="#start">Back to start ↑</a>
${await section('OFFLINE.md', 'offline')}
<a class="back" href="#start">Back to start ↑</a>
${await section('GOOGLE.md', 'google')}
<a class="back" href="#start">Back to start ↑</a>
${await section('PRIVACY.md', 'privacy')}
<a class="back" href="#start">Back to start ↑</a>
</main></div></body></html>`;
  await writeFile('build/Start here.html', html);
}

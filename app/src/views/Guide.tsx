import { useState } from 'preact/hooks';
import { useApp, type Page } from '../context.ts';
import { Icon, type Glyph } from '../icons.tsx';
import { Button, Modal } from '../ui.tsx';

type Topic = { icon: Glyph; title: string; heading: string; tips: string[]; page?: Page };

const topics: Topic[] = [
  {
    icon: 'Home',
    title: 'Home',
    page: 'Home',
    heading: 'Start your household',
    tips: [
      'Try the sample plans in Demo. To start fresh, tap Demo on Home, then Use my household. Enter a household name and at least one person, or restore a backup.',
      'Home shows today’s events, your next planned meal and pinned chores. Tap a weekday to see its agenda. Tap the meal to see the plan.',
      'To type on a phone, use Settings → Phones → Phone companion. Connect both devices to your home network. Start sharing, review the secure address, scan the code and compare the six digits before you approve.',
      'In Chrome on iPhone, wait for Synced, then tap Share → Add to Home Screen → Add. Open the new icon on home Wi-Fi. Keep the same pairing on Windows.',
    ],
  },
  {
    icon: 'Calendar',
    title: 'Calendar',
    page: 'Calendar',
    heading: 'Find a day or an event',
    tips: [
      'Tap the month or date range to jump to a date. Swipe the calendar sideways to change months or weeks. Tap Today to return.',
      'Tap a name below the calendar to see their events plus shared events. Everyone shows only shared events. Show all clears the filter.',
      'The magnifying glass searches people, places and notes. Tap an appointment for details. If the calendar allows edits, choose Edit event, Edit occurrence for one date, or Edit series for the whole schedule.',
      'In Edit series, check the first date and time zone. Set Repeat and choose when it ends. Save series asks you to confirm changes to past and future dates. Delete removes only the selected occurrence.',
    ],
  },
  {
    icon: 'repeat',
    title: 'Google',
    heading: 'Connect Google calendars',
    tips: [
      'Open your household on Home. Tap Settings, then Connections → Google calendars. Tap Connect a Google account. Each person signs in through their browser.',
      'In Family calendars, set up Everyone and each person. Choose an existing calendar or create a new one. Home uses the shared calendar. Select a person on Calendar to add to theirs.',
      'Phone sharing lets you give each person viewing or editing access to separate calendars you manage. Check their Google email before confirming. They can accept the invitation on their phone.',
      'In Family calendars → Sync calendar colors, choose Enable colors here or Use phone beside each account. For phone sign-in, set up the Google Web client once, then scan the code on home Wi-Fi and choose the matching account. Leave the code open until the display confirms. Stop syncing leaves the last colors in Google.',
      'Tap Add by a calendar. Choose one or more people or Everyone, then decide whether anyone at this display can edit it. Tap Manage to change those choices or stop showing it.',
      'Names in a title take priority over calendar defaults. Show for lets you choose people for one appointment or an entire series on this display. Automatic follows the series, then the title and calendar. These choices send no invitations.',
      'Tap + Event to create an appointment. Choose a calendar, then Save to Google. Check Google calendars to refresh or reconnect. If offline, you can still read the last complete copy. An unsaved draft stays in the open form.',
      'To move an event, tap Edit event or Edit series and change Google calendar. Check the destination, then confirm. A series moves all past and future dates. Both calendars must allow edits from the same account.',
      'To show an iCloud, Outlook or Google calendar without signing in, copy its private iCal link into Settings → Connections → Calendar links. It’s easier to paste on a paired phone with setup access. These calendars are view-only.',
      'Google checks for updates every ten minutes. The schedule covers the last twelve months and the next eighteen. Earlier appointments saved only on this PC are available under Settings → Backup & demo → Earlier on this PC.',
    ],
  },
  {
    icon: 'Family',
    title: 'Family',
    page: 'Family',
    heading: 'Share chores',
    tips: [
      'Tap Family members to add a person, set a calendar color or enter nicknames. Each circle uses the full calendar color and the first two letters of the name. Tap a used color to see who has it. With more than three people, use the arrows or scroll sideways.',
      'Tap Chore and choose a person. For seven daily checkoffs, set Repeat to Whole week. Choose This week, Next week or a date in another week. Pin the chore to show it on Home when due.',
      'On a connected phone, open My day → Chores for. Choose anyone to see today’s chores, then tap Add chore to assign them another. You can check off only your own chores.',
      'The checkmark is shared between Home and Family. Recurring chores start fresh each day they’re due. Use All chores to find upcoming and completed chores.',
    ],
  },
  {
    icon: 'Lists',
    title: 'Lists',
    page: 'Lists',
    heading: 'Keep a shared list',
    tips: [
      'Tap Item to add a quantity and section. For a longer list, tap Item, then Add several. Type or paste one item per line.',
      'Tap an item to check it off. Use its pencil to change the details. Clear checked removes completed entries after you confirm.',
      'Tap the family note to edit it or rename the list. Recipes always send ingredients to the same grocery list, even after you rename it.',
      'The phone icon beside unchecked groceries gives you a QR copy. For live shopping, pair a browser in Settings → Phones → Phone companion. Wait for Synced and Available offline before heading out.',
    ],
  },
  {
    icon: 'Meals',
    title: 'Meals',
    page: 'Meals',
    heading: 'Plan and shop for the week',
    tips: [
      'For the selected day, tap Add under Breakfast, Lunch or Dinner. Save a quick meal or recipe, then add the next meal. Tap a saved meal and choose Change meal to edit, move or swap it.',
      'In Cookbooks, add pages, read printed text and check quantities against the original. Save ingredients one per line. Use food types, notes and stars to find favorites.',
      'For online reading in your household, choose Settings → Connections → Cookbook reader and sign in to ChatGPT or Claude on this PC. Paired phones that can add recipe photos can use it too. Confirm each page and review the draft before saving.',
      'Add sides and extra portions to any meal. Plan those extras as Leftovers on a later day. Weekly groceries counts a dish when you cook it.',
      'Choose a shopping window in Weekly groceries. Check the sources and pantry staples before you tap Add selected.',
    ],
  },
  {
    icon: 'Photos',
    title: 'Photos',
    page: 'Photos',
    heading: 'Choose your slideshow',
    tips: [
      'In Settings → Display, tap Photo album to add JPEG, PNG or WebP images. Tap a photo to change its caption or remove it from the album.',
      'For Google Photos, choose pictures in the browser. Choose again to add more or replace the Google selection. The slideshow uses protected copies. Removing a picture here leaves the Google original alone.',
      'The first personal photo turns off the sample landscapes. Pictures fit the screen by default. To fill the frame, turn on cropping in Photo album.',
      'By default, the slideshow starts after two idle minutes. Tap once to return. Open editors pause the timer. In manual Photos, swipe to change pictures or tap the picture to leave.',
    ],
  },
  {
    icon: 'expand',
    title: 'Wall display',
    heading: 'Use the landscape screen',
    tips: [
      'The display opens full screen by default. Tap the full-screen icon on Home or press F11. Expand on Calendar hides the bottom menu. Tap Show menu or press Esc to bring it back.',
      'Settings → Display has an Opening view for the first screen and full-screen launch, plus Awake hours. Full-screen launch covers Demo and your household. The app can keep a plugged-in screen awake while it is in front and full screen.',
      'Settings → Household → Updates shows when the calendar last looked for a new version. Updates install overnight on an unused display. Turn them off there if you’d rather choose when.',
      'Windows still controls sign-in and sleep. The app cannot wake a sleeping computer. Press F1 from a dashboard view to return to this guide.',
    ],
  },
  {
    icon: 'history',
    title: 'Backups',
    heading: 'Keep a second copy',
    tips: [
      'To copy household data to another computer, open Settings → Backup & demo → Backup & recovery, then Save backup.',
      'The backup includes chores, lists, meals, recipes, pictures added from files and earlier local events. It has no password. Keep it private.',
      'Restoring a backup replaces those household items. Your Google calendars and Google Photos selection stay separate. Connect them again on a new PC.',
    ],
  },
];

export function Guide() {
  const { page, go } = useApp();
  const [active, setActive] = useState(() => topics.find((t) => t.page === page) ?? topics[0]);
  const target = active.page;
  return (
    <Modal title="Quick guide" className="quick-guide" wide>
      <div class="guide-layout">
        <div class="guide-topics scroll" role="group" aria-label="Guide topics">
          {topics.map((topic) => (
            <button
              type="button"
              key={topic.title}
              aria-pressed={topic === active}
              onClick={() => setActive(topic)}
            >
              <Icon name={topic.icon} />
              {topic.title}
            </button>
          ))}
        </div>
        <section class="guide-text scroll" key={active.title} aria-label={active.heading}>
          <h3>{active.heading}</h3>
          {active.tips.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {target && (
            <Button kind="primary" onClick={() => go(target)}>
              Open {target}
              <Icon name="next" />
            </Button>
          )}
        </section>
      </div>
    </Modal>
  );
}

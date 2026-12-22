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
      'Open Settings on Home to change the clock, week start or household name. Changes in Demo stay separate from your household.',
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
      'Use the magnifying glass to search across people, places and notes. Tap an event to edit it. For a repeating event, choose one occurrence or the entire series.',
    ],
  },
  {
    icon: 'Family',
    title: 'Family',
    page: 'Family',
    heading: 'Share chores',
    tips: [
      'Tap Family members to add a person or change a calendar color. With more than three people, use the arrows or scroll sideways.',
      'Tap Chore, choose a person, and set a due date or repeat pattern. Pin a chore to show it on Home on days it’s due.',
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
    ],
  },
  {
    icon: 'Meals',
    title: 'Meals',
    page: 'Meals',
    heading: 'Plan and shop for the week',
    tips: [
      'Tap the heading to switch between breakfast, lunch and dinner. Select a day to plan a quick meal or choose a recipe. Use Change meal to move or swap meals.',
      'In Cookbooks, save a recipe with its book title, page number or a photo. Enter ingredients one per line. A page photo stays available to read.',
      'Weekly groceries combines ingredients across all three mealtimes. Check quantities, choose what you need, then tap Add selected.',
    ],
  },
  {
    icon: 'Photos',
    title: 'Photos',
    page: 'Photos',
    heading: 'Choose your slideshow',
    tips: [
      'In Settings, tap Photo album to add JPEG, PNG or WebP images. Tap a photo to change its caption or remove it from the album.',
      'The first personal photo turns off the sample landscapes. Pictures fit the screen by default. To fill the frame, turn on cropping in Photo album.',
      'By default, the slideshow starts after two idle minutes. Tap once to return. Open editors pause the timer. In manual Photos, swipe to change pictures or tap the picture to leave.',
    ],
  },
  {
    icon: 'expand',
    title: 'Wall display',
    heading: 'Use the landscape screen',
    tips: [
      'Tap the full-screen icon on Home or press F11. Expand on Calendar hides the bottom menu. Tap Show menu or press Esc to bring it back.',
      'In Settings, open Wall display to choose the opening view and optional awake hours. The app can keep a plugged-in screen awake while it is in front and full screen.',
      'Windows still controls sign-in and sleep. The app cannot wake a sleeping computer. Press F1 from a dashboard view to return to this guide.',
    ],
  },
  {
    icon: 'history',
    title: 'Backups',
    heading: 'Keep a second copy',
    tips: [
      'Saved changes stay in this Windows profile. To take them to another computer, open Settings, then Backup & recovery, then Save backup.',
      'The backup includes your calendar, chores, lists, meals, recipes and pictures. Keep it somewhere private. It is not password protected.',
      'To undo a change, review a previous save or daily copy. Restoring replaces the entire selected calendar. Keep a fresh backup first.',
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

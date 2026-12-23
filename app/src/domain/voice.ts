import { addDays, clock, fmt, isDay, type Day } from './dates.ts';
import { groceryId, newId, type Dashboard } from './model.ts';
import { due, mealAt, mealName } from './planner.ts';

type Command =
  | { kind: 'tomorrow' | 'week' | 'dinner' | 'chores' | 'unknown' }
  | { kind: 'add' | 'finish'; name: string };
type Proposal = { day: Day; text: string; name: string } & (
  { kind: 'purchase'; list: string; reuse?: string } | { kind: 'chore'; id: string; member: string }
);
export type VoicePlan =
  Proposal | { kind: 'calendar'; mode: 'Agenda' | 'Week'; day: Day } | { kind: 'answer'; text: string };

const clean = (s: string) =>
  s
    .trim()
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();
const answer = (text: string): VoicePlan => ({ kind: 'answer', text });

export function confirmed(text: string) {
  return /^(yes|yes,? confirm|confirm)$/.test(clean(text));
}

// One complete utterance at a time. Repeat loops, competing instructions
// and partial matches must not turn into surprising grocery items.
export function parseSpeech(text: string): Command {
  const input = clean(text);
  if (input === 'show tomorrow') return { kind: 'tomorrow' };
  if (input === 'show this week') return { kind: 'week' };
  if (/^what(?:'s| is) for dinner(?: tonight| today)?$/.test(input)) return { kind: 'dinner' };
  if (/^what chores are (?:left|remaining)(?: today)?$/.test(input)) return { kind: 'chores' };
  const add = /^(?:add|put) (.+) (?:to|on) (?:the )?(?:groceries|shopping list|grocery list)$/.exec(
    input,
  );
  const finish = /^(?:mark|set) (.+) (?:complete|done)$/.exec(input);
  const name = (add ?? finish)?.[1];
  if (
    name &&
    name.length <= 80 &&
    /^[\p{L}\p{N}][\p{L}\p{N} &'/-]*$/u.test(name) &&
    !/\b(add|put|mark|delete|cancel|confirm|groceries|shopping list|and then)\b/.test(name)
  ) {
    return { kind: add ? 'add' : 'finish', name: name.charAt(0).toUpperCase() + name.slice(1) };
  }
  return { kind: 'unknown' };
}

export function propose(d: Dashboard, today: Day, command: Command): VoicePlan {
  const owner = (id: string) => d.members.find((person) => person.id === id)?.name ?? 'Family';
  switch (command.kind) {
    case 'tomorrow': {
      const day = addDays(today, 1);
      return isDay(day)
        ? { kind: 'calendar', mode: 'Agenda', day }
        : answer('That date is outside the calendar.');
    }
    case 'week':
      return { kind: 'calendar', mode: 'Week', day: today };
    case 'dinner': {
      const dinner = mealAt(d, today, 'Dinner');
      return answer(
        dinner
          ? mealName(d, dinner) + ' at ' + clock(dinner.time, d.preferences.use24h) + '.'
          : 'No dinner planned for tonight.',
      );
    }
    case 'chores': {
      const remaining = d.chores.filter((c) => due(c, today) && c.doneOn !== today);
      if (!remaining.length) return answer('No chores left today.');
      return answer(remaining.map((c) => owner(c.personId) + ' — ' + c.title).join('. ') + '.');
    }
    case 'add': {
      const list = d.lists.find((l) => l.id === groceryId)!;
      const matches = list.items.filter((i) => clean(i.title) === clean(command.name));
      if (matches.some((item) => !item.done))
        return answer(command.name + ' is already on ' + list.name + '.');
      if (matches.length > 1) return answer('Several items match. Choose one in ' + list.name + '.');
      return {
        kind: 'purchase',
        day: today,
        list: list.name,
        name: command.name,
        reuse: matches[0]?.id,
        text: 'Add ' + command.name + ' to ' + list.name + '?',
      };
    }
    case 'finish': {
      const matches = d.chores.filter((c) => {
        if (!due(c, today)) return false;
        const title = clean(c.title);
        const who = clean(owner(c.personId));
        const name = clean(command.name);
        return name === title || name === who + "'s " + title || name === title + ' for ' + who;
      });
      if (!matches.length) return answer('No matching chore due today.');
      if (matches.length > 1)
        return answer('Several chores match. Include the person’s name or choose one in Family.');
      const chore = matches[0];
      if (chore.doneOn === today) return answer(chore.title + ' is already complete.');
      if (chore.doneOn && chore.doneOn > today) return answer('Check this chore in Family.');
      return {
        kind: 'chore',
        id: chore.id,
        member: chore.personId,
        day: today,
        name: command.name,
        text: 'Mark “' + chore.title + '” complete for ' + owner(chore.personId) + '?',
      };
    }
    default:
      return answer('I didn’t catch a command. Try “Show tomorrow”.');
  }
}

export function planReply(plan: VoicePlan) {
  if (plan.kind === 'calendar')
    return plan.mode === 'Week' ? 'Showing this week.' : 'Showing ' + fmt(plan.day) + '.';
  return plan.text;
}

// Resolve against the saved household again, inside the normal edit lock.
// Never call the toggle action for an already completed chore.
export function commitVoice(d: Dashboard, today: Day, approved: Proposal) {
  const current = propose(d, today, {
    kind: approved.kind === 'purchase' ? 'add' : 'finish',
    name: approved.name,
  });
  if (approved.day !== today || current.kind !== approved.kind || current.text !== approved.text)
    throw Error('The day or item changed. Ask again.');
  if (approved.kind === 'chore') {
    if (current.kind !== 'chore' || current.id !== approved.id || current.member !== approved.member)
      throw Error('Check this chore again.');
    d.chores.find((c) => c.id === approved.id)!.doneOn = today;
  } else {
    if (current.kind !== 'purchase' || current.reuse !== approved.reuse)
      throw Error('Check this list again.');
    const items = d.lists.find((l) => l.id === groceryId)!.items;
    if (approved.reuse) items.find((i) => i.id === approved.reuse)!.done = false;
    else items.push({ id: newId(), title: approved.name, quantity: '', group: '', done: false });
  }
}

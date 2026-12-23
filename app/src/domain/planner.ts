import { displayLabel } from './event-people.ts';
import { addDays, dayNumber, timeKey, weekday, type Day } from './dates.ts';
import {
  groceryId,
  newId,
  palette,
  type CalendarEvent,
  type Chore,
  type Dashboard,
  type Meal,
  type SharedList,
  type Slot,
} from './model.ts';

export function belongsOn(event: CalendarEvent, day: Day) {
  if (day < event.day || (event.until && day > event.until) || event.skip.includes(day)) return false;
  switch (event.repeat) {
    case 'once':
      return day <= (event.lastDay ?? event.day);
    case 'daily':
      return true;
    case 'weekdays':
      return weekday(day) > 0 && weekday(day) < 6;
    case 'weekly':
      return weekday(day) === weekday(event.day);
    case 'monthly':
      return dayNumber(day) === dayNumber(event.day);
    case 'yearly':
      return day.slice(5) === event.day.slice(5);
  }
}

export function forMember(event: CalendarEvent, person: string) {
  return event.personId === person || !!event.google?.people.includes(person);
}

export function eventsOn(d: Dashboard, day: Day, person?: string | null) {
  const start = (e: CalendarEvent) => (e.time && e.google && e.day < day ? '00:00' : (e.time ?? ''));
  const events: CalendarEvent[] = d.events;
  return events
    .filter(
      (e) =>
        (person === undefined || e.personId === null || (person !== null && forMember(e, person))) &&
        belongsOn(e, day),
    )
    .sort((a, b) => start(a).localeCompare(start(b)) || a.title.localeCompare(b.title));
}

// Events are sorted by start time. Ongoing appointments stay in view until
// the end, while a point-in-time reminder lasts for its scheduled minute.
export function currentOrNext(events: CalendarEvent[], time: string, day?: Day) {
  return events.find(
    (event) =>
      event.time &&
      ((day && event.google && event.google.endDay > day) ||
        (event.end ? event.end > time : event.time >= time)),
  );
}

export function eventMember(d: Dashboard, event: CalendarEvent) {
  const member = d.members.find((p) => p.id === event.personId);
  const ids = event.google?.people ?? (member ? [member.id] : []);
  const colors = ids.map((id) => palette[d.members.find((p) => p.id === id)?.color ?? 'Teal']);
  return { name: displayLabel(d.members, ids), primaryName: member?.name, colors };
}

// Detach just one occurrence from a repeating event. The exception stays attached
// to its original date even when the replacement is moved to a different day.
export function skipOccurrence(d: Dashboard, eventId: string, day: Day) {
  const series = d.events.find((e) => e.id === eventId);
  if (series && series.repeat !== 'once' && !series.skip.includes(day)) series.skip.push(day);
}

export function occurrence(event: CalendarEvent, day: Day): CalendarEvent {
  return { ...event, id: newId(), day, repeat: 'once', until: null, skip: [] };
}

export function due(chore: Chore, today: Day) {
  if (chore.start > today) return false;
  switch (chore.repeat) {
    case 'once':
      return chore.doneOn === null || chore.doneOn === today;
    case 'daily':
      return true;
    case 'wholeWeek':
      return today <= addDays(chore.start, 6);
    case 'weekdays':
      return weekday(today) !== 0 && weekday(today) !== 6;
    case 'weekly':
      return weekday(today) === weekday(chore.start);
  }
}

export function toggleChore(d: Dashboard, id: string, today: Day) {
  const chore = d.chores.find((c) => c.id === id);
  if (chore) chore.doneOn = chore.doneOn === today ? null : today;
}

export function homeChores(d: Dashboard, today: Day) {
  return d.chores.filter((c) => c.pinned && due(c, today));
}

export function removeMember(d: Dashboard, id: string, reassignTo: string) {
  if (id === reassignTo || !d.members.some((p) => p.id === reassignTo)) {
    throw new Error('Choose another family member.');
  }
  d.members = d.members.filter((p) => p.id !== id);
  for (const event of d.events) if (event.personId === id) event.personId = reassignTo;
  for (const chore of d.chores) if (chore.personId === id) chore.personId = reassignTo;
}

export function mealName(d: Dashboard, meal: Meal) {
  return d.recipes.find((r) => r.id === meal.recipeId)?.name || meal.title;
}

export function mealAt(d: Dashboard, day: Day, slot: Slot) {
  return d.meals.find((m) => m.day === day && m.slot === slot);
}

export function nextMeal(d: Dashboard, today: Day, time = timeKey()) {
  return d.meals
    .filter((m) => m.day > today || (m.day === today && m.time >= time))
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))[0] as Meal | undefined;
}

export function clearMeal(d: Dashboard, day: Day, slot: Slot) {
  d.meals = d.meals.filter((m) => m.day !== day || m.slot !== slot);
}

export function planMeal(d: Dashboard, meal: Meal) {
  clearMeal(d, meal.day, meal.slot);
  d.meals.push(meal);
}

export function removeRecipe(d: Dashboard, recipeId: string) {
  // Keep planned meals as named meals when their cookbook entry is removed.
  for (const meal of d.meals) {
    if (meal.recipeId !== recipeId) continue;
    meal.title = mealName(d, meal);
    meal.recipeId = null;
  }
  d.recipes = d.recipes.filter((r) => r.id !== recipeId);
}

export function normalizeItem(name: string) {
  return name.trim().toLocaleLowerCase('en-US').replace(/\s+/g, ' ');
}

export type IngredientLine = { name: string; sources: string[] };

// Count matching lines across meals while leaving quantities as written in
// each recipe. Combining differently worded amounts would require a guess.
export function groceryLines(recipes: { name: string; ingredients: string[] }[]) {
  const lines = new Map<string, IngredientLine>();
  for (const recipe of recipes) {
    const seen = new Set<string>();
    for (const text of recipe.ingredients) {
      const key = normalizeItem(text);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const line = lines.get(key) ?? { name: text.trim(), sources: [] };
      line.sources.push(recipe.name);
      lines.set(key, line);
    }
  }
  return Array.from(lines.values());
}

// Use the same matching rules for typed lists and cookbook ingredients.
// If there are older checked duplicates, prefer a still-open item.
export function reviewListItems(list: SharedList, lines: string[]) {
  const existing = new Map<string, SharedList['items'][number]>();
  for (const item of list.items) {
    const key = normalizeItem(item.title);
    if (!existing.has(key) || existing.get(key)?.done) existing.set(key, item);
  }
  const seen = new Set<string>();
  const add: string[] = [];
  const reopen = new Set<string>();
  let present = 0;
  for (const line of lines) {
    const title = line.trim();
    const key = normalizeItem(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const item = existing.get(key);
    if (!item) add.push(title);
    else if (item.done) reopen.add(item.id);
    else present++;
  }
  return { add, reopen, present };
}

export function addListItems(list: SharedList, lines: string[], group: string) {
  const { add, reopen } = reviewListItems(list, lines);
  for (const item of list.items) if (reopen.has(item.id)) item.done = false;
  for (const title of add) {
    list.items.push({ id: newId(), title, quantity: '', group, done: false });
  }
}

export function addIngredients(d: Dashboard, lines: string[]) {
  addListItems(
    d.lists.find((l) => l.id === groceryId)!,
    lines,
    'For meals',
  );
}

export function suggestedDinner(d: Dashboard, today: Day, time: string) {
  return time <= '18:30' && !mealAt(d, today, 'Dinner') ? today : addDays(today, 1);
}

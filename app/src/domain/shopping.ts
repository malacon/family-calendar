import { isDay, type Day } from './dates.ts';
import { dishes } from './dishes.ts';
import {
  ingredientLines,
  ingredientKey,
  stapleName,
  type IngredientLine,
  type IngredientSource,
} from './ingredients.ts';
import { groceryId, newId, slots, type Dashboard, type Slot } from './model.ts';
import { normalizeItem } from './planner.ts';

export type TripDates = { start: Day; end: Day; from: Slot; slots: readonly Slot[] };

export function shoppingTrip(data: Dashboard, dates: TripDates) {
  const meals = data.meals
    .filter(
      (m) =>
        isDay(dates.start) &&
        isDay(dates.end) &&
        m.day >= dates.start &&
        m.day <= dates.end &&
        dates.slots.includes(m.slot) &&
        (m.day !== dates.start || slots.indexOf(m.slot) >= slots.indexOf(dates.from)),
    )
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
  const sources: IngredientSource[] = [];
  const recipes = new Map(data.recipes.map((r) => [r.id, r]));
  let leftovers = 0;
  for (const meal of meals) {
    for (const dish of dishes(meal)) {
      if (dish.leftoverFrom) {
        leftovers++;
        continue;
      }
      if (!dish.recipeId) continue;
      const recipe = recipes.get(dish.recipeId);
      if (!recipe?.ingredients.length) continue;
      sources.push({
        recipe,
        portions: dish.servings ? dish.servings + (dish.extra ?? 0) : undefined,
        when: meal.day + ' · ' + meal.slot,
      });
    }
  }
  return { meals, leftovers, lines: ingredientLines(sources), count: sources.length };
}

export const defaultStaples = [
  'salt',
  'pepper',
  'black pepper',
  'sugar',
  'flour',
  'all-purpose flour',
  'olive oil',
  'vegetable oil',
  'baking powder',
  'baking soda',
];

export function reviewShopping(data: Dashboard, lines: IngredientLine[]) {
  const items = data.lists.find((l) => l.id === groceryId)!.items;
  const staples = new Set((data.staples ?? defaultStaples).map(normalizeItem));
  return lines.map((line) => {
    const key = normalizeItem(line.title);
    const itemKey = ingredientKey(line.title);
    const matches = items.filter((i) => ingredientKey(i.title) === itemKey);
    const exact = matches.filter(
      (i) => !line.quantity || normalizeItem(i.quantity) === normalizeItem(line.quantity),
    );
    // A previous purchase can satisfy only one occurrence of a package.
    // Keep the ordinal even when the user selects a subset of the preview.
    const existing =
      line.occurrence !== undefined
        ? [...exact.filter((i) => !i.done), ...exact.filter((i) => i.done)][line.occurrence]
        : (exact.find((i) => !i.done) ?? exact[0] ?? matches.find((i) => !i.done) ?? matches[0]);
    return {
      ...line,
      staple: staples.has(key) || staples.has(normalizeItem(stapleName(line.title))),
      existing,
      present: !!existing && !existing.done && exact.includes(existing),
      reopen: !!existing && existing.done && exact.includes(existing),
    };
  });
}

export function addShopping(data: Dashboard, selected: IngredientLine[]) {
  const list = data.lists.find((l) => l.id === groceryId)!;
  for (const entry of reviewShopping(data, selected)) {
    if (entry.present) continue;
    if (entry.reopen && entry.existing) entry.existing.done = false;
    else
      list.items.push({
        id: newId(),
        title: entry.title,
        quantity: entry.quantity,
        group: 'For meals',
        done: false,
      });
  }
}

import type { Recipe } from './model.ts';
import * as v from 'valibot';

// A bounded shortlist is useful even without a model. Keep IDs and personal
// content out of the model input and accept only an index from its reply.
export function mealChoices(
  recipes: Recipe[],
  preference: string,
  servings: number | undefined,
  recent: Set<string>,
) {
  const words = [
    ...new Set(
      preference
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 3),
    ),
  ];
  // Match only individual terms the cook supplied. The model never needs
  // the rest of the ingredient list, method, notes, photos or book details.
  const rank = (recipe: Recipe) => {
    const terms = [recipe.name, ...(recipe.tags ?? [])].join(' ').toLowerCase();
    const matches = words.filter((w) => terms.includes(w));
    const food = new Set(
      recipe.ingredients
        .join(' ')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u),
    );
    const ingredients = words.filter((w) => food.has(w) && !matches.includes(w)).slice(0, 6);
    const score =
      matches.length * 15 +
      ingredients.length * 12 +
      (recipe.rating ?? 0) -
      (recent.has(recipe.id) ? 6 : 0);
    return { recipe, score, ingredients };
  };
  const shortlist = recipes
    .map(rank)
    .sort((a, b) => b.score - a.score)
    .slice(0, 18);
  const rows = shortlist.map(({ recipe }) => recipe);
  const clean = (s: string) => s.replace(/[\u0000-\u001f<>]+/g, ' ').trim();
  const lines = rows.map(({ id, name, minutes, servings, tags, rating }, i) => {
    const facts = [
      minutes && minutes + ' min',
      rating && rating + ' stars',
      servings && 'feeds ' + servings,
      ...(tags ?? []).slice(0, 3),
      shortlist[i].ingredients.length && 'contains ' + shortlist[i].ingredients.join(' + '),
      recent.has(id) && 'recent',
    ]
      .filter(Boolean)
      .join(', ');
    return i + 1 + '. ' + clean(name) + (facts ? ' (' + clean(facts) + ')' : '');
  });
  const request =
    'Cookbook:\n' +
    lines.join('\n') +
    '\n\nRequest: ' +
    (clean(preference).slice(0, 200) || 'Choose a favorite for the family') +
    (servings ? ' (' + servings + ' servings)' : '');
  const normalized = clean(preference)
    .toLowerCase()
    .replace(/[.!?]+$/, '');
  const named = rows.filter((row) => {
    const title = row.name.toLowerCase();
    return (
      normalized === title ||
      ['choose ', 'choose the ', 'make ', 'make the ', 'i want '].some(
        (verb) => normalized === verb + title || normalized.startsWith(verb + title + ' with '),
      )
    );
  });
  return { rows, request, expected: named.length === 1 ? named[0] : undefined };
}

export function chooseMeal({ rows, expected }: ReturnType<typeof mealChoices>, reply: string) {
  try {
    const { choice } = v.parse(
      v.strictObject({
        choice: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(rows.length)),
      }),
      JSON.parse(reply),
    );
    if (expected && expected !== rows[choice - 1]) throw Error();
    return rows[choice - 1];
  } catch {
    throw Error('The suggestion didn’t match a saved recipe. Pick one below or try again.');
  }
}

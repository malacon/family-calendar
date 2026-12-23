import type { Recipe } from './model.ts';

export type IngredientSource = {
  recipe: Pick<Recipe, 'name' | 'servings' | 'ingredients'>;
  portions?: number;
  when?: string;
};
export type IngredientLine = {
  title: string;
  quantity: string;
  name: string;
  review: boolean;
  occurrence?: number;
  sources: { recipe: string; original: string; scaled: string; when?: string }[];
};

// Keep fractions exact across serving changes. Only render a string at the edge.
type Amount = { top: bigint; bottom: bigint };
function amount(top: bigint, bottom = 1n): Amount {
  let a = top,
    b = bottom;
  while (b) [a, b] = [b, a % b];
  return { top: top / a, bottom: bottom / a };
}
function format({ top, bottom }: Amount) {
  const whole = top / bottom,
    rest = top % bottom;
  return rest === 0n ? String(whole) : (whole ? whole + ' ' : '') + rest + '/' + bottom;
}
const fractions: Record<string, string> = {
  '¼': '1/4',
  '½': '1/2',
  '¾': '3/4',
  '⅓': '1/3',
  '⅔': '2/3',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
};

// A solitary T and t can mean different measures. Keep ambiguous
// abbreviations separate during both recipe aggregation and list review.
export function ingredientKey(text: string) {
  const title = text.trim().replace(/\s+/g, ' ');
  return /^[\p{N}./⁄∕\s]+\s[tc]\.?\s/iu.test(title) ? title : title.toLocaleLowerCase('en-US');
}

function readAmount(text: string) {
  const match = /^(?:(?:(\d+)\s+)?(\d+)\/(\d+)|(\d*\.?\d+))\s+(.+)$/u.exec(
    text
      .replace(/(\d)\s*[/⁄∕]\s*(?=\d)/gu, '$1/')
      .replace(/[¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]/gu, (c) => ' ' + fractions[c])
      .replace(/(\d)(kg|mg|g|ml|l|oz|lb)\b/i, '$1 $2')
      .trim(),
  );
  if (!match) return;
  const [, whole, num, den, decimal, rest] = match;
  const top = decimal
    ? BigInt(decimal.replace('.', ''))
    : BigInt(whole ?? 0) * BigInt(den) + BigInt(num);
  const bottom = decimal ? 10n ** BigInt(decimal.split('.')[1]?.length ?? 0) : BigInt(den);
  if (!top || !bottom || top > 1000000000n || bottom > 1000000n) return;
  // A second number may be a range or package size. Never guess at those.
  if (
    !/^\p{L}/u.test(rest) ||
    /^[tc]\.?\s/i.test(rest) ||
    /[\d°+×/]|^(?:to|x|at|about)\b|\b(?:or|plus|to taste|as needed|minutes?|mins?|hours?|hrs?|degrees?|seconds?|secs?|fahrenheit|celsius|[fc]|pinch(?:es)?|dash(?:es)?|handfuls?|packages?|pkgs?|packets?|cans?|jars?|box(?:es)?|bags?|cartons?|bottles?)\b/iu.test(
      rest,
    )
  )
    return;
  const measurement = rest.replace(/^(?:fl\.?|fluid)\s*(?:oz|ounces?)\.?\s+/i, 'floz ');
  const parts = /^(\S+?)\.?\s+(.+)$/.exec(measurement);
  const unit = parts && units.get(parts[1].toLowerCase());
  const title = parts && unit ? parts[2].trim() : rest;
  if (!title || title[0] === '(' || title.length > 160) return;
  return { value: amount(top, bottom), unit: unit ?? '', title };
}

const units = new Map<string, string>([['floz', 'fl oz']]);
for (const aliases of [
  'cup cups',
  'tbsp tablespoon tablespoons tbs',
  'tsp teaspoon teaspoons',
  'g gram grams',
  'kg kilogram kilograms',
  'mg milligram milligrams',
  'oz ounce ounces',
  'lb lbs pound pounds',
  'ml milliliter milliliters millilitre millilitres',
  'l liter liters litre litres',
]) {
  const labels = aliases.split(' ');
  for (const label of labels) units.set(label, labels[0]);
}

// Only inflect count nouns whose singular and plural we recognize exactly.
// Keep preparations and compound ingredient names as the cook wrote them.
const countNoun = /^(egg|onion|carrot|lemon|lime|apple|banana|pepper|potato|tomato)(?:es|s)?$/i;
function countName(name: string, value: Amount) {
  const match = countNoun.exec(name);
  if (!match) return name;
  const base = match[1];
  return value.top <= value.bottom ? base : base + (/o$/i.test(base) ? 'es' : 's');
}

// For the pantry prompt only. Never merge or rewrite these literal lines.
export function stapleName(title: string) {
  const plain = title.replace(/,?\s+(?:to taste|as needed|for dusting|for greasing)$/i, '').trim();
  const range =
    /^(?:[\d./¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]+)(?:\s*(?:[-–—]|to)\s*[\d./¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]+)?\s+(\w+)\.?\s+(.+)$/i.exec(
      plain,
    );
  return range && (units.has(range[1].toLowerCase()) || /^[tc]$/i.test(range[1])) ? range[2] : plain;
}

function quantity(value: Amount, unit: string) {
  const suffix = unit === 'cup' && value.top > value.bottom ? 'cups' : unit;
  return [format(value), suffix].filter(Boolean).join(' ');
}

// US cooking measures stay separate from metric measures and from weights.
// A total uses the first dish's unit, so it can be checked against the page.
const measures: Record<string, [string, bigint]> = {
  cup: ['us-volume', 48n],
  'fl oz': ['us-volume', 6n],
  tbsp: ['us-volume', 3n],
  tsp: ['us-volume', 1n],
  lb: ['us-weight', 16n],
  oz: ['us-weight', 1n],
  kg: ['metric-weight', 1000000n],
  g: ['metric-weight', 1000n],
  mg: ['metric-weight', 1n],
  l: ['metric-volume', 1000n],
  ml: ['metric-volume', 1n],
  '': ['count', 1n],
};
type Measured = { value: Amount; unit: string; factor: bigint };
type Row = { line: IngredientLine; key: string; measured?: Measured };

function row({ recipe, portions, when }: IngredientSource, original: string): Row {
  const parsed = recipe.servings ? readAmount(original) : undefined;
  let title = original,
    qty = '',
    dimension = 'literal';
  let measured: Measured | undefined;
  if (parsed) {
    const { value, unit } = parsed;
    const scale =
      portions && recipe.servings ? amount(BigInt(portions), BigInt(recipe.servings)) : amount(1n);
    const scaled = amount(value.top * scale.top, value.bottom * scale.bottom);
    const [group, factor] = measures[unit];
    dimension = group;
    measured = { value: scaled, unit, factor };
    title = unit ? parsed.title : countName(parsed.title, scaled);
    qty = quantity(scaled, unit);
  }
  const name = [qty, title].filter(Boolean).join(' ');
  let identity = ingredientKey(title);
  if (dimension === 'count') identity = identity.replace(countNoun, '$1');
  const line = {
    name,
    title,
    quantity: qty,
    review: !parsed,
    sources: [{ recipe: recipe.name, when, original, scaled: name }],
  };
  return { key: dimension + '|' + identity, line, measured };
}

export function scaledIngredients(dish: IngredientSource) {
  return dish.recipe.ingredients.map((text) => row(dish, text.trim()).line);
}

function combine(current: Row, next: Row) {
  const a = current.measured,
    b = next.measured;
  if (a && b) {
    const total = amount(
      a.value.top * b.value.bottom * a.factor + b.value.top * a.value.bottom * b.factor,
      a.value.bottom * b.value.bottom * a.factor,
    );
    const qty = quantity(total, a.unit);
    if (qty.length > 32) return false;
    a.value = total;
    current.line.quantity = qty;
    if (!a.unit) current.line.title = countName(current.line.title, total);
    current.line.name = qty + ' ' + current.line.title;
  }
  current.line.sources.push(...next.line.sources);
  return true;
}

export function ingredientLines(dishes: IngredientSource[]): IngredientLine[] {
  const groups = new Map<string, Row>();
  const packages = new Map<string, number>();
  const lines: IngredientLine[] = [];
  for (const dish of dishes) {
    const seen = new Set<string>();
    for (const raw of dish.recipe.ingredients) {
      if (!raw.trim()) continue;
      const next = row(dish, raw.trim());
      // An unparsed numeric line still asks for a quantity. Repeating it
      // must use a separate purchase even when the package text is identical.
      if (!next.measured && /\p{N}/u.test(next.line.name)) {
        const occurrence = packages.get(next.key) ?? 0;
        packages.set(next.key, occurrence + 1);
        lines.push({ ...next.line, occurrence });
        continue;
      }
      if (!next.measured && seen.has(next.key)) continue;
      seen.add(next.key);
      const previous = groups.get(next.key);
      if (previous && combine(previous, next)) continue;
      groups.set(next.key, next);
      lines.push(next.line);
    }
  }
  return lines;
}

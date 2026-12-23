// Keep the first spelling of each book or food type in the household.
export function distinctLabels(values: string[]) {
  const names = new Map<string, string>();
  for (const raw of values) {
    const value = raw.trim();
    if (value && !names.has(value.toLowerCase())) names.set(value.toLowerCase(), value);
  }
  return [...names.values()];
}

// Only copy fields we can identify. A page without headings stays editable as
// text, so misread quantities never become ingredients without review.
export function recipeText(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    // OCR can render a printed rule as a long row of underscores. Keep
    // punctuation inside names, ranges and instructions untouched.
    .filter((line) => line && !/^(?:[-_=─━—–]\s*){3,}$/u.test(line));
  const start = lines.findIndex((s) => /^ingredients?\s*:?$/i.test(s));
  const method = lines.findIndex((s) => /^(directions|instructions|method|preparation)\s*:?$/i.test(s));
  const portion = /^(?:serves|servings|yield)\s*:?\s*([1-9]\d{0,2})(?:\s+servings)?$/i;
  const yields = lines.filter((line) => /^(?:serves|servings|yield)\b/i.test(line));
  const match = yields.length === 1 && portion.exec(yields[0]);
  const servings = match ? Number(match[1]) : undefined;
  const yieldLine = match ? lines.indexOf(match[0]) : -1;
  const found = start >= 0 && (method < 0 || start < method);
  const name = found && start > 0 && !yields.includes(lines[0]) && lines[0].length <= 90 ? lines[0] : '';
  const ingredients: string[] = [];
  const directions: string[] = [];
  for (const [index, line] of lines.entries()) {
    if ((!index && name) || index === yieldLine || index === method || (found && index === start))
      continue;
    if (found && index > start && (method < 0 || index < method)) {
      ingredients.push(line.replace(/^(?:[•●▪◦]\s*|[-*]\s+)(?=\S)/, ''));
    } else {
      // Preserve headnotes, page continuations and text without clear headings.
      directions.push(line);
    }
  }
  return { name, servings, ingredients, directions: directions.join('\n') };
}

// The first page can replace a draft. A continuation keeps the existing
// title and yield and appends any corrected ingredients and directions.
export function applyPage(
  draft: { name: string; servings: number | null; directions: string },
  lines: string,
  page: ReturnType<typeof recipeText>,
  append: boolean,
) {
  return {
    fields: {
      name: append && draft.name ? draft.name : page.name || draft.name,
      servings: append && draft.servings ? draft.servings : page.servings || draft.servings,
      directions: append
        ? [draft.directions, page.directions].filter(Boolean).join('\n')
        : page.directions || draft.directions,
    },
    lines: page.ingredients.length
      ? [...(append && lines ? [lines] : []), ...page.ingredients].join('\n')
      : lines,
  };
}

function unusualAmount(line: string): boolean {
  const found =
    /^(?:[•●▪◦*-]\s*)?(\S{1,16}(?:\s+\d+\s*[/⁄∕]\s*\d+)?)\s+(cups?|tablespoons?|teaspoons?|tbsps?|tsps?|ounces?|oz|pounds?|lbs?|grams?|kg|mg|g|ml|liters?|eggs?)\b/i.exec(
      line,
    );
  if (!found) return false;
  const amount = found[1],
    unit = found[2].toLowerCase();
  const fraction = /^(\d+)[/⁄∕](\d+)$/.exec(amount);
  // Do not act on a number or infer a replacement, even when the
  // singular/plural or a dropped space suggests something went wrong.
  return (
    /[¥%?§@#]|\d\p{L}|\p{L}\d/iu.test(amount) ||
    /^[a-z]{1,2}$/i.test(amount) ||
    (fraction !== null && (Number(fraction[1]) >= Number(fraction[2]) || unit === 'cups')) ||
    (/^\d{3,}$/.test(amount) && /^(?:cups?|tablespoons?|teaspoons?|tbsps?|tsps?|eggs?)$/.test(unit)) ||
    (Number(amount) > 1 && /^(?:cup|teaspoon|tablespoon|egg)$/.test(unit))
  );
}

// A believable spoon size can still differ from the source. Include
// the whole line, even in a direction, and never change units here.
const spoon = /(?:^|[^\p{L}'’])(?:tbsps?|tsps?|tablespoons?|teaspoons?|tbls?p?|t)\b/iu;
// Printed fraction glyphs can be read as plausible digits or letters.
// Keep each line verbatim. A cook can jump directly to the source text,
// correct it or confirm that an unusual amount really was printed.
export function uncertainAmounts(text: string, assisted = false) {
  const issues: { text: string; start: number; end: number }[] = [];
  for (const match of text.matchAll(/[^\r\n]+/g)) {
    const line = match[0].trim();
    if (!unusualAmount(line) && !(assisted && (line.includes('[?]') || spoon.test(line)))) continue;
    const start = match.index + match[0].indexOf(line);
    issues.push({ text: line, start, end: start + line.length });
  }
  return issues;
}

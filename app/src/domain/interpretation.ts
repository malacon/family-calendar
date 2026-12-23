// Keep the model's literal transcription visible, including ambiguous marks.
// A card without headings can still become an editable draft. Add only labels
// and leave the text alone when the boundary is unclear.
export function reviewablePage(text: string) {
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 24000 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)
  )
    throw Error('No readable recipe was returned. Try again or enter it by hand.');
  const raw = text.trim().replace(/\r\n?/g, '\n');
  const lines = raw.split('\n');
  const entries = lines.map((line, index) => ({ text: line.trim(), index })).filter((line) => line.text);
  if (entries.length < 3) return raw;
  const amount = /^(?:[•*-]\s*)?(?:\d|[¼½¾⅐-⅞])/u;
  const method =
    /^(?:[([]\s*)?(?:(?:step\s*)?\d+[.)]\s*)?(?:preheat|stir|mix|bake|combine|heat|beat|cream together|whisk|warm|pour|chill|simmer|bring|put|add|roast|cook|melt|boil|place|spread|saute|sauté|fold|blend|fry|rinse|peel|wash|serve|knead|prepare)\b/i;
  const heading = /^(?:directions|instructions|method|preparation)\s*:?$/i;
  const ingredients = entries.findIndex((item) => /^ingredients?\s*:?$/i.test(item.text));
  if (
    ingredients < 0 &&
    (amount.test(entries[0].text) || method.test(entries[0].text) || heading.test(entries[0].text))
  )
    return raw;
  const titleLines = entries[1] && /^(?:serves|servings|yield)\b/i.test(entries[1].text) ? 2 : 1;
  const first = ingredients < 0 ? titleLines : ingredients + 1;
  if (first >= entries.length || (ingredients < 0 && !amount.test(entries[first].text))) return raw;
  const marked = entries.findIndex((item) => heading.test(item.text));
  const boundary =
    marked >= 0 ? marked : entries.findIndex((item, i) => i > first && method.test(item.text));
  if (boundary <= first) return raw;
  if (marked < 0) lines.splice(entries[boundary].index, 0, 'Directions');
  if (ingredients < 0) lines.splice(entries[first].index, 0, 'Ingredients');
  return lines.join('\n');
}

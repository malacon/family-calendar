import type { Member } from './model.ts';

export function displayLabel(members: Member[], memberIds: string[]) {
  return (
    memberIds
      .map((id) => members.find((m) => m.id === id)?.name)
      .filter(Boolean)
      .join(' & ') || 'Everyone'
  );
}

function words(text: string): string[] {
  return (
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLocaleLowerCase('en-US')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

// A single slip in a longer name. Never guess from initials, fragments or
// short names. Require the opening pair so ordinary words rarely become names.
function closeSpelling(a: string, b: string) {
  if (
    b.length < 5 ||
    a.length < 4 ||
    a.slice(0, 2) !== b.slice(0, 2) ||
    Math.abs(a.length - b.length) > 1
  )
    return false;
  let i = 2;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

export function titleMatcher(members: Member[]) {
  // The full name takes priority over a shortened name. Two people may
  // share a first name or nickname, in which case leave it unresolved.
  const names = members
    .flatMap(({ id, name, aliases }) => {
      const full = words(name);
      const variants = [full, ...(aliases ?? []).map(words)];
      if (full.length > 1) variants.push(full.slice(0, 1));
      return variants.filter((parts) => parts.length).map((parts) => ({ id, parts }));
    })
    .sort((a, b) => b.parts.length - a.parts.length);
  const valid = (ids?: string[]): ids is string[] =>
    Array.isArray(ids) && ids.every((id) => members.some((m) => id === m.id));
  return (title: string, defaults?: string | string[] | null, label?: string[], series?: string[]) => {
    const people = new Set<string>();
    let similar = false;
    const tokens = words(title);
    for (let i = 0; i < tokens.length;) {
      const exact = names.filter((m) => m.parts.every((word, n) => word === tokens[i + n]));
      const length = exact[0]?.parts.length ?? 1;
      const possible = exact.length
        ? exact.filter((m) => m.parts.length === length)
        : names.filter((m) => m.parts.length === 1 && closeSpelling(tokens[i], m.parts[0]));
      const ids = new Set(possible.map((m) => m.id));
      if (ids.size === 1) {
        people.add(possible[0].id);
        if (!exact.length) similar = true;
      }
      i += length;
    }
    const ids = Array.isArray(defaults) ? defaults : defaults ? [defaults] : [];
    const fallback = [...new Set(ids)].filter((id) => members.some((m) => m.id === id));
    const inherited = valid(series);
    const automatic = inherited ? series : people.size ? [...people] : fallback;
    const custom = valid(label);
    return {
      automatic,
      people: custom ? label : automatic,
      reason: custom
        ? 'chosen'
        : inherited
          ? 'series'
          : similar
            ? 'similar'
            : people.size
              ? 'title'
              : 'default',
    } as const;
  };
}

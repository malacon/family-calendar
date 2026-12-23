import * as v from 'valibot';

export const sheetMark = v.strictObject({
  rows: v.pipe(v.number(), v.integer(), v.minValue(1)),
  digest: v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/)),
});
export type SheetMark = v.InferOutput<typeof sheetMark>;
export async function fingerprint(lines: string[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(lines));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('');
}

// An app-owned column contains one RAW string per row. Always read formulas
// as literals. An edited prefix must never authorize the next append.
export async function readColumn(
  rows: unknown,
  heading: string,
  label: string,
  limit: number,
  ...marks: (SheetMark | undefined)[]
) {
  if (
    !Array.isArray(rows) ||
    rows.length > limit ||
    rows.some(
      (row) =>
        !Array.isArray(row) || row.length !== 1 || typeof row[0] !== 'string' || row[0].length > 4096,
    ) ||
    rows[0]?.[0] !== heading
  )
    throw Error('Choose an intact Family Calendar ' + label + ' sheet.');
  const lines = rows.map((row) => row[0] as string);
  for (const prior of marks) {
    if (
      prior &&
      (!Number.isSafeInteger(prior.rows) ||
        prior.rows < 1 ||
        lines.length < prior.rows ||
        (await fingerprint(lines.slice(0, prior.rows))) !== prior.digest)
    )
      throw Error(
        'Earlier changes are missing or different. Restore the original ' +
          label +
          ' sheet before syncing.',
      );
  }
  return { lines, mark: { rows: lines.length, digest: await fingerprint(lines) } };
}

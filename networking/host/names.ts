/** Tidies a requested name, or returns null if nothing usable is left. */
export function cleanName(raw: unknown, maxLength: number): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw
    .slice(0, 200)
    .normalize('NFC')
    // Control, invisible and direction-changing characters. The zero-width
    // joiner stays, because family emoji need it.
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Count what people see as characters, so an emoji is never cut in half.
  const letters = [...new Intl.Segmenter().segment(name)].map((s) => s.segment);
  return letters.slice(0, maxLength).join('').trim() || null;
}

/** Adds a number if someone is already using this name: "Dave", "Dave 2"... */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((n) => n.toLocaleLowerCase()));
  if (!used.has(name.toLocaleLowerCase())) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} ${n}`;
    if (!used.has(candidate.toLocaleLowerCase())) return candidate;
  }
}

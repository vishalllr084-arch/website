const wordsOf = (text) => new Set((String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 2));

/** The records whose text shares at least `least` of its words with this text, the closest first. */
export function similarTo(text, records, textOf, { least = 0.5, max = 3 } = {}) {
  const wanted = wordsOf(text);
  if (wanted.size < 2) return [];
  return records.map((record) => {
    const words = wordsOf(textOf(record));
    const shared = [...words].filter((w) => wanted.has(w)).length;
    return { record, shared, score: shared / Math.min(words.size, wanted.size) };
  }).filter((x) => x.shared >= 2 && x.score >= least).sort((a, b) => b.score - a.score || b.shared - a.shared).slice(0, max).map((x) => x.record);
}

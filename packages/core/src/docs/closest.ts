function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (const [row, charA] of Array.from(a).entries()) {
    const current = [row + 1];
    for (const [column, charB] of Array.from(b).entries()) {
      const replace = (previous[column] ?? 0) + (charA === charB ? 0 : 1);
      const insert = (current[column] ?? 0) + 1;
      const remove = (previous[column + 1] ?? 0) + 1;
      current.push(Math.min(replace, insert, remove));
    }
    previous = current;
  }
  return previous.at(-1) ?? 0;
}

/** The most similar word, or undefined when none is close enough to be a typing mistake. */
export function closest(word: string, candidates: readonly string[]): string | undefined {
  // Two swapped letters count as two changes, so short words need at least that margin.
  const limit = word.length < 4 ? 1 : Math.max(2, Math.floor(word.length / 3));
  return candidates
    .map((candidate) => ({
      candidate,
      distance: editDistance(word.toLowerCase(), candidate.toLowerCase()),
    }))
    .filter(({ distance }) => distance <= limit)
    .toSorted((a, b) => a.distance - b.distance)[0]?.candidate;
}

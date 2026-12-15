export async function loadNewestDays<T>(
  fetchPage: (after: T | null, size: number) => Promise<T[]>,
  dateOf: (entry: T) => string,
  days: number,
  maxEntries: number,
): Promise<T[]> {
  const pageSize = Math.min(maxEntries, Math.max(10, days * 5));
  const entries: T[] = [];
  const dates = new Set<string>();
  while (entries.length < maxEntries) {
    const size = Math.min(pageSize, maxEntries - entries.length);
    const page = await fetchPage(entries.at(-1) ?? null, size);
    for (const entry of page) {
      const date = dateOf(entry);
      if (!dates.has(date) && dates.size >= days) return entries;
      dates.add(date);
      entries.push(entry);
    }
    if (page.length < size) return entries;
  }
  return entries;
}

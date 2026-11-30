export type RaffleEntry = {
  id: number;
  name: string;
  email: string;
  phone: string;
  postal_code: string;
  city: string;
  winner_position: number | null;
  accepted_terms_version: string | null;
  terms_accepted_at: string | null;
};

// Counts per city, biggest first; entries without a city (coffee raffle) are
// grouped under the postal code so the breakdown is still useful.
export function placeBreakdown(entries: RaffleEntry[]) {
  const counts = new Map<string, number>();
  for (const e of entries) {
    const place = e.city.trim() || `CP ${e.postal_code}`;
    counts.set(place, (counts.get(place) ?? 0) + 1);
  }
  return [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ca"),
  );
}

export function matches(entry: RaffleEntry, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [entry.name, entry.email, entry.phone, entry.postal_code, entry.city]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

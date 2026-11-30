import { describe, expect, it } from "vitest";
import { matches, placeBreakdown, type RaffleEntry } from "./raffle-entries";

const entry = (over: Partial<RaffleEntry>): RaffleEntry => ({
  id: 1,
  name: "Anna Garcia",
  email: "anna@example.org",
  phone: "600000000",
  postal_code: "25001",
  city: "Lleida",
  winner_position: null,
  accepted_terms_version: null,
  terms_accepted_at: null,
  ...over,
});

describe("raffle entries", () => {
  it("counts entries per city, using the postal code when there is none", () => {
    expect(
      placeBreakdown([
        entry({ city: "Lleida" }),
        entry({ city: "Balaguer" }),
        entry({ city: "Lleida" }),
        entry({ city: "", postal_code: "25300" }),
      ]),
    ).toEqual([
      ["Lleida", 2],
      ["Balaguer", 1],
      ["CP 25300", 1],
    ]);
  });

  it("searches name, email, phone and city ignoring case", () => {
    const anna = entry({});
    expect(matches(anna, "")).toBe(true);
    expect(matches(anna, "  GARCIA ")).toBe(true);
    expect(matches(anna, "lleida")).toBe(true);
    expect(matches(anna, "600000")).toBe(true);
    expect(matches(anna, "pere")).toBe(false);
  });
});

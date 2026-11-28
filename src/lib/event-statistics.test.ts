import { describe, expect, it } from "vitest";
import {
  groupEventStatistics,
  statisticsFieldsFor,
  statisticsRoleGroup,
  statisticsRoleSummary,
  type StatisticsParticipant,
} from "./event-statistics";

describe("groupEventStatistics", () => {
  it("counts repeated responses and normalizes accents, case and whitespace without merging distinct places", () => {
    expect(
      groupEventStatistics({
        location: [
          " Lleida ",
          "LLEIDA",
          "Tàrrega",
          "tarrega",
          "Vilanova de Bellpuig",
          "Vilanova i la Geltrú",
          null,
          "  ",
        ],
      }),
    ).toEqual({
      location: {
        Lleida: 2,
        Tàrrega: 2,
        "Sense especificar": 2,
        "Vilanova de Bellpuig": 1,
        "Vilanova i la Geltrú": 1,
      },
    });
  });
  it("groups studies and already-counted referral responses without losing totals", () => {
    expect(
      groupEventStatistics({
        studies: ["Enginyeria  Informàtica", "enginyeria informatica"],
        how_did_you_meet_us: { Instagram: 3, " instagram ": 2 },
      }),
    ).toEqual({
      studies: { "Enginyeria Informàtica": 2 },
      how_did_you_meet_us: { Instagram: 5 },
    });
  });
  it("preserves institution aliases and groups unknown institution variants", () => {
    expect(
      groupEventStatistics({
        study_center: [
          "UdL",
          "Universitat de Lleida",
          "Example School",
          "example school",
        ],
      }),
    ).toEqual({ study_center: { UdL: 2, "Example School": 2 } });
  });
  it("sorts by descending count and leaves unrelated or malformed fields untouched", () => {
    const result = groupEventStatistics({
      location: ["Barcelona", "Lleida", "Lleida"],
      total: 3,
      studies: [{ name: "x" }],
    }) as Record<string, unknown>;
    expect(Object.keys(result.location as object)).toEqual([
      "Lleida",
      "Barcelona",
    ]);
    expect(result.total).toBe(3);
    expect(result.studies).toEqual([{ name: "x" }]);
    expect(groupEventStatistics(null)).toBe(null);
  });
});

import { participantStatistics } from "./event-statistics";
import { dietaryWarning } from "./dietary";

it("keeps dietary participants attached to each count and preserves original answers", () => {
  const people = [
    {
      id: 1,
      name: "First",
      confirmed_assistance: true,
      food_restrictions: "Lactosa",
    },
    {
      id: 2,
      name: "Second",
      confirmed_assistance: true,
      food_restrictions: " lactosa ",
    },
    { id: 3, confirmed_assistance: true, food_restrictions: null },
    { id: 4, confirmed_assistance: true, food_restrictions: "No" },
    {
      id: 5,
      confirmed_assistance: true,
      food_restrictions: "Gluten i lactosa",
    },
  ];
  const category = participantStatistics([...people, people[0]])[0];
  expect(category.field).toBe("food_restrictions");
  expect(category.groups[0].participants.map((p) => p.id)).toEqual([1, 2, 5]);
  expect(category.groups[0].participants[1].food_restrictions).toBe(
    " lactosa ",
  );
  expect(category.groups.reduce((n, g) => n + g.participants.length, 0)).toBe(
    6,
  );
  expect(category.groups.map((g) => g.label)).toContain("Sense especificar");
  expect(category.groups.map((g) => g.label)).toContain(
    "Sense restriccions declarades",
  );
});

it("only suppresses explicit negative dietary answers", () => {
  for (const value of [null, "", "No", " cap ", "Ninguna."])
    expect(dietaryWarning(value)).toBe("");
  expect(dietaryWarning("No puc prendre lactosa")).toBe(
    "No puc prendre lactosa",
  );
  expect(dietaryWarning("Gluten, fruits secs")).toBe("Gluten, fruits secs");
});

it("excludes unconfirmed people only from catering statistics", () => {
  const categories = participantStatistics([
    { id: 1, confirmed_assistance: true, food_restrictions: "Gluten" },
    { id: 2, confirmed_assistance: false, food_restrictions: "Lactosa" },
    { id: 3, food_restrictions: "Fruits secs" },
  ]);
  expect(
    categories
      .find((c) => c.field === "food_restrictions")
      ?.groups.flatMap((g) => g.participants)
      .map((p) => p.id),
  ).toEqual([1]);
  expect(
    categories.find((c) => c.field === "location")?.groups[0].participants,
  ).toHaveLength(3);
});

describe("statistics by role", () => {
  const person = (
    id: number,
    extra: Partial<StatisticsParticipant>,
  ): StatisticsParticipant => ({ id, ...extra }) as StatisticsParticipant;

  it("groups companies with guests and treats rows without a role as hackers", () => {
    expect(statisticsRoleGroup(person(1, {}))).toBe("hackers");
    expect(statisticsRoleGroup(person(2, { role: "mentor" }))).toBe("mentors");
    expect(statisticsRoleGroup(person(3, { role: "empresa" }))).toBe("guests");
    expect(statisticsRoleGroup(person(4, { role: "convidat" }))).toBe("guests");
    expect(statisticsFieldsFor("mentors")).toEqual(["food_restrictions"]);
    expect(statisticsFieldsFor("hackers")).toContain("studies");
  });

  it("summarises check-ins, meals and activities per role and in total", () => {
    const rows = statisticsRoleSummary([
      person(1, { role: "hacker", checked_in: true, meals: 2, activities: 1 }),
      person(1, { role: "hacker", checked_in: true, meals: 2, activities: 1 }),
      person(2, { role: "hacker", checked_in: false, meals: 0, activities: 0 }),
      person(3, { role: "mentor", checked_in: true, meals: 1, activities: 0 }),
      person(4, { role: "empresa", checked_in: true, meals: 1, activities: 2 }),
      person(5, { role: "convidat", checked_in: false, meals: 0 }),
    ]);
    expect(rows.map((row) => [row.key, row.people, row.checkedIn])).toEqual([
      ["hackers", 2, 1],
      ["mentors", 1, 1],
      ["guests", 2, 1],
      ["total", 5, 3],
    ]);
    expect(rows.at(-1)).toMatchObject({ ate: 3, meals: 4, activities: 3 });
  });

  it("shows unknown activity counts when the backend does not send them", () => {
    expect(statisticsRoleSummary([person(1, {})])[0]).toMatchObject({
      people: 1,
      checkedIn: null,
      meals: null,
    });
  });
});

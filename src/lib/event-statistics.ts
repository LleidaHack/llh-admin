import type { HackerProfile } from "./api";
import { normalizeSearch } from "./search";
import { studyCenter } from "./study-centers";
import { dietaryLabels, groupDietaryResponses } from "./dietary";

export const statisticLabels: Record<string, string> = {
  food_restrictions: "Intoleràncies i restriccions alimentàries",
  location: "Ubicació",
  studies: "Estudis",
  study_center: "Centre d'estudis",
  how_did_you_meet_us: "Com ens has conegut",
};

// Aggregate only known categorical fields, preserving the API and source records.
export function groupEventStatistics(data: unknown): unknown {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  return Object.fromEntries(
    Object.entries(data).map(([field, values]) => {
      if (!(field in statisticLabels)) return [field, values];
      const entries: [unknown, number][] = Array.isArray(values)
        ? values.map((value) => [value, 1])
        : values && typeof values === "object"
          ? (Object.entries(values) as [string, number][])
          : [];
      if (
        !entries.every(
          ([value, count]) =>
            (value == null || typeof value === "string") &&
            typeof count === "number" &&
            Number.isFinite(count) &&
            count >= 0,
        )
      )
        return [field, values];
      if (!Array.isArray(values) && (!values || typeof values !== "object"))
        return [field, values];
      const groups = new Map<string, { label: string; count: number }>();
      if (field === "food_restrictions")
        return [
          field,
          Object.fromEntries(
            groupDietaryResponses(
              entries.map(([value, count]) => ({
                restriction: typeof value === "string" ? value : "",
                count,
              })),
            ).map(({ label, count }) => [label, count]),
          ),
        ];
      for (const [value, count] of entries) {
        const label = statisticValueLabel(field, value);
        const key = normalizeSearch(label);
        const group = groups.get(key);
        if (group) group.count += count;
        else groups.set(key, { label, count });
      }
      return [
        field,
        Object.fromEntries(
          [...groups.values()]
            .sort(
              (a, b) =>
                b.count - a.count || a.label.localeCompare(b.label, "ca"),
            )
            .map(({ label, count }) => [label, count]),
        ),
      ];
    }),
  );
}

export function statisticValueLabel(field: string, value: unknown): string {
  const raw =
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (field === "study_center")
    return studyCenter(raw)?.label ?? "Sense especificar";
  if (!raw || raw === "-" || raw === "null") return "Sense especificar";
  if (
    field === "food_restrictions" &&
    ["no", "none", "cap", "ninguna", "ninguno", "sense restriccions"].includes(
      normalizeSearch(raw),
    )
  )
    return "Sense restriccions";
  return raw;
}

export type StatisticsRole = "hacker" | "mentor" | "empresa" | "convidat";
export type StatisticsParticipant = HackerProfile & {
  id: number;
  confirmed_assistance?: boolean;
  // Only present when requested with ?by_role=true; older backends omit them.
  role?: StatisticsRole;
  checked_in?: boolean;
  meals?: number;
  activities?: number;
};

export const statisticsRoleGroups = [
  { key: "hackers", label: "Hackers", roles: ["hacker"] },
  { key: "mentors", label: "Mentors", roles: ["mentor"] },
  {
    key: "guests",
    label: "Empreses i convidats",
    roles: ["empresa", "convidat"],
  },
] as const satisfies readonly {
  key: string;
  label: string;
  roles: readonly StatisticsRole[];
}[];
export type StatisticsRoleGroup = (typeof statisticsRoleGroups)[number]["key"];

export function statisticsRoleGroup(
  person: StatisticsParticipant,
): StatisticsRoleGroup {
  return (
    statisticsRoleGroups.find((group) =>
      (group.roles as readonly string[]).includes(person.role ?? "hacker"),
    )?.key ?? "hackers"
  );
}

// Registration answers (studies, location...) only exist for hackers; invited
// people only have dietary information.
export function statisticsFieldsFor(group: StatisticsRoleGroup) {
  return group === "hackers"
    ? Object.keys(statisticLabels)
    : ["food_restrictions"];
}

export type RoleSummary = {
  key: StatisticsRoleGroup | "total";
  label: string;
  people: number;
  checkedIn: number | null;
  ate: number | null;
  meals: number | null;
  activities: number | null;
};
export function statisticsRoleSummary(
  participants: StatisticsParticipant[],
): RoleSummary[] {
  const unique = [
    ...new Map(participants.map((person) => [person.id, person])).values(),
  ];
  const hasActivity = unique.some((person) => person.checked_in !== undefined);
  const summarise = (
    key: RoleSummary["key"],
    label: string,
    people: StatisticsParticipant[],
  ): RoleSummary => ({
    key,
    label,
    people: people.length,
    checkedIn: hasActivity ? people.filter((p) => p.checked_in).length : null,
    ate: hasActivity ? people.filter((p) => (p.meals ?? 0) > 0).length : null,
    meals: hasActivity
      ? people.reduce((sum, p) => sum + (p.meals ?? 0), 0)
      : null,
    activities: hasActivity
      ? people.reduce((sum, p) => sum + (p.activities ?? 0), 0)
      : null,
  });
  return [
    ...statisticsRoleGroups.map((group) =>
      summarise(
        group.key,
        group.label,
        unique.filter((person) => statisticsRoleGroup(person) === group.key),
      ),
    ),
    summarise("total", "Total", unique),
  ];
}
export function participantStatistics(participants: StatisticsParticipant[]) {
  const unique = [
    ...new Map(participants.map((person) => [person.id, person])).values(),
  ];
  return Object.keys(statisticLabels).map((field) => {
    const groups = new Map<
      string,
      { label: string; participants: StatisticsParticipant[] }
    >();
    for (const person of unique) {
      if (field === "food_restrictions" && person.confirmed_assistance !== true)
        continue;
      const labels =
        field === "food_restrictions"
          ? dietaryLabels(person.food_restrictions)
          : [statisticValueLabel(field, person[field as keyof HackerProfile])];
      for (const label of labels) {
        const key = normalizeSearch(label);
        const group = groups.get(key) ?? { label, participants: [] };
        group.participants.push(person);
        groups.set(key, group);
      }
    }
    return {
      field,
      label: statisticLabels[field],
      groups: [...groups.values()].sort(
        (a, b) =>
          b.participants.length - a.participants.length ||
          a.label.localeCompare(b.label, "ca"),
      ),
    };
  });
}

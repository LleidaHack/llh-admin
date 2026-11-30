"use client";
import { EventMentors } from "./event-mentors";
import { EventGuests } from "./event-guests";
import { CompanyPortalAccess } from "./company-portal-access";
import { createSequentialMailBatch } from "@/lib/mail-batch";
import { EventCommandCenter } from "./event-command-center";
import { EventOperations, type OperationSection } from "./event-operations";
import { useCanRunCritical } from "@/lib/viewer";
import { confirmDiscardUnsaved, setUnsavedChanges } from "@/lib/unsaved";
import { ParticipantExportTab } from "./participant-export";
import { CreditsExport } from "./credits-export";
import { TeamMemberDialog } from "./user-profile";
import { EventStaffAttendance } from "./event-staff-attendance";
import { useParticipantDetails } from "./use-participant-details";
import {
  createCompanyCatalogueLoader,
  needsCompanyCatalogue,
} from "@/lib/company-catalogue";
import { searchIndex, searchItems } from "@/lib/search";
import { SearchPagination, PAGE_SIZE } from "@/components/search-pagination";
import { useEffect, useState, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Pencil,
  Plus,
  RefreshCw,
  MoreHorizontal,
  Download,
  StickyNote,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import {
  ConfirmDialog,
  EditDialog,
  ErrorBox,
  EmptyBox,
  Loading,
} from "@/components/shared";
import { EventEditor } from "./events";
import {
  StatisticsTab,
  LogisticsTab,
  AcceptedMailsCard,
  MailActions,
  MealCheckIn,
  ParticipantDetailDialog,
} from "./event-insights";
import { DiscordInviteCard } from "./discord-invite-card";
import { TicketsCard, VouchersCard } from "./event-checkin";
import { AuditLogTab } from "./event-audit";
import { toCsv, downloadCsv } from "@/lib/csv";
import { studyCenter } from "@/lib/study-centers";
import {
  request,
  errorMessage,
  fetchCvUrl,
  type EventRecord,
  type Participant,
  type Company,
  type Meal,
  type Team,
} from "@/lib/api";
import { dateLabel, dateTimeLabel, serverDate } from "@/lib/events";
import { cn } from "@/lib/utils";
const eventMenu = [
  { label: "En directe", items: [["status", "Estat de l’esdeveniment"]] },
  {
    label: "Participants",
    items: [
      ["participants", "Inscripcions"],
      ["teams", "Equips"],
      ["checkin", "Assistència"],
      ["staff-attendance", "Staff"],
      ["mentors", "Mentors"],
      ["guests", "Convidats"],
      ["company-tickets", "Entrades d’empresa"],
    ],
  },
  {
    label: "Jornada",
    items: [
      ["activities", "Agenda i activitats"],
      ["meals", "Àpats i rondes"],
      ["coins", "LleidaCoins"],
      ["prizes", "Premis"],
      ["logistics", "Logística"],
    ],
  },
  {
    label: "Projectes i jurat",
    items: [
      ["challenges", "Reptes"],
      ["devpost", "Projectes"],
      ["rooms", "Sales i horaris"],
      ["judging", "Torns de presentació"],
      ["company-portal", "Portal d’empreses"],
    ],
  },
  {
    label: "Comunicació",
    items: [
      ["live", "Pàgina Live"],
      ["alerts", "Avisos Live i Discord"],
      ["comms", "Correu als participants"],
    ],
  },
  {
    label: "Administració",
    items: [
      ["settings", "Informació"],
      ["sponsors", "Patrocinadors"],
      ["statistics", "Estadístiques"],
      ["export", "Exportar"],
      ["audit", "Historial d’inscripcions"],
      ["operation-audit", "Traçabilitat"],
    ],
  },
];
const standaloneOperations: { value: string; section: OperationSection }[] = [
  { value: "live", section: "live" },
  { value: "activities", section: "activities" },
  { value: "challenges", section: "challenges" },
  { value: "devpost", section: "devpost" },
  { value: "rooms", section: "rooms" },
  { value: "judging", section: "judging" },
  { value: "coins", section: "coins" },
  { value: "prizes", section: "prizes" },
  { value: "alerts", section: "alerts" },
  { value: "operation-audit", section: "audit" },
];
// Sponsor tiers shared with the HackEPS frontend: 0 = highest.
const TIERS = [
  { value: 0, label: "Supreme" },
  { value: 1, label: "Challenger" },
  { value: 2, label: "Premium" },
  { value: 3, label: "Supporter" },
  { value: 4, label: "Inferior" },
];
// Newer backends send has_cv instead of the whole base64 CV.
const hasCv = (p: Participant) => p.has_cv ?? !!p.cv?.trim();
const STATUS_ORDER: Record<string, number> = {
  pending: 0,
  accepted: 1,
  rejected: 2,
  cancelled: 3,
};
const STATUS_LABELS: Record<string, string> = {
  accepted: "Acceptat",
  pending: "Pendent",
  rejected: "Rebutjat",
  cancelled: "Plaça cancel·lada",
};
const NO_CENTER = "__none__";
// Extra status filters for accepted participants and their mail confirmation.
const CONFIRMATION_FILTERS: Record<string, string> = {
  "accepted-confirmed": "Acceptats · confirmats",
  "accepted-unconfirmed": "Acceptats · sense confirmar",
};
function matchesStatus(p: Participant, filter: string) {
  if (filter === "accepted-confirmed")
    return p.status === "accepted" && !!p.confirmed_assistance;
  if (filter === "accepted-unconfirmed")
    return p.status === "accepted" && !p.confirmed_assistance;
  return !filter || p.status === filter;
}
const SORTS = {
  oldest: "Ordre d'inscripció (més antics primer)",
  newest: "Ordre d'inscripció (més recents primer)",
  name: "Nom (A–Z)",
  "name-desc": "Nom (Z–A)",
  status: "Estat (pendents primer)",
  email: "Correu electrònic",
} as const;
type ParticipantSort = keyof typeof SORTS;
const byName = new Intl.Collator("ca", { sensitivity: "base" }).compare;
const noVisibleParticipants: Participant[] = [];
// The server list follows registration order, so its index breaks ties and
// orders registrations made before registered_at was recorded.
function sortParticipants(list: Participant[], sort: ParticipantSort) {
  const ranked = list.map((p, index) => ({ p, index }));
  const time = (p: Participant) =>
    p.registered_at ? serverDate(p.registered_at).getTime() : -Infinity;
  const compare = {
    oldest: (a: Participant, b: Participant) => time(a) - time(b) || 0,
    newest: (a: Participant, b: Participant) => time(b) - time(a) || 0,
    name: (a: Participant, b: Participant) => byName(a.name, b.name),
    "name-desc": (a: Participant, b: Participant) => byName(b.name, a.name),
    status: (a: Participant, b: Participant) =>
      (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3),
    email: (a: Participant, b: Participant) => byName(a.email, b.email),
  }[sort];
  return ranked
    .sort(
      (a, b) =>
        compare(a.p, b.p) ||
        (sort === "newest" ? b.index - a.index : a.index - b.index),
    )
    .map(({ p }) => p);
}

export function EventDetail({
  id,
  onBack,
  reloadEvents,
}: {
  id: number;
  onBack: () => void;
  reloadEvents: () => Promise<void>;
}) {
  // Deleting/unlinking records is superadmin-only on the backend.
  const critical = useCanRunCritical();
  const [event, setEvent] = useState<EventRecord>(),
    [participants, setParticipants] = useState<Participant[]>([]),
    [teams, setTeams] = useState<Team[]>([]),
    [sponsors, setSponsors] = useState<Company[]>([]),
    [companies, setCompanies] = useState<Company[] | null>(null),
    [meals, setMeals] = useState<Meal[]>([]);
  const [loadCompanyCatalogue] = useState(() =>
    createCompanyCatalogueLoader(() => request<Company[]>("/v1/company/all")),
  );
  const [companiesLoading, setCompaniesLoading] = useState(false);
  const [companiesError, setCompaniesError] = useState("");
  const [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState(false),
    [mealEditor, setMealEditor] = useState<Meal | "new" | null>(null),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0),
    [sort, setSort] = useState<ParticipantSort>("oldest"),
    [statusFilter, setStatusFilter] = useState(""),
    [centerFilter, setCenterFilter] = useState(""),
    [minorsOnly, setMinorsOnly] = useState(false),
    [selected, setSelected] = useState<Set<number>>(new Set()),
    [auditVersion, setAuditVersion] = useState(0),
    [companyId, setCompanyId] = useState(""),
    [detail, setDetail] = useState<Participant | null>(null),
    [teamMember, setTeamMember] = useState<Team["members"][number] | null>(
      null,
    ),
    [code, setCode] = useState("");
  const [activeSection, setActiveSection] = useState("status");
  const [topbarSlot, setTopbarSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setTopbarSlot(document.getElementById("topbar-slot"));
  }, []);
  const [lastSections, setLastSections] = useState<Record<string, string>>({});
  const activeGroup = eventMenu.find((group) =>
    group.items.some(([value]) => value === activeSection),
  )!;
  const selectSection = (value: string) => {
    if (value !== activeSection && !confirmDiscardUnsaved()) return;
    setUnsavedChanges(false);
    setActiveSection(value);
    const group = eventMenu.find((group) =>
      group.items.some(([key]) => key === value),
    );
    if (group)
      setLastSections((previous) => ({ ...previous, [group.label]: value }));
  };
  const [confirmation, setConfirmation] = useState<{
    title: string;
    description: string;
    run: () => Promise<void>;
  } | null>(null);
  const [cvUrl, setCvUrl] = useState<string | null>(null);
  const [mailFor, setMailFor] = useState<Participant | null>(null);
  const load = useCallback(async () => {
    try {
      const results = await Promise.allSettled([
        request<EventRecord>(`/v1/event/${id}`),
        request<{ participants: Participant[] }>(
          `/v1/event/${id}/hackers_participants_list`,
        ),
        request<{ groups: Team[] }>(
          `/v1/event/${id}/groups?include_images=false`,
        ),
        request<Company[]>(`/v1/event/${id}/sponsors`),
        request<Meal[]>(`/v1/event/${id}/meals`),
      ]);
      setError("");
      const [e, p, g, s, m] = results;
      if (e.status === "fulfilled") setEvent(e.value);
      if (p.status === "fulfilled") setParticipants(p.value.participants);
      setAuditVersion((v) => v + 1);
      if (g.status === "fulfilled") setTeams(g.value.groups);
      if (s.status === "fulfilled") setSponsors(s.value);
      if (m.status === "fulfilled") setMeals(m.value);
      const failed = results.filter((r) => r.status === "rejected");
      if (failed.length) throw (failed[0] as PromiseRejectedResult).reason;
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id]);
  const loadCompanies = useCallback(
    async (refresh = false) => {
      setCompaniesLoading(true);
      setCompaniesError("");
      try {
        setCompanies(await loadCompanyCatalogue(refresh));
      } catch (error) {
        setCompaniesError(errorMessage(error));
      } finally {
        setCompaniesLoading(false);
      }
    },
    [loadCompanyCatalogue],
  );
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (needsCompanyCatalogue(activeSection)) void loadCompanies();
  }, [activeSection, loadCompanies]);
  // After accepting/rejecting only the registrations change: skip reloading
  // sponsors, companies, meals and teams.
  const loadParticipants = useCallback(async () => {
    try {
      const result = await request<{ participants: Participant[] }>(
        `/v1/event/${id}/hackers_participants_list`,
      );
      setParticipants(result.participants);
      setAuditVersion((v) => v + 1);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);
  async function action(path: string, method = "PUT", body?: unknown) {
    setBusy(true);
    setError("");
    try {
      await request(path, method, body);
      await load();
      await reloadEvents();
      toast.success("Canvis desats");
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function openCv(hackerId: number) {
    try {
      const url = await fetchCvUrl(hackerId);
      setCvUrl(url); // mostra el PDF en un modal inline (evita el bloqueig de popups)
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }
  function closeCv() {
    if (cvUrl) URL.revokeObjectURL(cvUrl);
    setCvUrl(null);
  }
  async function resendMail(
    kind: "accepted" | "reset" | "verify",
    p: Participant,
  ) {
    try {
      if (kind === "accepted")
        await request(`/v1/event/${id}/resend-accepted-mail/${p.id}/`, "GET");
      else if (kind === "reset")
        await request(
          `/v1/auth/reset-password?email=${encodeURIComponent(p.email)}`,
          "POST",
        );
      else
        await request(
          `/v1/auth/resend-verification?email=${encodeURIComponent(p.email)}`,
          "POST",
        );
      toast.success("Correu reenviat");
      setMailFor(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }
  const confirm = (title: string, path: string, method = "PUT") =>
    setConfirmation({
      title,
      description: "Aquest canvi s'aplicarà a l'esdeveniment seleccionat.",
      run: async () => {
        await request(path, method);
        await loadParticipants();
      },
    });
  const index = useMemo(
    () =>
      searchIndex(
        participants,
        (p) => `${p.name} ${p.email} ${p.nickname || ""}`,
      ),
    [participants],
  );
  const centers = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const p of participants) {
      const center = studyCenter(p.study_center);
      if (!center) continue;
      const entry = counts.get(center.key) ?? { label: center.label, count: 0 };
      entry.count += 1;
      counts.set(center.key, entry);
    }
    return [...counts]
      .map(([key, entry]) => ({ key, ...entry }))
      .sort((a, b) => b.count - a.count || byName(a.label, b.label));
  }, [participants]);
  const filtered = useMemo(
    () =>
      sortParticipants(
        searchItems(index, query).filter(
          (p) =>
            matchesStatus(p, statusFilter) &&
            (!minorsOnly || p.is_minor === true) &&
            (!centerFilter ||
              (centerFilter === NO_CENTER
                ? !studyCenter(p.study_center)
                : studyCenter(p.study_center)?.key === centerFilter)),
        ),
        sort,
      ),
    [index, query, sort, statusFilter, centerFilter, minorsOnly],
  );
  const selectedParticipants = participants.filter((p) => selected.has(p.id));
  function bulk(kind: "accept" | "reject") {
    const targets = selectedParticipants.filter((p) =>
      kind === "accept"
        ? p.status !== "accepted" && p.status !== "cancelled"
        : p.status === "pending",
    );
    if (!targets.length) {
      toast.error(
        kind === "accept"
          ? "Tots els seleccionats ja estan acceptats."
          : "Només es poden rebutjar inscripcions pendents.",
      );
      return;
    }
    setConfirmation({
      title: `${kind === "accept" ? "Acceptar" : "Rebutjar"} ${targets.length} ${targets.length === 1 ? "inscripció" : "inscripcions"}`,
      description:
        kind === "accept"
          ? "Cada participant rebrà el correu d'acceptació."
          : "Les inscripcions seleccionades passaran a rebutjades.",
      run: async () => {
        const failed: string[] = [];
        // One by one: each acceptance sends a mail and checks capacity.
        for (const p of targets) {
          try {
            await request(`/v1/event/${id}/${kind}/${p.id}`, "PUT");
          } catch (e) {
            failed.push(`${p.name}: ${errorMessage(e)}`);
          }
        }
        setSelected(new Set());
        await loadParticipants();
        if (failed.length)
          throw new Error(
            `${targets.length - failed.length} fets, ${failed.length} amb error. ${failed.join(" · ")}`,
          );
      },
    });
  }
  const unconfirmed = participants.filter(
    (p) => p.status === "accepted" && p.confirmed_assistance === false,
  );
  function resendUnconfirmed() {
    const targets = [...unconfirmed];
    const batch = createSequentialMailBatch(targets, async (participant) => {
      await request(
        `/v1/event/${id}/resend-accepted-mail/${participant.id}/`,
        "GET",
      );
    });
    setConfirmation({
      title: `Reenviar el correu a ${targets.length} participants`,
      description:
        "S'enviaran un a un als acceptats sense confirmar. Mantén aquesta finestra oberta fins que acabi. Si un enviament falla, el procés s'aturarà per evitar duplicats.",
      run: async () => {
        setBusy(true);
        try {
          await batch((sent, total) => {
            setConfirmation(
              (current) =>
                current && {
                  ...current,
                  description: `Correus processats: ${sent} de ${total}. Mantén aquesta finestra oberta.`,
                },
            );
          });
          toast.success(`Correus processats: ${targets.length}`);
        } finally {
          setBusy(false);
        }
      },
    });
  }

  const [reminderQueue, setReminderQueue] = useState<{
    pending: number;
    queued: number;
    checking: number[];
  } | null>(null);
  const [reminderVersion, setReminderVersion] = useState(0);
  const [queueError, setQueueError] = useState(false);
  useEffect(() => {
    if (activeSection !== "comms") return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    setReminderQueue(null);
    async function refresh() {
      try {
        const status = await request<NonNullable<typeof reminderQueue>>(
          `/v1/event/${id}/release-reminders`,
        );
        if (active) {
          setReminderQueue(status);
          setQueueError(false);
        }
      } catch {
        if (active) {
          setReminderQueue(null);
          setQueueError(true);
        }
      } finally {
        if (active) timer = setTimeout(refresh, 10000);
      }
    }
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeSection, id, reminderVersion]);
  function sendReleaseReminders() {
    if (!reminderQueue?.pending) return;
    setConfirmation({
      title: `Programar el recordatori per a ${reminderQueue.pending} participants`,
      description:
        "El servidor enviarà els recordatoris pendents als acceptats amb assistència confirmada, independentment dels filtres. No es cancel·la cap plaça. Un cop confirmada la programació, pots tancar aquesta finestra.",
      run: async () => {
        setBusy(true);
        try {
          await request(`/v1/event/${id}/release-reminders`, "POST");
          toast.success("Programació registrada. Ja pots tancar la finestra.");
        } finally {
          setReminderVersion((version) => version + 1);
          setBusy(false);
        }
      },
    });
  }

  function exportCsv() {
    const rows = filtered.map((p) => [
      p.id,
      p.name,
      p.email,
      STATUS_LABELS[p.status] || p.status,
      p.status === "accepted" ? (p.confirmed_assistance ? "Sí" : "No") : "",
      studyCenter(p.study_center)?.label ?? "",
      p.study_center,
      p.registered_at,
      p.release_reminder_sent_at ?? "",
      hasCv(p) ? "Sí" : "No",
      p.notes_count ?? 0,
      p.age_at_event ?? "",
      p.is_minor == null ? "Desconegut" : p.is_minor ? "Sí" : "No",
    ]);
    downloadCsv(
      `inscripcions-${event?.name ?? id}.csv`.replace(/[^\w.-]+/g, "_"),
      toCsv([
        [
          "ID",
          "Nom",
          "Correu",
          "Estat",
          "Assistència confirmada",
          "Centre d'estudis",
          "Centre d'estudis (com l'han escrit)",
          "Data d'inscripció",
          "Recordatori d’alliberar plaça enviat",
          "CV",
          "Notes",
          "Edat a l’inici de l’esdeveniment",
          "Menor",
        ],
        ...rows,
      ]),
    );
  }
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1),
  );
  const visible = useMemo(
    () =>
      filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE),
    [filtered, currentPage],
  );
  const visibleParticipants = useParticipantDetails(
    id,
    activeSection === "participants" ? visible : noVisibleParticipants,
  );
  if (loading) return <Loading />;
  if (!event)
    return (
      <>
        <ErrorBox error={error} />
        <Button variant="outline" onClick={onBack}>
          Tornar als esdeveniments
        </Button>
      </>
    );
  const companyCatalogueFeedback = (
    <>
      {companiesLoading && <p role="status">Carregant empreses…</p>}
      <ErrorBox error={companiesError} />
      {companiesError && (
        <Button
          variant="outline"
          disabled={companiesLoading}
          onClick={() => void loadCompanies(true)}
        >
          Tornar a carregar les empreses
        </Button>
      )}
    </>
  );
  return (
    <div className="flex flex-col gap-6">
      {topbarSlot && createPortal(event.name, topbarSlot)}
      <ErrorBox error={error} />
      <Tabs
        value={activeSection}
        onValueChange={selectSection}
        className="pb-24 md:pb-0"
      >
        <div
          className={cn(
            "sticky top-0 z-20 bg-background py-3 md:hidden",
            activeGroup.items.length < 2 && "hidden",
          )}
        >
          <label className="text-sm font-medium">
            {activeGroup.label}
            <NativeSelect
              aria-label="Secció de gestió"
              value={activeSection}
              onChange={(e) => selectSection(e.target.value)}
            >
              {activeGroup.items.map(([key, label]) => (
                <NativeSelectOption key={key} value={key}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        </div>
        <nav
          aria-label="Navegació mòbil de l’esdeveniment"
          className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background p-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
        >
          {eventMenu.map((group, index) => (
            <Button
              className="min-h-12 min-w-0 flex-1 px-1 text-[11px]"
              key={group.label}
              variant={activeGroup.label === group.label ? "default" : "ghost"}
              aria-pressed={activeGroup.label === group.label}
              onClick={() =>
                selectSection(lastSections[group.label] || group.items[0][0])
              }
            >
              {
                [
                  "Estat",
                  "Persones",
                  "Jornada",
                  "Projectes",
                  "Comunic.",
                  "Més",
                ][index]
              }
            </Button>
          ))}
        </nav>
        <nav
          aria-label="Àrees de gestió de l’esdeveniment"
          className="hidden flex-wrap gap-2 border-b pb-4 md:flex"
        >
          {eventMenu.map((group) => (
            <Button
              key={group.label}
              variant={
                activeGroup.label === group.label ? "default" : "outline"
              }
              aria-pressed={activeGroup.label === group.label}
              onClick={() =>
                selectSection(lastSections[group.label] || group.items[0][0])
              }
            >
              {group.label}
            </Button>
          ))}
        </nav>
        <TabsList
          aria-label={activeGroup.label}
          className={cn(
            "mt-2 hidden h-auto max-w-full flex-wrap justify-start gap-1 bg-transparent p-0 md:flex",
            activeGroup.items.length < 2 && "md:hidden",
          )}
        >
          {activeGroup.items.map(([value, label]) => (
            <TabsTrigger
              className="min-h-10 flex-none px-3"
              key={value}
              value={value}
            >
              {label}
              {value === "participants"
                ? ` (${participants.length})`
                : value === "teams"
                  ? ` (${teams.length})`
                  : ""}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="staff-attendance" className="pt-4">
          <EventStaffAttendance key={id} eventId={id} />
        </TabsContent>
        <TabsContent value="mentors" className="pt-4">
          <EventMentors base={`/v1/operations/${id}`} />
        </TabsContent>
        <TabsContent value="guests" className="pt-4">
          <EventGuests id={id} />
        </TabsContent>
        <TabsContent value="company-tickets" className="pt-4">
          <EventGuests id={id} kind="empresa" />
        </TabsContent>
        <TabsContent value="company-portal" className="space-y-4 pt-4">
          {companyCatalogueFeedback}
          <CompanyPortalAccess
            id={id}
            companies={companies ?? []}
            companiesLoading={companiesLoading || companies === null}
          />
        </TabsContent>
        <TabsContent value="participants" className="flex flex-col gap-4 pt-4">
          <div className="page-heading">
            <div className="flex flex-wrap gap-2">
              <NativeSelect
                aria-label="Ordenar les inscripcions"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as ParticipantSort);
                  setPage(0);
                }}
              >
                {Object.entries(SORTS).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={minorsOnly}
                  onChange={(e) => {
                    setMinorsOnly(e.target.checked);
                    setPage(0);
                  }}
                />
                Només menors (
                {participants.filter((p) => p.is_minor === true).length})
              </label>
              <NativeSelect
                aria-label="Filtrar per estat"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(0);
                }}
              >
                <NativeSelectOption value="">
                  Tots els estats
                </NativeSelectOption>
                {Object.entries({
                  ...STATUS_LABELS,
                  ...CONFIRMATION_FILTERS,
                }).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <NativeSelect
                aria-label="Filtrar per centre d'estudis"
                value={centerFilter}
                onChange={(e) => {
                  setCenterFilter(e.target.value);
                  setPage(0);
                }}
              >
                <NativeSelectOption value="">
                  Tots els centres
                </NativeSelectOption>
                <NativeSelectOption value={NO_CENTER}>
                  Sense centre
                </NativeSelectOption>
                {centers.map((center) => (
                  <NativeSelectOption key={center.key} value={center.key}>
                    {center.label} ({center.count})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Input
                aria-label="Cercar participants"
                placeholder="Cercar per nom, correu o àlies…"
                className="sm:max-w-xs"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
              />
              <Button
                variant="outline"
                disabled={!filtered.length}
                onClick={exportCsv}
              >
                <Download data-icon="inline-start" />
                CSV
              </Button>
              <CreditsExport eventId={id} />
            </div>
          </div>
          {selected.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded border p-3">
              <span className="text-sm">
                {selected.size}{" "}
                {selected.size === 1 ? "seleccionat" : "seleccionats"}
              </span>
              <Button size="sm" disabled={busy} onClick={() => bulk("accept")}>
                Acceptar
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => bulk("reject")}
              >
                Rebutjar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelected(new Set())}
              >
                Treure la selecció
              </Button>
            </div>
          )}
          {filtered.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar tots els resultats filtrats"
                      checked={
                        filtered.length > 0 &&
                        filtered.every((p) => selected.has(p.id))
                      }
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? new Set(filtered.map((p) => p.id))
                            : new Set(),
                        )
                      }
                    />
                  </TableHead>
                  <TableHead>Participant</TableHead>
                  <TableHead>Correu electrònic</TableHead>
                  <TableHead>LleidaCoins</TableHead>
                  <TableHead>Inscripció</TableHead>
                  <TableHead>Universitat</TableHead>
                  <TableHead>Estat</TableHead>
                  <TableHead className="text-right">Accions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleParticipants.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${p.name}`}
                        checked={selected.has(p.id)}
                        onChange={(e) =>
                          setSelected((current) => {
                            const next = new Set(current);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5">
                        {p.name}
                        {p.is_minor === true && (
                          <Badge
                            variant="outline"
                            title={`${p.age_at_event} anys a l’inici de l’esdeveniment`}
                          >
                            Menor
                          </Badge>
                        )}
                        {!!p.notes_count && (
                          <span
                            className="inline-flex items-center gap-0.5 text-xs text-muted-foreground"
                            title={`${p.notes_count} ${p.notes_count === 1 ? "nota interna" : "notes internes"}`}
                          >
                            <StickyNote className="h-3.5 w-3.5" />
                            {p.notes_count}
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell>{p.email}</TableCell>
                    <TableCell>{p.lleidacoins ?? "—"}</TableCell>
                    <TableCell>
                      {p.registered_at
                        ? dateLabel(serverDate(p.registered_at).toISOString())
                        : "—"}
                    </TableCell>
                    <TableCell>
                      {p.detailsLoading ? (
                        "Carregant…"
                      ) : p.detailsError ? (
                        <span title={p.detailsError}>No disponible</span>
                      ) : (
                        <span title={p.study_center?.trim() || undefined}>
                          {studyCenter(p.study_center)?.label ?? "—"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          p.status === "accepted" ? "default" : "secondary"
                        }
                        className={cn(
                          p.status === "rejected" &&
                            "border-transparent bg-yellow-400 text-black",
                        )}
                      >
                        {STATUS_LABELS[p.status] || "Desconegut"}
                      </Badge>
                      {p.status === "accepted" &&
                        p.confirmed_assistance !== undefined && (
                          <Badge
                            variant="outline"
                            className={cn(
                              "ml-1.5",
                              p.confirmed_assistance &&
                                "border-transparent bg-[var(--success)] text-black",
                            )}
                            title={
                              p.confirmed_assistance
                                ? "Ha confirmat l'assistència des del correu"
                                : "Encara no ha confirmat l'assistència"
                            }
                          >
                            {p.confirmed_assistance
                              ? "Confirmat"
                              : "Sense confirmar"}
                          </Badge>
                        )}
                      {p.release_reminder_sent_at && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Recordatori d’alliberar plaça enviat ·{" "}
                          {dateTimeLabel(
                            serverDate(
                              p.release_reminder_sent_at,
                            ).toISOString(),
                          )}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDetail(p)}
                        >
                          Detalls
                        </Button>
                        {hasCv(p) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openCv(p.id)}
                          >
                            CV
                          </Button>
                        )}
                        {p.status !== "accepted" &&
                          p.status !== "cancelled" && (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                confirm(
                                  `Acceptar ${p.name}`,
                                  `/v1/event/${id}/accept/${p.id}`,
                                )
                              }
                            >
                              Acceptar
                            </Button>
                          )}
                        {p.status === "cancelled" && (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              setConfirmation({
                                title: `Tornar a acceptar ${p.name}`,
                                description:
                                  "Va cancel·lar la plaça. Tornarà a estar acceptat i rebrà un nou correu d'acceptació per confirmar l'assistència.",
                                run: async () => {
                                  await request(
                                    `/v1/event/${id}/reaccept/${p.id}`,
                                    "PUT",
                                  );
                                  await loadParticipants();
                                },
                              })
                            }
                          >
                            Tornar a acceptar
                          </Button>
                        )}
                        {p.status === "accepted" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              confirm(
                                `Retirar l'acceptació de ${p.name}`,
                                `/v1/event/${id}/unaccept/${p.id}`,
                              )
                            }
                          >
                            Retirar l'acceptació
                          </Button>
                        )}
                        {p.status === "pending" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              confirm(
                                `Rebutjar ${p.name}`,
                                `/v1/event/${id}/reject/${p.id}`,
                              )
                            }
                          >
                            Rebutjar
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setMailFor(p)}
                          aria-label="Més accions"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyBox title="No hi ha inscripcions per mostrar">
              Les sol·licituds dels participants apareixeran aquí.
            </EmptyBox>
          )}
          {visibleParticipants.some((p) => p.detailsError) && (
            <ErrorBox error="No s'han pogut carregar alguns CV o universitats. Torna a carregar l'esdeveniment per reintentar-ho." />
          )}
          <SearchPagination
            page={currentPage}
            total={filtered.length}
            onChange={setPage}
          />
        </TabsContent>
        <TabsContent value="audit" className="pt-4">
          <AuditLogTab
            eventId={id}
            participants={participants}
            version={auditVersion}
          />
        </TabsContent>
        <TabsContent value="teams" className="flex flex-col gap-4 pt-4">
          <p className="text-sm text-muted-foreground">
            El rebuig de l'equip només afecta els membres no acceptats. Per
            canviar una acceptació, retira-la primer a Inscripcions.
          </p>
          {teams.length ? (
            teams.map((g) => (
              <Card key={g.id}>
                <CardHeader>
                  <CardTitle>{g.name}</CardTitle>
                  <CardDescription>{g.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-4">
                  <p className="leading-relaxed">
                    {g.members.length ? (
                      g.members.map((m, i) => {
                        const norm = (s?: string) =>
                          (s || "").trim().replace(/\s+/g, " ").toLowerCase();
                        const byIdentity = participants.find((p) =>
                          m.id != null
                            ? p.id === m.id
                            : p.nickname === m.nickname,
                        );
                        const byName = participants.filter(
                          (p) => norm(p.name) === norm(m.name),
                        );
                        const status = (
                          byIdentity ||
                          (byName.length === 1 ? byName[0] : undefined)
                        )?.status;
                        const color =
                          status === "cancelled"
                            ? "text-black dark:bg-white"
                            : status === "accepted"
                              ? "text-green-600"
                              : "text-red-600";
                        const label =
                          STATUS_LABELS[status ?? ""] ?? "No acceptat";
                        return (
                          <span key={m.id ?? m.nickname}>
                            {i > 0 && ", "}
                            <button
                              type="button"
                              className={`cursor-pointer rounded-sm font-medium underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 ${color}`}
                              title={label}
                              aria-label={`Veure la fitxa de ${m.name} · ${label}`}
                              onClick={() => setTeamMember(m)}
                            >
                              {m.name}
                            </button>
                          </span>
                        );
                      })
                    ) : (
                      <span>Sense membres</span>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() =>
                        confirm(
                          `Acceptar l'equip ${g.name}`,
                          `/v1/event/${id}/acceptgroup/${g.id}`,
                        )
                      }
                    >
                      Acceptar l'equip
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        confirm(
                          `Rebutjar l'equip ${g.name}`,
                          `/v1/event/${id}/rejectgroup/${g.id}`,
                        )
                      }
                    >
                      Rebutjar pendents
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          ) : (
            <EmptyBox title="Encara no hi ha equips" />
          )}
        </TabsContent>
        <TabsContent value="sponsors" className="flex flex-col gap-4 pt-4">
          {companyCatalogueFeedback}
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (companyId)
                void action(`/v1/event/${id}/sponsors/${companyId}`).then(
                  (saved) => {
                    if (saved) setCompanyId("");
                  },
                );
            }}
          >
            <Field className="w-auto">
              <FieldLabel htmlFor="company-select">
                Afegir una empresa existent
              </FieldLabel>
              <NativeSelect
                id="company-select"
                disabled={companiesLoading || companies === null}
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                required
              >
                <NativeSelectOption value="">
                  Selecciona una empresa
                </NativeSelectOption>
                {(companies ?? [])
                  .filter((c) => !sponsors.some((s) => s.id === c.id))
                  .map((c) => (
                    <NativeSelectOption key={c.id} value={c.id}>
                      {c.name}
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
            </Field>
            <Button disabled={busy || companiesLoading || !companyId}>
              Vincular patrocinador
            </Button>
          </form>
          <p className="text-sm text-muted-foreground">
            Pots crear empreses noves a la secció Empreses del menú.
          </p>
          {sponsors.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Nivell</TableHead>
                  <TableHead>Ordre</TableHead>
                  <TableHead>Accions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sponsors.map((c, index) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.name}</TableCell>
                    <TableCell>
                      <NativeSelect
                        aria-label={`Nivell de ${c.name}`}
                        value={String(c.tier ?? 0)}
                        disabled={busy}
                        onChange={(e) =>
                          void action(
                            `/v1/event/${id}/sponsors/${c.id}`,
                            "PATCH",
                            {
                              tier: Number(e.target.value),
                              display_order: index,
                            },
                          )
                        }
                      >
                        {TIERS.map((t) => (
                          <NativeSelectOption
                            key={t.value}
                            value={String(t.value)}
                          >
                            {t.label}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </TableCell>
                    <TableCell>
                      <Input
                        key={`order-${c.id}-${index}`}
                        type="number"
                        min={0}
                        className="w-20"
                        aria-label={`Ordre de ${c.name}`}
                        defaultValue={index}
                        disabled={busy}
                        onBlur={(e) => {
                          const order = Number(e.target.value);
                          if (order !== index)
                            void action(
                              `/v1/event/${id}/sponsors/${c.id}`,
                              "PATCH",
                              { tier: c.tier ?? 0, display_order: order },
                            );
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      {critical && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            confirm(
                              `Desvincular ${c.name}`,
                              `/v1/event/${id}/sponsors/${c.id}`,
                              "DELETE",
                            )
                          }
                        >
                          Desvincular
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyBox title="Sense patrocinadors vinculats" />
          )}
        </TabsContent>
        <TabsContent value="meals" className="flex flex-col gap-4 pt-4">
          <div className="flex justify-end">
            <Button onClick={() => setMealEditor("new")}>
              <Plus data-icon="inline-start" />
              Crear àpat
            </Button>
          </div>
          {meals.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Descripció</TableHead>
                  <TableHead>Accions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {meals.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{m.name}</TableCell>
                    <TableCell>{m.description}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setMealEditor(m)}
                        >
                          Editar
                        </Button>
                        {critical && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              confirm(
                                `Eliminar ${m.name}`,
                                `/v1/meal/${m.id}`,
                                "DELETE",
                              )
                            }
                          >
                            Eliminar
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyBox title="Planifica els àpats d'aquesta edició" />
          )}
          <MealCheckIn meals={meals} />
          <EventOperations
            key={meals.map((meal) => `${meal.id}-${meal.name}`).join(",")}
            id={id}
            section="meals"
          />
        </TabsContent>
        <TabsContent value="checkin" className="flex flex-col gap-5 pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Registrar l'arribada</CardTitle>
              <CardDescription>
                Introdueix el codi d'un participant acceptat per registrar-ne
                l'assistència.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="flex flex-col gap-4 sm:max-w-md"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(
                    `/v1/event/${id}/participate/${encodeURIComponent(code)}`,
                  );
                }}
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="checkin-code">
                      Codi del participant
                    </FieldLabel>
                    <Input
                      id="checkin-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      required
                    />
                  </Field>
                </FieldGroup>
                <Button className="self-start" disabled={busy || !code.trim()}>
                  Registrar l'arribada
                </Button>
              </form>
            </CardContent>
          </Card>
          <VouchersCard id={id} />
        </TabsContent>
        <TabsContent value="comms" className="flex flex-col gap-5 pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Confirmació d’assistència</CardTitle>
              <CardDescription>
                Correus als participants acceptats per confirmar l’assistència o
                recordar-los que alliberin la plaça si no poden venir.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={!unconfirmed.length || busy}
                onClick={resendUnconfirmed}
              >
                <Send data-icon="inline-start" />
                Reenviar als no confirmats ({unconfirmed.length})
              </Button>
              <Button
                variant="outline"
                disabled={!reminderQueue?.pending || busy || event?.archived}
                onClick={sendReleaseReminders}
              >
                <Send data-icon="inline-start" />
                Enviar recordatori d’alliberar plaça (
                {reminderQueue?.pending ?? "…"})
              </Button>
              <p className="w-full text-sm text-muted-foreground" role="status">
                {reminderQueue
                  ? `Recordatoris en cua: ${reminderQueue.queued}.`
                  : queueError
                    ? "No s’ha pogut consultar la cua de recordatoris."
                    : "Consultant la cua de recordatoris…"}
                {!!reminderQueue?.checking.length &&
                  ` En procés o pendents de verificació: ${reminderQueue.checking.map((userId) => participants.find((participant) => participant.id === userId)?.name ?? `#${userId}`).join(", ")}. No els reenviïs sense comprovar-ne l’estat.`}
              </p>
            </CardContent>
          </Card>
          <DiscordInviteCard id={id} />
          <TicketsCard id={id} />
          <AcceptedMailsCard id={id} />
          <MailActions id={id} />
        </TabsContent>
        <TabsContent value="status" className="pt-4">
          <EventCommandCenter id={id} />
        </TabsContent>
        <TabsContent value="export" className="pt-4">
          <ParticipantExportTab eventId={id} />
        </TabsContent>
        <TabsContent value="statistics" className="pt-4">
          <StatisticsTab id={id} />
        </TabsContent>
        <TabsContent value="logistics" className="pt-4">
          <LogisticsTab id={id} />
        </TabsContent>
        {standaloneOperations.map((item) => (
          <TabsContent key={item.value} value={item.value} className="pt-4">
            <EventOperations id={id} section={item.section} />
          </TabsContent>
        ))}
        <TabsContent value="settings" className="flex flex-col gap-5 pt-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil data-icon="inline-start" />
              Editar l'esdeveniment
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void action(`/v1/event/${id}`, "PUT", {
                  is_open: !event.is_open,
                })
              }
            >
              {event.is_open ? "Tancar inscripcions" : "Obrir inscripcions"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                void load();
                if (companies !== null) void loadCompanies(true);
              }}
            >
              <RefreshCw data-icon="inline-start" />
              Actualitzar
            </Button>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Sobre aquesta edició</CardTitle>
              <CardDescription>
                {event.description || "Sense descripció"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-3">
                <div>
                  <dt className="text-sm text-muted-foreground">
                    Persones per equip
                  </dt>
                  <dd>{event.max_group_size}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">
                    Màxim de patrocinadors
                  </dt>
                  <dd>{event.max_sponsors}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">Preu (API)</dt>
                  <dd>{event.price}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          {critical && (
            <Button
              variant="destructive"
              className="self-start"
              onClick={() =>
                setConfirmation({
                  title: `Eliminar ${event.name}`,
                  description:
                    "S'eliminarà l'esdeveniment. Aquesta acció no es pot desfer i pot fallar si té dades associades.",
                  run: async () => {
                    await request(`/v1/event/${id}`, "DELETE");
                    await reloadEvents();
                    onBack();
                  },
                })
              }
            >
              Eliminar l'esdeveniment
            </Button>
          )}
        </TabsContent>
      </Tabs>
      {editing && (
        <EventEditor
          event={event}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            await load();
            await reloadEvents();
          }}
        />
      )}
      {mealEditor && (
        <EditDialog
          title={mealEditor === "new" ? "Crear àpat" : "Editar l'àpat"}
          description="Configura un àpat per a aquest esdeveniment."
          fields={[
            {
              name: "name",
              label: "Nom",
              required: true,
              value: mealEditor === "new" ? "" : mealEditor.name,
            },
            {
              name: "description",
              label: "Descripció",
              value: mealEditor === "new" ? "" : mealEditor.description,
            },
          ]}
          onClose={() => setMealEditor(null)}
          onSave={async (f) => {
            await request(
              mealEditor === "new"
                ? "/v1/meal/"
                : `/v1/meal/${id}/${mealEditor.id}`,
              mealEditor === "new" ? "POST" : "PUT",
              {
                name: f.get("name"),
                description: f.get("description"),
                ...(mealEditor === "new" ? { event_id: id } : {}),
              },
            );
            await load();
          }}
        />
      )}
      {confirmation && (
        <ConfirmDialog
          title={confirmation.title}
          description={confirmation.description}
          onConfirm={confirmation.run}
          onClose={() => setConfirmation(null)}
        />
      )}
      {teamMember && (
        <TeamMemberDialog
          key={teamMember.id ?? teamMember.nickname}
          member={teamMember}
          onClose={() => setTeamMember(null)}
        />
      )}
      {detail && (
        <ParticipantDetailDialog
          key={`${id}:${detail.id}`}
          eventId={id}
          participant={detail}
          onClose={() => setDetail(null)}
          onNotesChange={() => void loadParticipants()}
        />
      )}
      <Dialog open={!!cvUrl} onOpenChange={(o) => !o && closeCv()}>
        <DialogContent className="max-w-none w-[95vw] sm:max-w-none">
          <DialogHeader>
            <DialogTitle>CV</DialogTitle>
          </DialogHeader>
          {cvUrl && (
            <iframe
              src={cvUrl}
              title="CV"
              className="w-full rounded border"
              style={{ height: "88vh" }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!mailFor} onOpenChange={(o) => !o && setMailFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Reenviar correu{mailFor ? ` a ${mailFor.name}` : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button
              variant="outline"
              onClick={() => mailFor && resendMail("accepted", mailFor)}
            >
              Correu d'acceptació
            </Button>
            <Button
              variant="outline"
              onClick={() => mailFor && resendMail("reset", mailFor)}
            >
              Reset de contrasenya
            </Button>
            <Button
              variant="outline"
              onClick={() => mailFor && resendMail("verify", mailFor)}
            >
              Verificació de compte
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

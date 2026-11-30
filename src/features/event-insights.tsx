import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Copy, Check, FileText, ExternalLink } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  ConfirmDialog,
  EmptyBox,
  ErrorBox,
  Loading,
} from "@/components/shared";
import {
  request,
  errorMessage,
  fetchCvUrl,
  type Meal,
  type Participant,
  type Team,
  type HackerProfile,
} from "@/lib/api";
import { UserAccountProfile, type UserProfile } from "./user-profile";
import { StatisticsGroups } from "./statistics-groups";
import { dietaryWarning } from "@/lib/dietary";
import { ParticipantHistory } from "./participant-history";
import { ParticipantNotes } from "./participant-notes";
import {
  statisticLabels,
  statisticsFieldsFor,
  statisticsRoleGroup,
  statisticsRoleGroups,
  statisticsRoleSummary,
  type StatisticsParticipant,
  type StatisticsRoleGroup,
} from "@/lib/event-statistics";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";

// The backend returns these endpoints as untyped dicts/lists, so render whatever
// shape comes back generically instead of hard-coding fields that may drift.
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function humanize(key: string) {
  return (
    statisticLabels[key] ??
    key.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase())
  );
}
function Primitive({ value }: { value: unknown }) {
  if (value === null || value === undefined)
    return <span className="text-muted-foreground">—</span>;
  if (typeof value === "boolean") return <span>{value ? "Sí" : "No"}</span>;
  return <span className="tabular-nums">{String(value)}</span>;
}
export function DataView({ data }: { data: unknown }) {
  if (Array.isArray(data)) {
    if (!data.length)
      return <p className="text-sm text-muted-foreground">Sense dades.</p>;
    if (data.every((x) => !isPlainObject(x) && !Array.isArray(x)))
      return (
        <div className="flex flex-wrap gap-2">
          {data.map((x, i) => (
            <Badge key={i} variant="secondary">
              {String(x)}
            </Badge>
          ))}
        </div>
      );
    return (
      <div className="flex flex-col gap-3">
        {data.map((x, i) => (
          <div key={i} className="rounded-md border p-4">
            <DataView data={x} />
          </div>
        ))}
      </div>
    );
  }
  if (isPlainObject(data)) {
    const entries = Object.entries(data);
    if (!entries.length)
      return <p className="text-sm text-muted-foreground">Sense dades.</p>;
    return (
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map(([k, v]) => (
          <div key={k} className="rounded-md border p-4">
            <dt className="text-sm text-muted-foreground">{humanize(k)}</dt>
            <dd className="mt-1 text-lg">
              {isPlainObject(v) || Array.isArray(v) ? (
                <DataView data={v} />
              ) : (
                <Primitive value={v} />
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return <Primitive value={data} />;
}

function useResource<T>(path: string) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await request<T>(path));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, loading, error, reload: load };
}

function Section({
  title,
  description,
  loading,
  error,
  onReload,
  children,
}: {
  title: string;
  description?: string;
  loading: boolean;
  error: string;
  onReload: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label={`Actualitzar ${title}`}
          onClick={onReload}
          disabled={loading}
        >
          <RefreshCw />
        </Button>
      </CardHeader>
      <CardContent>
        <ErrorBox error={error} />
        {loading ? <Loading /> : children}
      </CardContent>
    </Card>
  );
}

function RoleSummaryTable({
  participants,
}: {
  participants: StatisticsParticipant[];
}) {
  const rows = statisticsRoleSummary(participants);
  const cell = (value: number | null) => (
    <TableCell className="text-right tabular-nums">
      {value === null ? "—" : value}
    </TableCell>
  );
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Perfil</TableHead>
          <TableHead className="text-right">Persones</TableHead>
          <TableHead className="text-right">Check-in</TableHead>
          <TableHead className="text-right">Han menjat</TableHead>
          <TableHead className="text-right">Àpats servits</TableHead>
          <TableHead className="text-right">Activitats</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.key}
            className={row.key === "total" ? "font-medium" : undefined}
          >
            <TableCell>{row.label}</TableCell>
            {cell(row.people)}
            {cell(row.checkedIn)}
            {cell(row.ate)}
            {cell(row.meals)}
            {cell(row.activities)}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function StatisticsTab({ id }: { id: number }) {
  const stats = useResource<StatisticsParticipant[]>(
    `/v1/event/${id}/statistics_participants?by_role=true`,
  );
  const unregistered = useResource<unknown>(
    `/v1/event/${id}/count_unregistered_hackers/`,
  );
  const [roleGroup, setRoleGroup] = useState<StatisticsRoleGroup>("hackers");
  const people = stats.data ?? [];
  const selected = people.filter(
    (person) => statisticsRoleGroup(person) === roleGroup,
  );
  return (
    <div className="flex flex-col gap-5">
      <Section
        title="Resum per perfil"
        description="Check-in: hackers amb entrada registrada o persones amb acreditació vinculada. Àpats i activitats compten cada àpat o activitat diferent un sol cop per persona."
        loading={stats.loading}
        error={stats.error}
        onReload={stats.reload}
      >
        {stats.data ? (
          <RoleSummaryTable participants={stats.data} />
        ) : (
          <EmptyBox title="Sense estadístiques" />
        )}
      </Section>
      <Section
        title="Respostes per perfil"
        loading={stats.loading}
        error={stats.error}
        onReload={stats.reload}
      >
        {stats.data === undefined || stats.data === null ? (
          <EmptyBox title="Sense estadístiques" />
        ) : (
          <Tabs
            value={roleGroup}
            onValueChange={(value) =>
              setRoleGroup(value as StatisticsRoleGroup)
            }
          >
            <TabsList className="h-auto flex-wrap">
              {statisticsRoleGroups.map((group) => (
                <TabsTrigger key={group.key} value={group.key}>
                  {group.label} (
                  {
                    people.filter(
                      (person) => statisticsRoleGroup(person) === group.key,
                    ).length
                  }
                  )
                </TabsTrigger>
              ))}
            </TabsList>
            <div className="pt-3">
              {roleGroup !== "hackers" && (
                <p className="mb-3 text-sm text-muted-foreground">
                  Mentors, empreses i convidats no omplen el formulari
                  d&apos;inscripció: només es mostren les restriccions
                  alimentàries del seu perfil.
                </p>
              )}
              <StatisticsGroups
                key={`${id}-${roleGroup}`}
                participants={selected}
                fields={statisticsFieldsFor(roleGroup)}
              />
            </div>
          </Tabs>
        )}
      </Section>
      <Section
        title="Hackers sense inscripció"
        loading={unregistered.loading}
        error={unregistered.error}
        onReload={unregistered.reload}
      >
        <p className="text-4xl font-normal tabular-nums">
          <Primitive value={unregistered.data} />
        </p>
      </Section>
    </div>
  );
}

export function LogisticsTab({ id }: { id: number }) {
  const sizes = useResource<unknown>(`/v1/event/${id}/get_sizes`);
  const food = useResource<StatisticsParticipant[]>(
    `/v1/event/${id}/statistics_participants`,
  );
  return (
    <div className="flex flex-col gap-5">
      <Section
        title="Talles de samarreta"
        loading={sizes.loading}
        error={sizes.error}
        onReload={sizes.reload}
      >
        {sizes.data === undefined ? (
          <EmptyBox title="Sense dades de talles" />
        ) : (
          <DataView data={sizes.data} />
        )}
      </Section>
      <Section
        title="Restriccions alimentàries"
        loading={food.loading}
        error={food.error}
        onReload={food.reload}
      >
        {food.data === undefined ? (
          <EmptyBox title="Sense restriccions registrades" />
        ) : (
          <StatisticsGroups participants={food.data} onlyDietary />
        )}
      </Section>
    </div>
  );
}

function extractMails(data: unknown): string[] {
  if (Array.isArray(data))
    return data
      .map((x) =>
        typeof x === "string"
          ? x
          : isPlainObject(x)
            ? String(x.email ?? x.mail ?? "")
            : "",
      )
      .filter(Boolean);
  if (isPlainObject(data)) {
    const list = Object.values(data).find((v) => Array.isArray(v));
    if (list) return extractMails(list);
  }
  return [];
}

export function AcceptedMailsCard({ id }: { id: number }) {
  const [mails, setMails] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await request<unknown>(
        `/v1/event/${id}/get_approved_hackers_mails`,
      );
      setMails(extractMails(data));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }
  async function copy() {
    if (!mails?.length) return;
    try {
      await navigator.clipboard.writeText(mails.join(", "));
      setCopied(true);
      toast.success("Correus copiats");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("No s'han pogut copiar els correus.");
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Exportar correus dels acceptats</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ErrorBox error={error} />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
          >
            {loading ? "Carregant…" : "Carregar correus"}
          </Button>
          {mails && mails.length > 0 && (
            <Button variant="outline" onClick={() => void copy()}>
              {copied ? (
                <Check data-icon="inline-start" />
              ) : (
                <Copy data-icon="inline-start" />
              )}
              Copiar {mails.length}
            </Button>
          )}
        </div>
        {mails && mails.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Encara no hi ha correus d&apos;acceptats per exportar.
          </p>
        )}
        {mails && mails.length > 0 && (
          <Textarea
            readOnly
            aria-label="Correus dels acceptats"
            className="font-mono text-xs"
            rows={Math.min(8, mails.length + 1)}
            value={mails.join("\n")}
          />
        )}
      </CardContent>
    </Card>
  );
}

export function MailActions({ id }: { id: number }) {
  const [confirmation, setConfirmation] = useState<{
    title: string;
    description: string;
    run: () => Promise<void>;
  } | null>(null);
  const actions = [
    {
      label: "Enviar recordatoris",
      title: "Enviar correus de recordatori",
      description:
        "S'enviarà un correu de recordatori als participants de l'esdeveniment. Aquesta acció envia correus reals.",
      path: `/v1/event/${id}/send_reminder_mails/`,
      method: "POST" as const,
    },
    {
      label: "Reenviar correus d'acceptació",
      title: "Reenviar correus d'acceptació",
      description:
        "Es tornarà a enviar el correu d'acceptació als participants acceptats. Aquesta acció envia correus reals.",
      path: `/v1/event/${id}/resend-accepted-mails`,
      method: "GET" as const,
    },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Enviar correus</CardTitle>
        <CardDescription>
          Envien correus reals als participants.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button
            key={a.label}
            variant="outline"
            onClick={() =>
              setConfirmation({
                title: a.title,
                description: a.description,
                run: async () => {
                  await request(a.path, a.method);
                },
              })
            }
          >
            {a.label}
          </Button>
        ))}
      </CardContent>
      {confirmation && (
        <ConfirmDialog
          title={confirmation.title}
          description={confirmation.description}
          onConfirm={confirmation.run}
          onClose={() => setConfirmation(null)}
        />
      )}
    </Card>
  );
}

function isUrl(v: string) {
  return /^https?:\/\//i.test(v.trim());
}
function LinkOrText({ value }: { value: string }) {
  return isUrl(value) ? (
    <a
      href={value}
      target="_blank"
      rel="noreferrer"
      className="text-link underline [overflow-wrap:anywhere] underline-offset-2"
    >
      {value}
      <ExternalLink className="ml-1 inline size-3" />
    </a>
  ) : (
    <span className="[overflow-wrap:anywhere]">{value}</span>
  );
}

const detailFields: {
  key: keyof HackerProfile;
  label: string;
  link?: boolean;
}[] = [
  { key: "studies", label: "Estudis" },
  { key: "study_center", label: "Centre d'estudis" },
  { key: "location", label: "Ubicació" },
  { key: "food_restrictions", label: "Restriccions alimentàries" },
  { key: "shirt_size", label: "Talla de samarreta" },
  { key: "how_did_you_meet_us", label: "Com ens va conèixer" },
  { key: "telephone", label: "Telèfon" },
  { key: "github", label: "GitHub", link: true },
  { key: "linkedin", label: "LinkedIn", link: true },
];

// Shows the CV, the experience text and the full profile for a participant, so
// acceptances can be decided without leaving the panel. Profile is fetched from
// GET /v1/hacker/{id}; the experience text comes from the registration row when
// the backend includes it.
export function ParticipantDetailDialog({
  eventId,
  participant,
  onClose,
  onNotesChange,
}: {
  eventId: number;
  participant: Participant;
  onClose: () => void;
  onNotesChange?: () => void;
}) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [teamsError, setTeamsError] = useState("");
  useEffect(() => {
    let active = true;
    setTeamsLoading(true);
    setTeamsError("");
    setTeams([]);
    void request<{ groups: Team[] }>(
      `/v1/event/${eventId}/groups?include_images=false`,
    )
      .then(({ groups }) => {
        if (active)
          setTeams(
            groups.filter((team) =>
              team.members.some((member) =>
                member.id != null
                  ? member.id === participant.id
                  : !!participant.nickname &&
                    member.nickname === participant.nickname,
              ),
            ),
          );
      })
      .catch((e) => {
        if (active) setTeamsError(errorMessage(e));
      })
      .finally(() => {
        if (active) setTeamsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId, participant.id, participant.nickname]);
  const [data, setData] = useState<HackerProfile>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [userError, setUserError] = useState("");
  const [cvUrl, setCvUrl] = useState("");
  const [cvBusy, setCvBusy] = useState(false);
  useEffect(() => {
    if (!cvUrl) return;
    return () => URL.revokeObjectURL(cvUrl);
  }, [cvUrl]);
  async function openCv() {
    setCvBusy(true);
    try {
      setCvUrl(await fetchCvUrl(participant.id));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setCvBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    void request<UserProfile>(`/v1/user/${participant.id}`)
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch((e) => {
        if (active) setUserError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [participant.id]);
  useEffect(() => {
    let active = true;
    (async () => {
      // Prefer the per-event registration: it carries the CV and the experience
      // text the participant submitted for THIS event. Fall back to the hacker
      // profile on backends that don't expose the registration endpoint yet.
      try {
        const reg = await request<HackerProfile>(
          `/v1/event/${eventId}/registration/${participant.id}`,
        );
        if (active) setData(reg);
      } catch {
        try {
          const profile = await request<HackerProfile>(
            `/v1/hacker/${participant.id}`,
          );
          if (active) setData(profile);
        } catch (e) {
          if (active) setError(errorMessage(e));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [eventId, participant.id]);

  const experience = participant.description ?? data?.description ?? "";
  const cv = participant.cv ?? data?.cv ?? "";
  const present = detailFields
    .map((f) => ({ ...f, value: data?.[f.key] }))
    .filter((f) => f.value != null && String(f.value).trim() !== "");

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-x-hidden overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{participant.name}</DialogTitle>
          <DialogDescription>
            {participant.email}
            {participant.nickname ? ` · ${participant.nickname}` : ""}
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="profile">
          <TabsList aria-label="Detall del participant">
            <TabsTrigger value="profile">Perfil i inscripció</TabsTrigger>
            <TabsTrigger value="history">Aquesta hack</TabsTrigger>
          </TabsList>
          <TabsContent value="history">
            <ParticipantHistory eventId={eventId} userId={participant.id} />
          </TabsContent>
          <TabsContent
            value="profile"
            forceMount
            className="data-[state=inactive]:hidden"
          >
            <ErrorBox error={error} />
            <div className="flex flex-col gap-5">
              <Card>
                <CardHeader>
                  <CardTitle>Equip d’aquest esdeveniment</CardTitle>
                </CardHeader>
                <CardContent>
                  {teamsLoading ? (
                    <p role="status">Carregant l’equip…</p>
                  ) : teamsError ? (
                    <ErrorBox error={teamsError} />
                  ) : teams.length ? (
                    teams.map((team) => (
                      <div key={team.id} className="space-y-2">
                        <p className="font-semibold">{team.name}</p>
                        {team.description && (
                          <p className="text-sm text-muted-foreground">
                            {team.description}
                          </p>
                        )}
                        <ul className="list-disc pl-5 text-sm">
                          {team.members.map((member) => (
                            <li key={member.id ?? member.nickname}>
                              {member.name}
                              {member.nickname ? ` · ${member.nickname}` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Aquest participant encara no té equip en aquest
                      esdeveniment.
                    </p>
                  )}
                </CardContent>
              </Card>
              {cv.trim() ? (
                <Button variant="outline" asChild className="self-start">
                  {isUrl(cv) ? (
                    <a href={cv} target="_blank" rel="noreferrer">
                      <FileText data-icon="inline-start" />
                      Veure el CV
                      <ExternalLink data-icon="inline-end" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={cvBusy}
                      onClick={() => void openCv()}
                    >
                      <FileText data-icon="inline-start" />
                      {cvBusy ? "Carregant CV…" : "Veure el CV"}
                    </button>
                  )}
                </Button>
              ) : (
                !loading && (
                  <p className="text-sm text-muted-foreground">
                    Aquest participant no ha penjat cap CV.
                  </p>
                )
              )}
              {cvUrl && (
                <iframe
                  src={cvUrl}
                  title={`CV de ${participant.name}`}
                  className="h-[60vh] w-full rounded border"
                />
              )}
              <div>
                <p className="text-sm font-medium">Experiència</p>
                {experience.trim() ? (
                  <p className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
                    {experience}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Sense text d&apos;experiència.
                  </p>
                )}
              </div>
              <h2>Dades de la inscripció</h2>
              {loading ? (
                <Loading />
              ) : present.length ? (
                <dl className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
                  {present.map((f) => (
                    <div key={f.key}>
                      <dt className="text-sm text-muted-foreground">
                        {f.label}
                      </dt>
                      <dd className="mt-0.5 min-w-0 text-sm [overflow-wrap:anywhere]">
                        {f.link ? (
                          <LinkOrText value={String(f.value)} />
                        ) : (
                          String(f.value)
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                !error && (
                  <p className="text-sm text-muted-foreground">
                    No hi ha més dades de perfil disponibles.
                  </p>
                )
              )}
              <ParticipantNotes
                eventId={eventId}
                hackerId={participant.id}
                onChange={onNotesChange}
              />
              <section className="flex flex-col gap-3 border-t pt-5">
                <h2>Perfil de l&apos;usuari</h2>
                <ErrorBox error={userError} />
                {user ? (
                  <UserAccountProfile user={user} />
                ) : (
                  !userError && <Loading />
                )}
              </section>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

export function MealCheckIn({ meals }: { meals: Meal[] }) {
  const [mealId, setMealId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dietaryAlert, setDietaryAlert] = useState<{
    participant: string;
    restriction: string;
  } | null>(null);
  if (!meals.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Registrar un àpat</CardTitle>
        <CardDescription>
          Codi de l’acreditació física (no el tiquet d’entrada).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || dietaryAlert || !mealId || !code.trim()) return;
            setBusy(true);
            setError("");
            try {
              const result = await request<{
                participant?: string;
                food_restrictions?: string | null;
              }>(
                `/v1/meal/${mealId}/eat/${encodeURIComponent(code.trim())}`,
                "PUT",
              );
              const restriction = dietaryWarning(result.food_restrictions);
              if (restriction)
                setDietaryAlert({
                  participant: result.participant || "Participant",
                  restriction,
                });
              toast.success("Àpat registrat");
              setCode("");
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field className="w-auto">
            <FieldLabel htmlFor="meal-eat-select">Àpat</FieldLabel>
            <NativeSelect
              id="meal-eat-select"
              value={mealId}
              onChange={(e) => setMealId(e.target.value)}
              required
            >
              <NativeSelectOption value="">
                Selecciona un àpat
              </NativeSelectOption>
              {meals.map((m) => (
                <NativeSelectOption key={m.id} value={m.id}>
                  {m.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field className="w-auto">
            <FieldLabel htmlFor="meal-eat-code">
              Codi de l’acreditació
            </FieldLabel>
            <Input
              id="meal-eat-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </Field>
          <Button disabled={busy || !!dietaryAlert || !mealId || !code.trim()}>
            Registrar àpat
          </Button>
        </form>
        {dietaryAlert && (
          <div
            role="alert"
            className="mt-4 space-y-2 rounded-md border-2 border-amber-500 p-4"
          >
            <p className="font-semibold">
              Atenció: restriccions alimentàries · {dietaryAlert.participant}
            </p>
            <p className="whitespace-pre-wrap">{dietaryAlert.restriction}</p>
            <p>
              Dirigeix aquesta persona a la cua d’intoleràncies i dietes
              especials. L’àpat ja s’ha registrat.
            </p>
            <Button onClick={() => setDietaryAlert(null)}>
              Entès · continuar
            </Button>
          </div>
        )}
        <div className="mt-3">
          <ErrorBox error={error} />
        </div>
      </CardContent>
    </Card>
  );
}

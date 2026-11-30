import { useEffect, useState } from "react";
import { ErrorBox, Loading } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { request, errorMessage } from "@/lib/api";
import { dateTimeLabel } from "@/lib/events";
import { ParticipantHistory } from "./participant-history";

const roles = {
  lleidahacker: "LleidaHacker",
  admin: "Admin",
  superadmin: "Superadmin",
};
type Staff = {
  id: number;
  name: string;
  role: keyof typeof roles;
  ticket_sent_at: string | null;
  checked_in: boolean;
};

export function EventStaffAttendance({ eventId }: { eventId: number }) {
  const [rows, setRows] = useState<Staff[]>();
  const [selected, setSelected] = useState<Staff>();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    let pending = false;
    async function load() {
      if (pending) return;
      pending = true;
      try {
        const data = await request<Staff[]>(
          `/v1/operations/${eventId}/staff-attendance`,
        );
        if (active) {
          setRows(data);
          setError("");
        }
      } catch (e) {
        if (active) setError(errorMessage(e));
      } finally {
        pending = false;
      }
    }
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [eventId, version]);
  const matches = rows?.filter((p) =>
    `${p.name} ${roles[p.role]}`
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <section className="space-y-4">
      <h2>Staff de la hack</h2>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="max-w-xs"
          placeholder="Cerca per nom o rol"
          aria-label="Cerca staff per nom o rol"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button variant="outline" onClick={() => setVersion((v) => v + 1)}>
          Actualitzar
        </Button>
      </div>
      <ErrorBox error={error} />
      {!rows && !error && <Loading />}
      {matches &&
        (matches.length ? (
          <ul className="divide-y">
            {matches.map((person) => (
              <li
                key={person.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-medium">
                    {person.name} · {roles[person.role]}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {person.ticket_sent_at
                      ? `QR enviat · ${dateTimeLabel(person.ticket_sent_at)}`
                      : "Sense enviament registrat"}{" "}
                    ·{" "}
                    {person.checked_in
                      ? "Acreditació activa"
                      : "Sense acreditació activa"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  aria-label={`Veure l’historial de ${person.name}`}
                  onClick={() => setSelected(person)}
                >
                  Veure historial
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {rows?.length
              ? "Cap persona coincideix amb la cerca."
              : "Encara no hi ha QR enviats, acreditacions ni escanejos de staff en aquesta hack."}
          </p>
        ))}
      {selected && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setSelected(undefined);
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{selected.name}</DialogTitle>
              <DialogDescription>
                {roles[selected.role]} · Aquesta hack
              </DialogDescription>
            </DialogHeader>
            <ParticipantHistory eventId={eventId} userId={selected.id} />
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}

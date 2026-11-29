"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBox, Loading } from "@/components/shared";
import { request, errorMessage } from "@/lib/api";
import { RaffleEntries } from "@/features/raffle-entries";

type Raffle = {
  id: number;
  name: string;
  entries: number;
  drawn_at: string | null;
  winners: { name: string; phone: string; email: string }[];
};

export default function RafflesPage() {
  const [raffles, setRaffles] = useState<Raffle[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [revision, setRevision] = useState(0);

  async function load(quiet = false) {
    if (!quiet) {
      setBusy(true);
      setError("");
    }
    try {
      setRaffles(await request<Raffle[]>("/v1/raffles/manage"));
      setRevision((v) => v + 1);
    } catch (e) {
      if (!quiet) setError(errorMessage(e));
    } finally {
      if (!quiet) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    // Counts keep moving while the stand is open; refresh them quietly.
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  function toggle(id: number) {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  const total = raffles?.reduce((sum, r) => sum + r.entries, 0) ?? 0;

  async function submit(path: string, body: object, form: HTMLFormElement) {
    setBusy(true);
    setError("");
    try {
      await request(path, "POST", body);
      form.reset();
      await load();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="page-heading">
        <h1>Sortejos</h1>
        <Button variant="outline" onClick={() => load()} disabled={busy}>
          Actualitza
        </Button>
      </div>
      {error && <ErrorBox error={error} />}
      {raffles && raffles.length > 0 && (
        <p role="status">
          <strong className="text-2xl tabular-nums">{total}</strong>{" "}
          inscripcions en {raffles.length}{" "}
          {raffles.length === 1 ? "sorteig" : "sortejos"} · s&apos;actualitza
          sol cada 30 segons
        </p>
      )}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          void submit(
            "/v1/raffles",
            { name: new FormData(form).get("name") },
            form,
          );
        }}
      >
        <label>
          Nom del nou sorteig
          <Input name="name" required minLength={2} maxLength={120} />
        </label>
        <Button disabled={busy}>Crea el sorteig</Button>
      </form>
      {raffles === null && busy && <Loading />}
      {raffles?.length === 0 && <p>Encara no hi ha sortejos.</p>}
      {raffles?.map((r) => (
        <section
          key={r.id}
          className="grid gap-3 rounded-lg border bg-card p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">{r.name}</h2>
              <p>
                <strong className="text-3xl tabular-nums">{r.entries}</strong>{" "}
                {r.entries === 1 ? "inscrit" : "inscrits"} ·{" "}
                {r.drawn_at ? "Sorteig finalitzat" : "Inscripcions obertes"}
              </p>
            </div>
            <Button
              variant="outline"
              aria-expanded={open.has(r.id)}
              onClick={() => toggle(r.id)}
            >
              {open.has(r.id) ? "Amaga els inscrits" : "Veure inscrits"}
            </Button>
          </div>
          {open.has(r.id) && (
            <RaffleEntries raffleId={r.id} name={r.name} revision={revision} />
          )}
          {r.drawn_at ? (
            <div>
              <h3 className="font-semibold">Persones guanyadores</h3>
              <ol className="list-decimal pl-5">
                {r.winners.map((w) => (
                  <li key={w.email} className="break-words">
                    {w.name} · {w.email} · {w.phone}
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const count = Number(new FormData(form).get("count"));
                if (
                  window.confirm(
                    `Vols tancar les inscripcions de «${r.name}» i extreure ${count} guanyadors? El resultat quedarà desat.`,
                  )
                ) {
                  void submit(`/v1/raffles/${r.id}/draw`, { count }, form);
                }
              }}
            >
              <label>
                Nombre de guanyadors
                <Input
                  type="number"
                  name="count"
                  min={1}
                  max={r.entries}
                  defaultValue={1}
                  required
                  disabled={!r.entries}
                />
              </label>
              <Button disabled={busy || !r.entries}>Fes el sorteig</Button>
            </form>
          )}
        </section>
      ))}
    </div>
  );
}

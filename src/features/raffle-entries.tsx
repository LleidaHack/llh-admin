"use client";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ErrorBox, Loading } from "@/components/shared";
import { request, errorMessage } from "@/lib/api";
import { downloadCsv, toCsv } from "@/lib/csv";
import {
  matches,
  placeBreakdown,
  type RaffleEntry,
} from "@/lib/raffle-entries";

function slug(text: string) {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "sorteig"
  );
}

export function RaffleEntries({
  raffleId,
  name,
  revision,
}: {
  raffleId: number;
  name: string;
  revision: number;
}) {
  const [entries, setEntries] = useState<RaffleEntry[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    request<RaffleEntry[]>(`/v1/raffles/${raffleId}/entries`)
      .then((data) => {
        if (!alive) return;
        setEntries(data);
        setError("");
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [raffleId, revision]);

  const places = useMemo(() => placeBreakdown(entries ?? []), [entries]);
  const shown = useMemo(
    () => (entries ?? []).filter((e) => matches(e, query)),
    [entries, query],
  );

  if (error) return <ErrorBox error={error} />;
  if (!entries) return <Loading />;
  if (!entries.length) return <p>Encara no s&apos;hi ha inscrit ningú.</p>;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2" aria-label="Inscrits per lloc">
        {places.map(([place, count]) => (
          <Badge key={place} variant="secondary">
            {place} · {count}
          </Badge>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1">
          Cerca per nom, correu, telèfon o ciutat
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <Button
          variant="outline"
          onClick={() =>
            downloadCsv(
              `inscrits-${slug(name)}.csv`,
              toCsv([
                [
                  "#",
                  "Nom",
                  "Correu",
                  "Telèfon",
                  "Codi postal",
                  "Ciutat",
                  "Guanyador",
                  "Bases acceptades",
                ],
                ...entries.map((e, i) => [
                  i + 1,
                  e.name,
                  e.email,
                  e.phone,
                  e.postal_code,
                  e.city,
                  e.winner_position ?? "",
                  e.accepted_terms_version ?? "",
                ]),
              ]),
            )
          }
        >
          Descarregar CSV
        </Button>
      </div>
      {query && (
        <p role="status">
          {shown.length} de {entries.length} inscrits
        </p>
      )}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead>
              <TableHead>Nom</TableHead>
              <TableHead>Correu</TableHead>
              <TableHead>Telèfon</TableHead>
              <TableHead>CP</TableHead>
              <TableHead>Ciutat</TableHead>
              <TableHead>Guanyador</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="tabular-nums">
                  {entries.indexOf(e) + 1}
                </TableCell>
                <TableCell>{e.name}</TableCell>
                <TableCell className="break-all">{e.email}</TableCell>
                <TableCell className="tabular-nums">{e.phone}</TableCell>
                <TableCell className="tabular-nums">{e.postal_code}</TableCell>
                <TableCell>{e.city || "—"}</TableCell>
                <TableCell>
                  {e.winner_position ? <Badge>{e.winner_position}r</Badge> : ""}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

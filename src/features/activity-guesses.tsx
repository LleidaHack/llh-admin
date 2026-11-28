import { useEffect, useState } from "react";
import { request, errorMessage } from "@/lib/api";
import { downloadCsv, toCsv } from "@/lib/csv";
import { dateTimeLabel } from "@/lib/events";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Guesses = {
  activity: string;
  participants: {
    user_id: number;
    name: string | null;
    guess: number;
    scanned_at: string;
    scans: number;
  }[];
};
const coins = (n: number) => n.toLocaleString("ca");

// Answers scanned in «Compta LleidaCoins» activities: the latest amount each
// person said. Optionally sorted by distance to the real amount.
export function ActivityGuesses({
  eventId,
  activities,
}: {
  eventId: number;
  activities: { id: string; title: string; coin_guess?: boolean }[];
}) {
  const counting = activities.filter((a) => a.coin_guess);
  const [selected, setSelected] = useState("");
  const activity = counting.some((a) => a.id === selected)
    ? selected
    : counting[0]?.id || "";
  const [revision, setRevision] = useState(0);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<{
    key: string;
    data?: Guesses;
    error?: string;
  } | null>(null);
  const key = `${eventId}:${activity}:${revision}`;
  const current = result?.key === key ? result : null;
  useEffect(() => {
    if (!activity) return;
    let active = true;
    request<Guesses>(
      `/v1/operations/${eventId}/activities/${encodeURIComponent(activity)}/guesses`,
    )
      .then((data) => {
        if (active) setResult({ key, data });
      })
      .catch((error) => {
        if (active) setResult({ key, error: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [eventId, activity, key]);
  if (!counting.length) return null;
  const data = current?.data;
  const target = /^\d+$/.test(answer.trim()) ? Number(answer) : null;
  const rows = (data?.participants ?? []).map((p) => ({
    ...p,
    difference: target === null ? null : Math.abs(p.guess - target),
  }));
  if (target !== null)
    rows.sort(
      (a, b) =>
        a.difference! - b.difference! ||
        a.scanned_at.localeCompare(b.scanned_at),
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Compta LleidaCoins · respostes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Cada persona apareix una vegada amb l’última xifra escanejada; si
          s’escaneja de nou, la nova xifra substitueix l’anterior. Escriu la
          xifra correcta per ordenar per qui s’hi ha acostat més.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <NativeSelect
            aria-label="Activitat «Compta LleidaCoins»"
            value={activity}
            onChange={(e) => setSelected(e.target.value)}
          >
            {counting.map((a) => (
              <NativeSelectOption key={a.id} value={a.id}>
                {a.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Input
            className="w-44"
            aria-label="Xifra correcta"
            placeholder="Xifra correcta"
            inputMode="numeric"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <Button
            variant="outline"
            onClick={() => setRevision((v) => v + 1)}
            disabled={!current}
          >
            Actualitzar llista
          </Button>
          <Button
            variant="outline"
            disabled={!data}
            onClick={() =>
              downloadCsv(
                `compta-lleidacoins-${eventId}.csv`,
                toCsv([
                  [
                    "Posició",
                    "Nom",
                    "ID participant",
                    "LleidaCoins",
                    ...(target === null ? [] : ["Diferència"]),
                    "Escanejos",
                    "Última lectura",
                  ],
                  ...rows.map((p, i) => [
                    i + 1,
                    p.name,
                    p.user_id,
                    p.guess,
                    ...(target === null ? [] : [p.difference]),
                    p.scans,
                    dateTimeLabel(p.scanned_at),
                  ]),
                ]),
              )
            }
          >
            Descarregar CSV
          </Button>
        </div>
        {!current && <p role="status">Carregant respostes…</p>}
        {current?.error && <p role="alert">{current.error}</p>}
        {data &&
          (rows.length ? (
            <>
              <p className="text-sm">{rows.length} respostes</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Participant</TableHead>
                    <TableHead className="text-right">LleidaCoins</TableHead>
                    {target !== null && (
                      <TableHead className="text-right">Diferència</TableHead>
                    )}
                    <TableHead>Escanejos</TableHead>
                    <TableHead>Última lectura</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((p, i) => (
                    <TableRow key={p.user_id}>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell>
                        {p.name || `Participant ${p.user_id}`}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {coins(p.guess)}
                      </TableCell>
                      {target !== null && (
                        <TableCell className="text-right tabular-nums">
                          {coins(p.difference!)}
                        </TableCell>
                      )}
                      <TableCell>{p.scans}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {dateTimeLabel(p.scanned_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          ) : (
            <p>Encara no s’ha escanejat cap resposta en aquesta activitat.</p>
          ))}
      </CardContent>
    </Card>
  );
}

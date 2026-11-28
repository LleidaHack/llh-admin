import { useEffect, useMemo, useState } from "react";
import { request, errorMessage } from "@/lib/api";
import { downloadCsv, toCsv } from "@/lib/csv";
import { searchIndex, searchItems } from "@/lib/search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Balance = {
  user_id: number;
  name: string | null;
  nickname: string | null;
  earned: number;
  spent: number;
  balance: number;
};
const coins = (n: number) => n.toLocaleString("ca");

// Real LleidaCoins per person. The public leaderboard ranks by what was
// earned; this is what each person still has to spend on prizes.
export function CoinBalances({
  eventId,
  refresh = 0,
}: {
  eventId: number;
  refresh?: number;
}) {
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{
    key: string;
    data?: Balance[];
    error?: string;
  } | null>(null);
  const key = `${eventId}:${refresh}:${revision}`;
  const current = result?.key === key ? result : null;
  const shown = current ?? result;
  useEffect(() => {
    let active = true;
    request<Balance[]>(`/v1/operations/${eventId}/balances`)
      .then((data) => {
        if (active) setResult({ key, data });
      })
      .catch((error) => {
        if (active) setResult({ key, error: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [eventId, key]);
  const index = useMemo(
    () =>
      searchIndex(
        shown?.data ?? [],
        (b) => `${b.name ?? ""} ${b.nickname ?? ""} ${b.user_id}`,
      ),
    [shown?.data],
  );
  const rows = query.trim() ? searchItems(index, query) : (shown?.data ?? []);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Saldos reals de LleidaCoins</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          El rànquing públic del Live mostra les LleidaCoins guanyades
          (bescanviar premis no fa baixar posicions). Aquí tens el que li queda
          realment a cada persona després dels premis.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            className="max-w-xs"
            aria-label="Cerca participant"
            placeholder="Cerca per nom o nickname"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            variant="outline"
            onClick={() => setRevision((v) => v + 1)}
            disabled={!current}
          >
            Actualitzar
          </Button>
          <Button
            variant="outline"
            disabled={!shown?.data}
            onClick={() =>
              downloadCsv(
                `saldos-lleidacoins-${eventId}.csv`,
                toCsv([
                  [
                    "ID participant",
                    "Nom",
                    "Nickname",
                    "Guanyades",
                    "Gastades en premis",
                    "Saldo real",
                  ],
                  ...(shown?.data ?? []).map((b) => [
                    b.user_id,
                    b.name,
                    b.nickname,
                    b.earned,
                    b.spent,
                    b.balance,
                  ]),
                ]),
              )
            }
          >
            Descarregar CSV
          </Button>
        </div>
        {!shown && <p role="status">Carregant saldos…</p>}
        {shown?.error && <p role="alert">{shown.error}</p>}
        {shown?.data &&
          (rows.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Participant</TableHead>
                  <TableHead className="text-right">Guanyades</TableHead>
                  <TableHead className="text-right">
                    Gastades en premis
                  </TableHead>
                  <TableHead className="text-right">Saldo real</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((b) => (
                  <TableRow key={b.user_id}>
                    <TableCell>
                      {b.name || `Participant ${b.user_id}`}
                      {b.nickname && (
                        <span className="text-muted-foreground">
                          {" "}
                          · {b.nickname}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {coins(b.earned)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {coins(b.spent)}
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums">
                      {coins(b.balance)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p>
              {query.trim()
                ? "Cap participant coincideix amb la cerca."
                : "Encara ningú no té moviments de LleidaCoins."}
            </p>
          ))}
      </CardContent>
    </Card>
  );
}

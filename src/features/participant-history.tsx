import { useEffect, useState } from "react";
import { ErrorBox, Loading } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { request, errorMessage } from "@/lib/api";
import { dateTimeLabel, serverDate } from "@/lib/events";

type Entry = { label: string; at: string | null } & (
  | { kind: "meal"; round?: number }
  | { kind: "activity" }
  | { kind: "coins"; amount: number }
);
type History = {
  checked_in: boolean;
  checked_in_at: string | null;
  entries: Entry[];
};

export function ParticipantHistory({
  eventId,
  userId,
}: {
  eventId: number;
  userId: number;
}) {
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    request<History>(`/v1/operations/${eventId}/participants/${userId}/history`)
      .then((result) => {
        if (active) setHistory(result);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [eventId, userId, attempt]);

  if (error)
    return (
      <div className="space-y-3">
        <ErrorBox error={error} />
        <Button
          variant="outline"
          onClick={() => {
            setError("");
            setAttempt(attempt + 1);
          }}
        >
          Torna-ho a provar
        </Button>
      </div>
    );
  if (!history) return <Loading />;
  const entries = history.entries.toSorted(
    (a, b) =>
      (b.at ? serverDate(b.at).getTime() : 0) -
      (a.at ? serverDate(a.at).getTime() : 0),
  );
  return (
    <div className="space-y-5 pt-2">
      <div>
        <h2 className="font-semibold">Entrada al recinte</h2>
        <p>
          {history.checked_in
            ? "Entrada registrada"
            : "Sense entrada registrada"}
          {history.checked_in &&
            history.checked_in_at &&
            ` · ${dateTimeLabel(history.checked_in_at)}`}
        </p>
      </div>
      <section>
        <h2 className="font-semibold">Historial de participació</h2>
        {entries.length ? (
          <ul className="mt-2 divide-y">
            {entries.map((entry, i) => (
              <li
                key={i}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2"
              >
                <div className="min-w-0 wrap-anywhere">
                  <p className="text-xs text-muted-foreground">
                    {entry.kind === "meal"
                      ? "Àpat"
                      : entry.kind === "activity"
                        ? "Activitat"
                        : "LleidaCoins"}
                    {entry.kind === "meal" &&
                      entry.round &&
                      ` · Ronda ${entry.round}`}
                  </p>
                  <p>
                    {entry.kind === "coins" && (
                      <strong>
                        {entry.amount > 0 ? "+" : ""}
                        {entry.amount} ·{" "}
                      </strong>
                    )}
                    {entry.label}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {entry.at ? (
                    <time dateTime={entry.at}>{dateTimeLabel(entry.at)}</time>
                  ) : (
                    "Sense data registrada"
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted-foreground">
            Encara no hi ha àpats, activitats ni moviments de LleidaCoins
            registrats.
          </p>
        )}
      </section>
    </div>
  );
}

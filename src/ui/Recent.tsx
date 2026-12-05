import { useMemo } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { formatDay, formatEuro } from "../app/format";
import { CATEGORY_LABELS, CONTACT_KINDS, EVENT_TYPES, PURPOSES } from "../app/labels";
import type { RecordState } from "../core/state";
import Reminders from "./Reminders";
import type { Account, Entry, LogEvent, Transaction, Trip } from "../core/types";

interface Row {
  key: string;
  date: string;
  text: string;
  rec: RecordState<unknown>;
  receipts: string[];
}

// The latest entries of every kind, newest first, with conflict markers.
export default function Recent({ onEdit }: { onEdit: (rec: RecordState<unknown>) => void }) {
  const session = useSession();
  const state = useLedgerState();

  const rows = useMemo(() => {
    const accounts = new Map<string, Account>();
    for (const r of state.account.values()) if (r.value) accounts.set(r.id, r.value);
    const out: Row[] = [];
    for (const r of state.trip.values()) {
      if (!r.value) continue;
      const t = r.value as Trip;
      out.push({
        key: r.id,
        date: t.date,
        text: `Fahrt ${t.from} → ${t.to}, ${t.km} km (${PURPOSES[t.purpose] ?? t.purpose})`,
        rec: r,
        receipts: [],
      });
    }
    for (const r of state.transaction.values()) {
      if (!r.value) continue;
      const t = r.value as Transaction;
      out.push({
        key: r.id,
        date: t.date,
        text: `${t.direction === "in" ? "+" : ""}${formatEuro(t.amount)} ${CATEGORY_LABELS[t.category] ?? t.category}${t.payee ? `, ${t.payee}` : ""} · ${accounts.get(t.account)?.label ?? "?"}`,
        rec: r,
        receipts: t.receipts ?? [],
      });
    }
    for (const r of state.entry.values()) {
      if (!r.value) continue;
      const e = r.value as Entry;
      out.push({
        key: r.id,
        date: e.date,
        text: `${EVENT_TYPES[e.type] ?? e.type}${e.contactKind ? ` (${CONTACT_KINDS[e.contactKind]})` : ""}${e.title ? `: ${e.title}` : ""}`,
        rec: r,
        receipts: [],
      });
    }
    return out.sort((a, b) => (a.date === b.date ? (a.rec.head.ts < b.rec.head.ts ? 1 : -1) : a.date < b.date ? 1 : -1));
  }, [state]);

  async function openFile(id: string) {
    const blob = await session.ledger.getFile(id);
    if (!blob) return alertLater("Beleg nicht gefunden.");
    window.open(URL.createObjectURL(blob), "_blank");
  }

  async function remove(row: Row) {
    if (confirm(`Eintrag löschen?\n\n${row.text}\n\nEr bleibt im Verlauf erhalten.`)) {
      await session.ledger.remove(row.rec.type, row.rec.id);
    }
  }

  async function restore(e: LogEvent) {
    await session.ledger.restore(e);
  }

  return (
    <>
      <Reminders />
      {rows.length === 0 && <p className="hint">Noch keine Einträge.</p>}
    <ul className="recent">
      {rows.slice(0, 100).map((r) => (
        <li key={r.key}>
          <div>
            <span className="date">{formatDay(r.date)}</span> {r.text}
          </div>
          {r.rec.conflicts.length > 0 && (
            <div className="conflict">
              Auf zwei Geräten geändert.{" "}
              {r.rec.conflicts.map((c) => (
                <button key={c.id} className="link" onClick={() => restore(c)}>
                  Andere Version wiederherstellen
                </button>
              ))}
            </div>
          )}
          <div className="actions">
            {r.receipts.map((id, i) => (
              <button key={id} className="link" onClick={() => openFile(id)}>
                Beleg {r.receipts.length > 1 ? i + 1 : ""}
              </button>
            ))}
            <button className="link" onClick={() => onEdit(r.rec)}>
              Bearbeiten
            </button>
            <button className="link danger" onClick={() => remove(r)}>
              Löschen
            </button>
          </div>
        </li>
      ))}
    </ul>
    </>
  );
}

function alertLater(text: string) {
  setTimeout(() => alert(text), 0);
}

import { useMemo, useState } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { formatDay, formatEuro } from "../app/format";
import { accountText, artText, categoryText, contactKindText, personText, purposeText, topicText } from "../core/options";
import type { RecordState } from "../core/state";
import Reminders from "./Reminders";
import type { Entry, LogEvent, Transaction, Trip } from "../core/types";

type Filter = "all" | "trip" | "money" | "entry";
const FILTERS: [Filter, string][] = [
  ["all", "Alle"],
  ["trip", "Fahrt"],
  ["money", "Geld"],
  ["entry", "Kontakt"],
];
const FILTER_TYPE = { trip: "trip", money: "transaction", entry: "entry" } as const;

const KIND_LABEL = { trip: "Fahrt", money: "Geld", entry: "Kontakt" } as const;

interface Row {
  key: string;
  date: string;
  kind: keyof typeof KIND_LABEL;
  /** The main fact, in bold: route, payee, title. */
  main: string;
  /** The key figure on the right: km or amount. */
  figure?: string;
  figureClass?: string;
  /** Secondary facts as tags: purpose, category, account, person. */
  tags: string[];
  text: string;
  rec: RecordState<unknown>;
  receipts: string[];
}

// The latest entries of every kind, newest first, with conflict markers.
export default function Recent({ onEdit }: { onEdit: (rec: RecordState<unknown>) => void }) {
  const session = useSession();
  const state = useLedgerState();

  const [filter, setFilter] = useState<Filter>("all");
  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const r of state.trip.values()) {
      if (!r.value) continue;
      const t = r.value as Trip;
      out.push({
        key: r.id,
        date: t.date,
        kind: "trip",
        main: `${t.from} → ${t.to}`,
        figure: `${String(t.km).replace(".", ",")} km${t.oneWay ? " einfach" : ""}`,
        tags: [purposeText(state, t), personText(state, t.driver, t.driverName)].filter(Boolean),
        text: `Fahrt ${t.from} → ${t.to}, ${t.km} km${t.oneWay ? " (nur Hinfahrt)" : ""} (${purposeText(state, t)})`,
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
        kind: "money",
        main: t.payee || categoryText(state, t),
        figure: `${t.direction === "in" ? "+ " : "− "}${formatEuro(t.amount)}`,
        figureClass: t.direction === "in" ? "in" : "out",
        tags: [
          ...(t.payee ? [categoryText(state, t)] : []),
          accountText(state, t.account, t.accountLabel) || "?",
          ...(t.reimbursable ? ["erstattbar"] : []),
        ],
        text: `${t.direction === "in" ? "+" : ""}${formatEuro(t.amount)} ${categoryText(state, t)}${t.payee ? `, ${t.payee}` : ""} · ${accountText(state, t.account, t.accountLabel) || "?"}`,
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
        kind: "entry",
        main: e.title || artText(state, e),
        figure: e.dateEnd ? `bis ${formatDay(e.dateEnd)}` : undefined,
        tags: [
          ...(e.title ? [artText(state, e)] : []),
          ...(e.contactKind ? [contactKindText(state, e)] : []),
          ...(e.topic && e.type === "matter" ? [topicText(state, e)] : []),
          personText(state, e.person, e.personName),
        ].filter(Boolean),
        text: `${artText(state, e)}${e.contactKind ? ` (${contactKindText(state, e)})` : ""}${e.title ? `: ${e.title}` : ""}`,
        rec: r,
        receipts: [],
      });
    }
    return out.sort((a, b) => (a.date === b.date ? (a.rec.head.ts < b.rec.head.ts ? 1 : -1) : a.date < b.date ? 1 : -1));
  }, [state]);

  const shown = filter === "all" ? rows : rows.filter((r) => r.rec.type === FILTER_TYPE[filter]);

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
      <div className="row filter no-print">
        {FILTERS.map(([k, label]) => (
          <button key={k} className={filter === k ? "" : "secondary"} onClick={() => setFilter(k)}>
            {label}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="hint">Noch keine Einträge.</p>}
    <ul className="recent">
      {shown.slice(0, 200).map((r) => (
        <li key={r.key}>
          <div className="head">
            <span className={`kind ${r.kind}`}>{KIND_LABEL[r.kind]}</span>
            <span className="date">{formatDay(r.date)}</span>
            {r.figure && <span className={`figure ${r.figureClass ?? ""}`}>{r.figure}</span>}
          </div>
          <div className="main">{r.main}</div>
          {r.tags.length > 0 && (
            <div className="tags">
              {r.tags.map((t, i) => (
                <span key={i} className="tag">
                  {t}
                </span>
              ))}
            </div>
          )}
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

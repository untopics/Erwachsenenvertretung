import { useEffect, useState } from "react";
import { formatDay, formatEuro, pb } from "./pb.js";
import { CATEGORY_LABELS, CONTACT_KINDS, EVENT_TYPES, PURPOSES } from "./labels.js";

// The last entries of every kind, newest first.
export default function Recent({ lookups }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const opts = { sort: "-created" };
    Promise.all([
      pb.collection("trips").getList(1, 20, opts),
      pb.collection("transactions").getList(1, 20, opts),
      pb.collection("events").getList(1, 20, opts),
    ])
      .then(([trips, txs, events]) => {
        const accounts = Object.fromEntries(lookups.accounts.map((a) => [a.id, a.label]));
        const all = [
          ...trips.items.map((t) => ({
            id: t.id,
            created: t.created,
            date: t.date,
            text: `Fahrt ${t.from} → ${t.to}, ${t.km} km (${PURPOSES[t.purpose] || t.purpose})`,
          })),
          ...txs.items.map((t) => ({
            id: t.id,
            created: t.created,
            date: t.date,
            text: `${formatEuro(t.amount)} ${CATEGORY_LABELS[t.category] || t.category}${t.payee ? `, ${t.payee}` : ""} · ${accounts[t.account] || "?"}${t.receipt.length ? " · Beleg" : ""}`,
          })),
          ...events.items.map((ev) => ({
            id: ev.id,
            created: ev.created,
            date: ev.date_start,
            text: `${EVENT_TYPES[ev.type]}${ev.contact_kind ? ` (${CONTACT_KINDS[ev.contact_kind]})` : ""}${ev.title ? `: ${ev.title}` : ""}`,
          })),
        ].sort((a, b) => (a.created < b.created ? 1 : -1));
        setRows(all.slice(0, 30));
      })
      .catch((e) => setError(e.message));
  }, [lookups]);

  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p>Lade…</p>;
  if (rows.length === 0) return <p className="hint">Noch keine Einträge.</p>;
  return (
    <ul className="recent">
      {rows.map((r) => (
        <li key={r.id}>
          <span className="date">{formatDay(r.date)}</span> {r.text}
        </li>
      ))}
    </ul>
  );
}

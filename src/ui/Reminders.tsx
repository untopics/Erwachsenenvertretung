import { useMemo } from "react";
import { useLedgerState } from "../app/hooks";
import { formatDay, today } from "../app/format";
import { reminders } from "../core/reminders";

export default function Reminders() {
  const state = useLedgerState();
  const list = useMemo(() => reminders(state, today()), [state]);
  if (list.length === 0) return null;
  return (
    <section className="card reminders">
      <h2>Erinnerungen</h2>
      <ul className="plain">
        {list.map((r) => (
          <li key={r.key} className={r.overdue ? "error" : ""}>
            <strong>{formatDay(r.date)}</strong> {r.title}
            {r.detail && <span className="hint"> · {r.detail}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

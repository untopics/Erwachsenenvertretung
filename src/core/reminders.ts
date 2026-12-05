// Reminders are computed from the records, never written by hand.

import { live, type State } from "./state";

export interface Reminder {
  key: string;
  date: string; // due date
  title: string;
  detail?: string;
  overdue: boolean;
  /** Record to open, if any. */
  ref?: { type: "document" | "claim" | "transaction" | "report"; id: string };
}

function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function reminders(state: State, today: string): Reminder[] {
  const out: Reminder[] = [];

  for (const d of live(state, "document")) {
    if (d.deadline && !d.done && d.deadline <= addDays(today, 30)) {
      out.push({
        key: `deadline-${d.id}`,
        date: d.deadline,
        title: `Frist: ${d.title}`,
        detail: d.issuer,
        overdue: d.deadline < today,
        ref: { type: "document", id: d.id },
      });
    }
    // Court term (Bestellung) ends: start early, re-appointment takes time.
    const lead = d.type === "court_decision" ? 180 : 60;
    if (d.validUntil && d.validUntil <= addDays(today, lead)) {
      out.push({
        key: `expiry-${d.id}`,
        date: d.validUntil,
        title: d.type === "court_decision" ? `Bestellung endet: ${d.title}` : `Läuft ab: ${d.title}`,
        detail: d.issuer,
        overdue: d.validUntil < today,
        ref: { type: "document", id: d.id },
      });
    }
  }

  // Lebenssituationsbericht: yearly, usually at year end.
  const year = Number(today.slice(0, 4));
  if (today >= `${year}-11-15` && !state.report.get(`lsb-${year}`)?.value) {
    out.push({
      key: `report-${year}`,
      date: `${year}-12-31`,
      title: `Lebenssituationsbericht ${year} vorbereiten`,
      detail: "Unter Berichte den Entwurf prüfen und speichern.",
      overdue: false,
      ref: { type: "report", id: `lsb-${year}` },
    });
  }

  for (const c of live(state, "claim")) {
    if (c.status === "draft") {
      out.push({
        key: `claim-draft-${c.id}`,
        date: today,
        title: `Erstattung noch nicht eingereicht: ${c.title}`,
        overdue: false,
        ref: { type: "claim", id: c.id },
      });
    } else if (c.status === "submitted" && c.submitted && addDays(c.submitted, 60) <= today) {
      out.push({
        key: `claim-open-${c.id}`,
        date: addDays(c.submitted, 60),
        title: `Seit 60 Tagen keine Zahlung: ${c.title}`,
        detail: `Eingereicht am ${c.submitted}`,
        overdue: true,
        ref: { type: "claim", id: c.id },
      });
    }
  }

  // Reimbursable costs not yet in any claim, older than 30 days.
  const inClaims = new Set(live(state, "claim").flatMap((c) => (c.status === "rejected" ? [] : c.transactions)));
  const old = live(state, "transaction").filter(
    (t) => t.direction === "out" && t.reimbursable && !inClaims.has(t.id) && addDays(t.date, 30) <= today,
  );
  if (old.length > 0) {
    out.push({
      key: "unclaimed",
      date: today,
      title: `${old.length === 1 ? "Eine erstattbare Ausgabe" : `${old.length} erstattbare Ausgaben`} noch nicht eingereicht`,
      detail: "Unter Berichte → ÖGK ein Paket erstellen.",
      overdue: false,
    });
  }

  return out.sort((a, b) => (a.overdue === b.overdue ? a.date.localeCompare(b.date) : a.overdue ? -1 : 1));
}

// Yearly CSV exports. Semicolon separator and decimal comma, so the files
// open directly in Excel with Austrian settings. Starts with a BOM for UTF-8.

import { CATEGORY_LABELS, CONTACT_KINDS, EVENT_TYPES, PURPOSES, TOPICS } from "./labels";
import { live, type State } from "./state";

type Cell = string | number | boolean | undefined | null;

function cell(v: Cell): string {
  if (v === undefined || v === null) return "";
  const s = typeof v === "number" ? String(v).replace(".", ",") : typeof v === "boolean" ? (v ? "ja" : "nein") : v;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

function inYear(date: string, year: number): boolean {
  return date.startsWith(`${year}-`);
}

function personNames(state: State): Map<string, string> {
  return new Map(live(state, "person").map((p) => [p.id, p.name]));
}

export function tripsCsv(state: State, year: number): string {
  const names = personNames(state);
  const rows = live(state, "trip")
    .filter((t) => inYear(t.date, year))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => [
      t.date,
      names.get(t.driver) ?? "",
      t.from,
      t.to,
      t.km,
      PURPOSES[t.purpose] ?? t.purpose,
      t.representedOnBoard,
      t.escortNeeded,
      t.confirmationCollected,
      t.notes,
      t.id,
    ]);
  return toCsv(
    ["Datum", "Fahrer", "Von", "Nach", "km", "Zweck", "Tochter dabei", "Begleitung", "Bestätigung", "Notiz", "ID"],
    rows,
  );
}

export function transactionsCsv(state: State, year: number): string {
  const names = personNames(state);
  const accounts = new Map(live(state, "account").map((a) => [a.id, a]));
  const rows = live(state, "transaction")
    .filter((t) => inYear(t.date, year))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => {
      const acc = accounts.get(t.account);
      return [
        t.date,
        t.direction === "out" ? -t.amount : t.amount,
        CATEGORY_LABELS[t.category] ?? t.category,
        t.payee,
        acc?.label ?? "",
        acc ? acc.owners.map((o) => names.get(o) ?? "?").join(" + ") : "",
        t.reimbursable,
        t.receipts?.length ?? 0,
        t.notes,
        t.id,
      ];
    });
  return toCsv(
    ["Datum", "Betrag", "Kategorie", "Empfänger", "Konto", "Wessen Geld", "Erstattbar", "Belege", "Notiz", "ID"],
    rows,
  );
}

export function entriesCsv(state: State, year: number): string {
  const names = personNames(state);
  const rows = live(state, "entry")
    .filter((e) => inYear(e.date, year))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => [
      e.date,
      e.dateEnd,
      EVENT_TYPES[e.type] ?? e.type,
      e.contactKind ? CONTACT_KINDS[e.contactKind] : e.topic ? TOPICS[e.topic] : "",
      e.person ? names.get(e.person) : "",
      e.title,
      e.notes,
      e.followUp,
      e.courtApprovalNeeded,
      e.id,
    ]);
  return toCsv(
    ["Datum", "Bis", "Art", "Unterart", "Elternteil", "Kurzbeschreibung", "Notiz", "Offene Schritte", "Genehmigung", "ID"],
    rows,
  );
}

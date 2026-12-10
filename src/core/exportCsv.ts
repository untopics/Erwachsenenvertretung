// Yearly CSV exports. Semicolon separator and decimal comma, so the files
// open directly in Excel with Austrian settings. Starts with a BOM for UTF-8.

import { accountText, artText, categoryText, contactKindText, personText, purposeText, topicText } from "./options";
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
  const rows = live(state, "trip")
    .filter((t) => inYear(t.date, year))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => [
      t.date,
      personText(state, t.driver, t.driverName),
      t.from,
      t.to,
      t.km,
      Boolean(t.oneWay),
      purposeText(state, t),
      t.representedOnBoard,
      t.escortNeeded,
      t.confirmationCollected,
      t.notes,
      t.id,
    ]);
  return toCsv(
    ["Datum", "Fahrer", "Von", "Nach", "km", "Nur Hinfahrt", "Zweck", "Tochter dabei", "Begleitung", "Bestätigung", "Notiz", "ID"],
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
        categoryText(state, t),
        t.payee,
        accountText(state, t.account, t.accountLabel),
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
  const rows = live(state, "entry")
    .filter((e) => inYear(e.date, year))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => [
      e.date,
      e.dateEnd,
      artText(state, e),
      e.contactKind ? contactKindText(state, e) : e.topic ? topicText(state, e) : "",
      personText(state, e.person, e.personName),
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

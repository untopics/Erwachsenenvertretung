// Configurable choice lists (Zweck, Orte, Kategorien, Kontaktart, Art …).
//
// Each list starts with built-in defaults. The parents can rename, hide
// and add entries; every change is an "option" record in the event log.
//
// Entries store both the option id and the text shown at the time
// (e.g. purpose + purposeLabel). Reports print the stored text; the id is
// only used to rename across entries. If an option is deleted, the stored
// text still works.

import {
  CATEGORY_LABELS,
  CONTACT_KINDS,
  DOCUMENT_TYPES,
  EVENT_TYPES,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PURPOSES,
  TOPICS,
} from "./labels";
import { live, type State } from "./state";
import type { Account, Entry, EntryType, Person, Transaction, Trip } from "./types";

export type OptionList =
  | "purpose"
  | "place"
  | "expense_category"
  | "income_category"
  | "entry_type"
  | "contact_kind"
  | "topic"
  | "document_type";

export interface OptionRecord {
  id: string; // record id: `${list}:${value}`
  list: OptionList;
  value: string; // stored in entries
  label: string;
  hidden?: boolean;
  /** entry_type only: which built-in behaviour the custom Art has. */
  kind?: EntryType;
  /** place only: optional address or note. */
  note?: string;
}

export interface Option {
  value: string;
  label: string;
  hidden?: boolean;
  builtIn: boolean;
  /** Built-in options the app's logic depends on: rename only. */
  locked: boolean;
  kind?: EntryType;
  note?: string;
}

export const OPTION_LISTS: Record<OptionList, { title: string; defaults: Record<string, string>; locked?: string[] }> = {
  purpose: { title: "Zweck (Fahrten)", defaults: PURPOSES },
  place: { title: "Orte", defaults: {} },
  expense_category: { title: "Kategorien (Ausgaben)", defaults: EXPENSE_CATEGORIES },
  income_category: {
    title: "Kategorien (Einnahmen)",
    defaults: INCOME_CATEGORIES,
    // The tax sheet and ÖGK claims depend on these.
    locked: ["reimbursement", "family_allowance", "care_allowance"],
  },
  entry_type: {
    title: "Art (Kontakt und Ereignisse)",
    defaults: EVENT_TYPES,
    // The Lebenssituationsbericht sorts entries by these.
    locked: Object.keys(EVENT_TYPES),
  },
  contact_kind: { title: "Kontaktart", defaults: CONTACT_KINDS },
  topic: { title: "Bereich (Angelegenheiten)", defaults: TOPICS },
  document_type: { title: "Dokumentart", defaults: DOCUMENT_TYPES, locked: ["prescription_fee_exemption", "court_decision"] },
};

export function optionRecordId(list: OptionList, value: string): string {
  return `${list}:${value}`;
}

/** The current options of a list, in order: defaults first, then own ones. */
export function options(state: State, list: OptionList, includeHidden = false): Option[] {
  const def = OPTION_LISTS[list];
  const records = new Map<string, OptionRecord>();
  for (const r of state.option.values()) {
    const v = r.value as OptionRecord | null;
    if (v && v.list === list) records.set(v.value, v);
  }
  const out: Option[] = [];
  for (const [value, label] of Object.entries(def.defaults)) {
    const rec = records.get(value);
    records.delete(value);
    if (rec?.hidden && !includeHidden) continue;
    out.push({
      hidden: rec?.hidden,
      value,
      label: rec?.label ?? label,
      builtIn: true,
      locked: def.locked?.includes(value) ?? false,
      kind: list === "entry_type" ? (value as EntryType) : undefined,
      note: rec?.note,
    });
  }
  for (const rec of records.values()) {
    if (rec.hidden && !includeHidden) continue;
    out.push({ hidden: rec.hidden, value: rec.value, label: rec.label, builtIn: false, locked: false, kind: rec.kind, note: rec.note });
  }
  return out;
}

export function optionMap(state: State, list: OptionList): Record<string, string> {
  return Object.fromEntries(options(state, list).map((o) => [o.value, o.label]));
}

/**
 * The text for a stored value: the text saved with the entry, else the
 * option's current label (also hidden ones), else the built-in label.
 */
export function labelFor(state: State, list: OptionList, value: string | undefined, stored?: string): string {
  if (stored) return stored;
  if (!value) return "";
  const rec = state.option.get(optionRecordId(list, value))?.value as OptionRecord | null | undefined;
  return rec?.label ?? OPTION_LISTS[list].defaults[value] ?? value;
}

/** The behaviour (built-in kind) of an entry type option. */
export function entryKind(state: State, value: string): EntryType {
  if (value in EVENT_TYPES) return value as EntryType;
  const rec = state.option.get(optionRecordId("entry_type", value))?.value as OptionRecord | null | undefined;
  return rec?.kind ?? "contact";
}

/** Earlier free-text values of a field, most used first (for suggestions). */
export function previousValues(values: (string | undefined)[], limit = 30): string[] {
  const count = new Map<string, number>();
  for (const v of values) {
    const t = v?.trim();
    if (t) count.set(t, (count.get(t) ?? 0) + 1);
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([v]) => v);
}

// Display texts for stored records: the text saved with the entry first.

export function purposeText(state: State, t: Trip): string {
  return labelFor(state, "purpose", t.purpose, t.purposeLabel);
}

export function categoryText(state: State, t: Transaction): string {
  if (t.categoryLabel) return t.categoryLabel;
  const list = t.direction === "in" ? "income_category" : "expense_category";
  const rec = state.option.get(optionRecordId(list, t.category))?.value as OptionRecord | null | undefined;
  return rec?.label ?? CATEGORY_LABELS[t.category] ?? t.category;
}

export function artText(state: State, e: Entry): string {
  return labelFor(state, "entry_type", e.art ?? e.type, e.artLabel);
}

export function contactKindText(state: State, e: Entry): string {
  return labelFor(state, "contact_kind", e.contactKind, e.contactKindLabel);
}

export function topicText(state: State, e: Entry): string {
  return labelFor(state, "topic", e.topic, e.topicLabel);
}

/** Person names: the current name (a rename is a correction), else the stored one. */
export function personText(state: State, id: string | undefined, stored?: string): string {
  if (!id) return stored ?? "";
  const p = state.person.get(id)?.value as Person | null | undefined;
  return p?.name ?? stored ?? "";
}

export function accountText(state: State, id: string, stored?: string): string {
  const a = state.account.get(id)?.value as Account | null | undefined;
  return a?.label ?? stored ?? "";
}

/**
 * Update events that carry a renamed option's new text into existing
 * entries. Returns [type, new value] pairs for the caller to save.
 */
export function renameInEntries(
  state: State,
  list: OptionList,
  value: string,
  label: string,
): Array<["trip", Trip] | ["transaction", Transaction] | ["entry", Entry]> {
  const out: Array<["trip", Trip] | ["transaction", Transaction] | ["entry", Entry]> = [];
  if (list === "purpose") {
    for (const t of live(state, "trip")) if (t.purpose === value && t.purposeLabel !== label) out.push(["trip", { ...t, purposeLabel: label }]);
  }
  if (list === "place") {
    for (const t of live(state, "trip")) {
      const n = { ...t };
      if (t.fromPlace === value) n.from = label;
      if (t.toPlace === value) n.to = label;
      if (n.from !== t.from || n.to !== t.to) out.push(["trip", n]);
    }
  }
  if (list === "expense_category" || list === "income_category") {
    const dir = list === "income_category" ? "in" : "out";
    for (const t of live(state, "transaction"))
      if (t.direction === dir && t.category === value && t.categoryLabel !== label) out.push(["transaction", { ...t, categoryLabel: label }]);
  }
  if (list === "entry_type") {
    for (const e of live(state, "entry")) if ((e.art ?? e.type) === value && e.artLabel !== label) out.push(["entry", { ...e, artLabel: label }]);
  }
  if (list === "contact_kind") {
    for (const e of live(state, "entry"))
      if (e.contactKind === value && e.contactKindLabel !== label) out.push(["entry", { ...e, contactKindLabel: label }]);
  }
  if (list === "topic") {
    for (const e of live(state, "entry")) if (e.topic === value && e.topicLabel !== label) out.push(["entry", { ...e, topicLabel: label }]);
  }
  return out;
}

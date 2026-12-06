// Lebenssituationsbericht: a draft built from the year's records.
//
// Section titles, order and wording come from an editable template, so
// the parents can match the court's format themselves. The generated text
// is only a draft; the parents edit it before printing.

import { contactKindText, personText, topicText } from "./options";
import { live, type State } from "./state";
import type { Entry, ReportTemplate, TemplateSection } from "./types";

export const REPORT_TEMPLATE_ID = "lsb";

export const DEFAULT_TEMPLATE: ReportTemplate = {
  id: REPORT_TEMPLATE_ID,
  title: "Bericht über die Lebenssituation von {name} im Jahr {jahr}",
  sections: [
    {
      key: "contacts",
      title: "Persönlicher Kontakt (Art und Häufigkeit)",
      source: "contacts",
      intro: "Im Jahr {jahr} hatten {vertreter} regelmäßig persönlichen Kontakt mit {name}.",
    },
    {
      key: "residence",
      title: "Wohnsituation",
      source: "residence",
      intro: "",
    },
    {
      key: "health",
      title: "Geistiges und körperliches Befinden",
      source: "health",
      intro: "",
    },
    {
      key: "done",
      title: "Im vergangenen Jahr erledigte Angelegenheiten",
      source: "matters_done",
      intro: "",
    },
    {
      key: "planned",
      title: "Für das kommende Jahr geplante Angelegenheiten",
      source: "matters_planned",
      intro: "",
    },
    {
      key: "notes",
      title: "Sonstiges",
      source: "text",
      intro: "",
    },
  ],
};

export const SECTION_SOURCES: Record<TemplateSection["source"], string> = {
  contacts: "Kontakte (Anzahl je Monat und Art)",
  residence: "Wohnsituation (Einträge „Wohnsituation geändert“)",
  health: "Termine und stationäre Aufenthalte",
  matters_done: "Erledigte Angelegenheiten",
  matters_planned: "Offene Schritte aus Angelegenheiten",
  text: "Nur Freitext",
};

const MONTHS = ["Jän.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];

// Plural forms for the built-in contact kinds (keyed by their default text).
const CONTACT_PLURALS: Record<string, [string, string]> = {
  Besuch: ["Besuch", "Besuche"],
  Telefonat: ["Telefonat", "Telefonate"],
  Ausflug: ["Ausflug", "Ausflüge"],
  Zusammenleben: ["Zeitraum Zusammenleben", "Zeiträume Zusammenleben"],
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}


export interface GeneratedSection {
  key: string;
  title: string;
  text: string;
  /** Record ids the text is based on, so each statement can be traced. */
  sources: string[];
}

export interface GeneratedReport {
  year: number;
  title: string;
  period: { from: string; to: string };
  sections: GeneratedSection[];
}

function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

function formatDay(day: string): string {
  const [y, m, d] = day.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}`;
}

export function generateReport(state: State, year: number, template: ReportTemplate = DEFAULT_TEMPLATE): GeneratedReport {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const persons = live(state, "person");
  const represented = persons.find((p) => p.role === "represented");
  const representatives = persons.filter((p) => p.role === "representative").map((p) => p.name);
  const vars = {
    jahr: String(year),
    name: represented?.name ?? "der vertretenen Person",
    vertreter: joinNames(representatives) || "die Erwachsenenvertreter",
  };

  const entries = live(state, "entry").sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const inYear = entries.filter((e) => e.date >= from && e.date <= to);

  const sections = template.sections.map((s): GeneratedSection => {
    const body = buildSection(state, s, inYear, entries, year);
    const intro = fill(s.intro, vars).trim();
    return {
      key: s.key,
      title: fill(s.title, vars),
      text: [intro, body.text].filter(Boolean).join("\n\n"),
      sources: body.sources,
    };
  });

  return { year, title: fill(template.title, vars), period: { from, to }, sections };
}

function buildSection(
  state: State,
  s: TemplateSection,
  inYear: Entry[],
  all: Entry[],
  year: number,
): { text: string; sources: string[] } {
  switch (s.source) {
    case "contacts":
      return contacts(state, inYear.filter((e) => e.type === "contact"));
    case "residence":
      return residence(all.filter((e) => e.type === "residence"), year);
    case "health":
      return health(inYear.filter((e) => e.type === "appointment" || e.type === "inpatient_stay"));
    case "matters_done":
      return mattersDone(state, inYear.filter((e) => e.type === "matter"));
    case "matters_planned":
      return mattersPlanned(inYear.filter((e) => e.type === "matter" && e.followUp?.trim()));
    case "text":
      return { text: "", sources: [] };
  }
}

function contacts(state: State, list: Entry[]) {
  if (list.length === 0) return { text: "(Keine Kontakte erfasst.)", sources: [] };
  const byKind = new Map<string, number>();
  const byMonth = new Array(12).fill(0) as number[];
  const byPerson = new Map<string, number>();
  for (const e of list) {
    const kind = e.contactKind ? contactKindText(state, e) : "Besuch";
    byKind.set(kind, (byKind.get(kind) ?? 0) + 1);
    byMonth[Number(e.date.slice(5, 7)) - 1] += 1;
    const who = personText(state, e.person, e.personName);
    if (who) byPerson.set(who, (byPerson.get(who) ?? 0) + 1);
  }
  const kinds = [...byKind.entries()].map(([k, n]) => {
    const forms = CONTACT_PLURALS[k];
    return forms ? plural(n, forms[0], forms[1]) : `${k}: ${n}`;
  });
  const months = byMonth
    .map((n, i) => (n ? `${MONTHS[i]} ${n}` : ""))
    .filter(Boolean)
    .join(", ");
  const lines = [`Insgesamt ${plural(list.length, "Kontakt", "Kontakte")}: ${kinds.join(", ")}.`, `Nach Monaten: ${months}.`];
  if (byPerson.size > 1) {
    lines.push(
      `Davon ${[...byPerson.entries()].map(([who, n]) => `${who} ${n}`).join(", ")}.`,
    );
  }
  const activeMonths = byMonth.filter(Boolean).length;
  lines.push(`Kontakt bestand in ${activeMonths} von 12 Monaten.`);
  return { text: lines.join("\n"), sources: list.map((e) => e.id) };
}

function residence(list: Entry[], year: number) {
  const end = `${year}-12-31`;
  const before = list.filter((e) => e.date <= end);
  if (before.length === 0) return { text: "(Wohnsituation noch nicht erfasst.)", sources: [] };
  const current = before[before.length - 1];
  const changes = before.filter((e) => e.date >= `${year}-01-01`);
  const lines = [`Stand ${formatDay(end)}: ${describe(current)}`];
  if (changes.length > 0) {
    lines.push(
      "Änderungen im Jahr:",
      ...changes.map((e) => `- ${formatDay(e.date)}: ${describe(e)}`),
    );
  } else {
    lines.push(`Keine Änderung im Jahr ${year}.`);
  }
  return { text: lines.join("\n"), sources: [current.id, ...changes.map((e) => e.id)] };
}

function health(list: Entry[]) {
  if (list.length === 0) return { text: "(Keine Termine oder Aufenthalte erfasst.)", sources: [] };
  const stays = list.filter((e) => e.type === "inpatient_stay");
  const appts = list.filter((e) => e.type === "appointment");
  const lines: string[] = [];
  if (stays.length) {
    lines.push(
      "Stationäre Aufenthalte:",
      ...stays.map((e) => `- ${formatDay(e.date)}${e.dateEnd ? ` bis ${formatDay(e.dateEnd)}` : ""}: ${describe(e)}`),
    );
  }
  if (appts.length) {
    lines.push(`Termine (${appts.length}):`, ...appts.map((e) => `- ${formatDay(e.date)}: ${describe(e)}`));
  }
  return { text: lines.join("\n"), sources: list.map((e) => e.id) };
}

function mattersDone(state: State, list: Entry[]) {
  if (list.length === 0) return { text: "(Keine Angelegenheiten erfasst.)", sources: [] };
  const lines = list.map((e) => {
    const topic = e.topic ? `${topicText(state, e)}: ` : "";
    const approval = e.courtApprovalNeeded ? " (gerichtliche Genehmigung nötig)" : "";
    return `- ${formatDay(e.date)} ${topic}${describe(e)}${approval}`;
  });
  return { text: lines.join("\n"), sources: list.map((e) => e.id) };
}

function mattersPlanned(list: Entry[]) {
  if (list.length === 0) return { text: "", sources: [] };
  return {
    text: list.map((e) => `- ${e.followUp!.trim()}${e.title ? ` (zu: ${e.title})` : ""}`).join("\n"),
    sources: list.map((e) => e.id),
  };
}

function describe(e: Entry): string {
  return [e.title, e.notes].filter((x) => x && x.trim()).join(". ") || "(ohne Beschreibung)";
}

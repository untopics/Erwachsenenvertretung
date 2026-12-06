import { describe, expect, it } from "vitest";
import { entriesCsv, transactionsCsv } from "./exportCsv";
import { DEFAULT_TEMPLATE, generateReport } from "./report";
import { buildState } from "./state";
import type { LogEvent, RecordType } from "./types";

let n = 0;
function create(type: RecordType, recordId: string, payload: Record<string, unknown>): LogEvent {
  n += 1;
  return {
    id: `e${n}`,
    device: "d1",
    ts: `${String(1000 + n).padStart(13, "0")}-000000-d1`,
    type,
    recordId,
    op: "create",
    payload,
    prev: null,
    schema: 1,
  };
}

const events = [
  create("person", "kid", { name: "Tochter T", role: "represented" }),
  create("person", "k", { name: "Elternteil A", role: "representative" }),
  create("person", "f", { name: "Elternteil B", role: "representative" }),
  create("account", "acc", { label: "Giro A", owners: ["k"], kind: "bank" }),
  create("entry", "c1", { type: "contact", date: "2026-01-05", contactKind: "visit", person: "k" }),
  create("entry", "c2", { type: "contact", date: "2026-01-20", contactKind: "call", person: "f" }),
  create("entry", "c3", { type: "contact", date: "2026-03-02", contactKind: "visit", person: "k" }),
  create("entry", "c0", { type: "contact", date: "2025-12-30", contactKind: "visit", person: "k" }),
  create("entry", "r1", { type: "residence", date: "2024-06-01", title: "Betreute WG" }),
  create("entry", "h1", { type: "inpatient_stay", date: "2026-04-01", dateEnd: "2026-04-05", title: "Klinik" }),
  create("entry", "m1", {
    type: "matter",
    date: "2026-05-10",
    topic: "money",
    title: "Antrag Pflegegeld",
    followUp: "Bescheid prüfen",
  }),
  create("transaction", "t1", {
    date: "2026-02-01",
    amount: 12.5,
    direction: "out",
    account: "acc",
    category: "medication",
    payee: 'Apotheke "Zur Linde"',
    receipts: ["x"],
    reimbursable: false,
  }),
];

describe("generateReport", () => {
  const report = generateReport(buildState(events), 2026);
  const section = (key: string) => report.sections.find((s) => s.key === key)!;

  it("fills title and names from the template", () => {
    expect(report.title).toBe("Bericht über die Lebenssituation von Tochter T im Jahr 2026");
    expect(section("contacts").text).toContain("Elternteil A und Elternteil B");
  });

  it("counts only the year's contacts, by kind and month", () => {
    const text = section("contacts").text;
    expect(text).toContain("Insgesamt 3 Kontakte: 2 Besuche, 1 Telefonat.");
    expect(text).toContain("Jän. 2, März 1");
    expect(text).toContain("Davon Elternteil A 2, Elternteil B 1.");
    expect(section("contacts").sources).toEqual(["c1", "c2", "c3"]);
  });

  it("carries the residence over from earlier years", () => {
    expect(section("residence").text).toContain("Stand 31.12.2026: Betreute WG");
    expect(section("residence").text).toContain("Keine Änderung im Jahr 2026.");
  });

  it("lists stays, matters and planned follow-ups", () => {
    expect(section("health").text).toContain("01.04.2026 bis 05.04.2026: Klinik");
    expect(section("done").text).toContain("10.05.2026 Geld: Antrag Pflegegeld");
    expect(section("planned").text).toContain("Bescheid prüfen (zu: Antrag Pflegegeld)");
  });

  it("follows an edited template", () => {
    const tpl = {
      ...DEFAULT_TEMPLATE,
      sections: [{ key: "a", title: "Kontakte {jahr}", source: "contacts" as const, intro: "" }],
    };
    const r = generateReport(buildState(events), 2026, tpl);
    expect(r.sections.map((s) => s.title)).toEqual(["Kontakte 2026"]);
  });
});

describe("CSV export", () => {
  it("writes Excel-friendly rows with whose money it was", () => {
    const csv = transactionsCsv(buildState(events), 2026);
    expect(csv.startsWith("﻿Datum;Betrag;")).toBe(true);
    expect(csv).toContain('2026-02-01;-12,5;Medikamente / Rezeptgebühr;"Apotheke ""Zur Linde""";Giro A;Elternteil A;nein;1;;t1');
  });

  it("exports only the chosen year", () => {
    const csv = entriesCsv(buildState(events), 2026);
    expect(csv).not.toContain("2025-12-30");
    expect(csv.trim().split("\r\n")).toHaveLength(6); // header + 5 entries of 2026
  });
});

import { describe, expect, it } from "vitest";
import { entriesCsv, tripsCsv } from "./exportCsv";
import { entryKind, labelFor, options, previousValues, purposeText, renameInEntries } from "./options";
import { generateReport } from "./report";
import { buildState } from "./state";
import type { LogEvent, RecordType } from "./types";

let n = 0;
function ev(type: RecordType, recordId: string, payload: Record<string, unknown> | null, prev: string | null = null): LogEvent {
  n += 1;
  return {
    id: `o${n}`,
    device: "d1",
    ts: `${String(1000 + n).padStart(13, "0")}-000000-d1`,
    type,
    recordId,
    op: payload ? (prev ? "update" : "create") : "delete",
    payload,
    prev,
    schema: 1,
  };
}

describe("options", () => {
  const events = [
    ev("option", "purpose:doctor", { list: "purpose", value: "doctor", label: "Hausarzt" }),
    ev("option", "purpose:pharmacy", { list: "purpose", value: "pharmacy", label: "Apotheke", hidden: true }),
    ev("option", "purpose:x1", { list: "purpose", value: "x1", label: "Zahnarzt" }),
    ev("option", "entry_type:x2", { list: "entry_type", value: "x2", label: "Elterngespräch", kind: "contact" }),
    ev("option", "contact_kind:x3", { list: "contact_kind", value: "x3", label: "Videotelefonat" }),
    ev("person", "p1", { name: "Elternteil A", role: "representative" }),
    ev("trip", "t1", { date: "2026-02-01", driver: "p1", from: "A", to: "B", km: 10, purpose: "x1", purposeLabel: "Zahnarzt (alt)" }),
    ev("trip", "t2", { date: "2026-02-02", driver: "gone", driverName: "Elternteil X", from: "A", to: "B", km: 10, purpose: "x1" }),
    ev("entry", "e1", { type: "contact", art: "x2", artLabel: "Elterngespräch", date: "2026-03-01", contactKind: "x3", contactKindLabel: "Videotelefonat", person: "p1" }),
    ev("entry", "e2", { type: "contact", date: "2026-03-02", contactKind: "visit", person: "p1" }),
  ];
  const state = buildState(events);

  it("merges defaults with renames, hidden and custom options", () => {
    const list = options(state, "purpose");
    expect(list.find((o) => o.value === "doctor")?.label).toBe("Hausarzt");
    expect(list.some((o) => o.value === "pharmacy")).toBe(false);
    expect(list[list.length - 1]).toMatchObject({ value: "x1", label: "Zahnarzt", builtIn: false });
    expect(options(state, "income_category").find((o) => o.value === "reimbursement")?.locked).toBe(true);
  });

  it("prefers the text stored with the entry", () => {
    const t1 = state.trip.get("t1")!.value!;
    expect(purposeText(state, t1)).toBe("Zahnarzt (alt)");
    expect(purposeText(state, state.trip.get("t2")!.value!)).toBe("Zahnarzt");
    expect(labelFor(state, "purpose", "pharmacy")).toBe("Apotheke");
    expect(labelFor(state, "purpose", "deleted-id", "Alter Text")).toBe("Alter Text");
    expect(labelFor(state, "purpose", "deleted-id")).toBe("deleted-id");
  });

  it("uses stored names and custom kinds in exports and the report", () => {
    expect(tripsCsv(state, 2026)).toContain("Elternteil X");
    const csv = entriesCsv(state, 2026);
    expect(csv).toContain("Elterngespräch;Videotelefonat");
    const contacts = generateReport(state, 2026).sections.find((s) => s.key === "contacts")!.text;
    expect(contacts).toContain("Insgesamt 2 Kontakte: Videotelefonat: 1, 1 Besuch.");
  });

  it("knows the behaviour of custom entry types", () => {
    expect(entryKind(state, "x2")).toBe("contact");
    expect(entryKind(state, "matter")).toBe("matter");
  });

  it("carries a rename into existing entries", () => {
    const changes = renameInEntries(state, "purpose", "x1", "Zahnärztin");
    expect(changes.map(([, v]) => v.id).sort()).toEqual(["t1", "t2"]);
    expect(changes.every(([, v]) => (v as { purposeLabel?: string }).purposeLabel === "Zahnärztin")).toBe(true);
  });

  it("suggests previous values, most used first", () => {
    expect(previousValues(["Apotheke Nord", " ", "Ordination", "Apotheke Nord", undefined])).toEqual(["Apotheke Nord", "Ordination"]);
  });
});

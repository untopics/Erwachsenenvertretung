import { describe, expect, it } from "vitest";
import { ruleValue } from "./rules";
import { buildState } from "./state";
import { taxSheet } from "./taxSheet";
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

const tx = (id: string, p: Record<string, unknown>) =>
  create("transaction", id, { direction: "out", receipts: [], reimbursable: false, ...p });

const state = buildState([
  create("person", "kid", { name: "Tochter T", role: "represented" }),
  create("person", "k", { name: "Elternteil A", role: "representative" }),
  create("person", "f", { name: "Elternteil B", role: "representative" }),
  create("account", "ak", { label: "Giro A", owners: ["k"], kind: "bank" }),
  create("account", "aj", { label: "Gemeinsam", owners: ["k", "f"], kind: "bank" }),
  create("account", "ad", { label: "Konto Tochter", owners: ["kid"], kind: "bank" }),
  create("account", "af", { label: "Giro B", owners: ["f"], kind: "bank" }),
  tx("t1", { date: "2026-03-01", amount: 100, account: "ak", category: "medication", receipts: ["x"] }),
  tx("t2", { date: "2026-03-02", amount: 50, account: "ak", category: "aids", reimbursable: true }),
  tx("t3", { date: "2026-03-03", amount: 30, account: "ak", category: "reimbursement", direction: "in" }),
  tx("t4", { date: "2026-03-04", amount: 999, account: "ad", category: "medication" }),
  tx("t5", { date: "2026-03-05", amount: 40, account: "aj", category: "therapy" }),
  tx("t6", { date: "2025-12-31", amount: 77, account: "ak", category: "medication" }),
  tx("t7", { date: "2026-04-01", amount: 20, account: "af", category: "fees" }),
  tx("t8", { date: "2026-01-15", amount: 1206.9, account: "ad", category: "care_allowance", direction: "in" }),
  tx("t9", { date: "2026-02-15", amount: 1206.9, account: "ad", category: "care_allowance", direction: "in" }),
  tx("t10", { date: "2026-01-20", amount: 400, account: "ad", category: "family_allowance", direction: "in" }),
  create("trip", "tr1", { date: "2026-05-01", driver: "k", from: "A", to: "B", km: 84, purpose: "doctor" }),
  create("trip", "tr2", { date: "2026-05-02", driver: "f", from: "A", to: "B", km: 10, purpose: "doctor" }),
]);

describe("taxSheet", () => {
  const sheet = taxSheet(state, 2026, "k");

  it("counts only the parent's own money of that year, minus reimbursements", () => {
    expect(sheet.sole).toMatchObject({ gross: 150, reimbursed: 30, net: 120 });
    expect(sheet.sole.byCategory).toEqual({ "Medikamente / Rezeptgebühr": 100, Hilfsmittel: 50 });
    expect(sheet.sole.costs.map((c) => c.id)).toEqual(["t1", "t2"]);
  });

  it("never includes the represented person's account", () => {
    const all = [...sheet.sole.costs, ...sheet.joint.costs].map((c) => c.id);
    expect(all).not.toContain("t4");
  });

  it("lists joint accounts apart", () => {
    expect(sheet.joint).toMatchObject({ gross: 40, net: 40 });
    expect(taxSheet(state, 2026, "f").joint.gross).toBe(40);
    expect(taxSheet(state, 2026, "f").sole.gross).toBe(20);
  });

  it("flags reimbursable costs not yet covered", () => {
    expect(sheet.sole.openClaims.map((c) => c.id)).toEqual(["t2"]);
  });

  it("values the parent's trips and reads the represented person's income months", () => {
    expect(sheet.trips).toEqual({ count: 1, km: 84, kmRate: 0.5, valueAtKmRate: 42 });
    expect(sheet.representedIncome).toEqual({
      familyAllowanceMonths: [1],
      careAllowanceMonths: [1, 2],
      careAllowanceTotal: 2413.8,
    });
  });

  it("refuses a sheet for the represented person", () => {
    expect(() => taxSheet(state, 2026, "kid")).toThrow();
  });
});

describe("ruleValue", () => {
  it("uses the row in force and carries it forward", () => {
    expect(ruleValue("km_rate_car", "2026-06-01")).toBe(0.5);
    expect(ruleValue("km_rate_car", "2027-06-01")).toBe(0.5);
    expect(ruleValue("km_rate_car", "2025-06-01")).toBeNull();
    const rules = [
      { key: "x", label: "", value: 1, unit: "", validFrom: "2026-01-01" },
      { key: "x", label: "", value: 2, unit: "", validFrom: "2027-01-01" },
    ];
    expect(ruleValue("x", "2026-12-31", rules)).toBe(1);
    expect(ruleValue("x", "2027-01-01", rules)).toBe(2);
  });
});

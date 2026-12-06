// Tax sheet per parent for the Arbeitnehmerveranlagung (working paper,
// not tax advice).
//
// Rule from the plan: only costs a parent bore count. A transaction from
// an account of the represented person never appears here. Accounts owned
// by both parents are listed apart, because how they split them is open.
// Reimbursements received on the same accounts are subtracted.

import { categoryText } from "./options";
import { ruleValue } from "./rules";
import { live, type State } from "./state";
import type { Account, Transaction } from "./types";

const NOT_COSTS = new Set(["income", "transfer", "reimbursement", "family_allowance", "care_allowance", "other_income"]);

export interface TaxItem {
  id: string;
  date: string;
  amount: number;
  category: string;
  /** The category text as entered. */
  categoryLabel: string;
  payee: string;
  account: string;
  receipts: number;
  reimbursable: boolean;
}

export interface TaxPart {
  gross: number;
  reimbursed: number;
  net: number;
  byCategory: Record<string, number>;
  costs: TaxItem[];
  reimbursements: TaxItem[];
  /** Costs marked reimbursable that have no reimbursement yet (by sum). */
  openClaims: TaxItem[];
}

export interface TaxSheet {
  year: number;
  person: { id: string; name: string };
  sole: TaxPart;
  joint: TaxPart;
  trips: { count: number; km: number; kmRate: number | null; valueAtKmRate: number | null };
  representedIncome: {
    familyAllowanceMonths: number[];
    careAllowanceMonths: number[];
    careAllowanceTotal: number;
  };
  rules: { flatRateIncreasedFb: number | null; kfzAllowance: number | null };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function emptyPart(): TaxPart {
  return { gross: 0, reimbursed: 0, net: 0, byCategory: {}, costs: [], reimbursements: [], openClaims: [] };
}

function item(state: State, t: Transaction, a: Account): TaxItem {
  return {
    categoryLabel: categoryText(state, t),
    id: t.id,
    date: t.date,
    amount: t.amount,
    category: t.category,
    payee: t.payee ?? "",
    account: a.label,
    receipts: t.receipts?.length ?? 0,
    reimbursable: t.reimbursable,
  };
}

export function taxSheet(state: State, year: number, personId: string): TaxSheet {
  const persons = live(state, "person");
  const person = persons.find((p) => p.id === personId);
  if (!person || person.role !== "representative") {
    throw new Error("Ein Steuerblatt gibt es nur für Erwachsenenvertreter (Eltern).");
  }
  const represented = new Set(persons.filter((p) => p.role === "represented").map((p) => p.id));
  const accounts = live(state, "account");
  const isRepresentedAccount = (a: Account) => a.owners.some((o) => represented.has(o));
  const mine = new Map(
    accounts.filter((a) => a.owners.includes(personId) && !isRepresentedAccount(a)).map((a) => [a.id, a]),
  );

  const parts = { sole: emptyPart(), joint: emptyPart() };
  const prefix = `${year}-`;
  const txs = live(state, "transaction")
    .filter((t) => t.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const t of txs) {
    const a = mine.get(t.account);
    if (!a) continue;
    const part = a.owners.length > 1 ? parts.joint : parts.sole;
    if (t.direction === "in" && t.category === "reimbursement") {
      part.reimbursed += t.amount;
      part.reimbursements.push(item(state, t, a));
    } else if (t.direction === "out" && !NOT_COSTS.has(t.category)) {
      part.gross += t.amount;
      // Keyed by the text as entered, so renamed or custom categories show as such.
      const cat = categoryText(state, t);
      part.byCategory[cat] = (part.byCategory[cat] ?? 0) + t.amount;
      part.costs.push(item(state, t, a));
    }
  }

  for (const part of Object.values(parts)) {
    part.gross = round2(part.gross);
    part.reimbursed = round2(part.reimbursed);
    part.net = round2(part.gross - part.reimbursed);
    for (const k of Object.keys(part.byCategory)) part.byCategory[k] = round2(part.byCategory[k]);
    const claimed = part.costs.filter((c) => c.reimbursable).reduce((n, c) => n + c.amount, 0);
    if (claimed > part.reimbursed + 0.005) part.openClaims = part.costs.filter((c) => c.reimbursable);
  }

  const trips = live(state, "trip").filter((t) => t.driver === personId && t.date.startsWith(prefix));
  const km = round2(trips.reduce((n, t) => n + t.km, 0));
  const kmRate = ruleValue("km_rate_car", `${year}-12-31`);

  // Income of the represented person: which months had Familienbeihilfe and Pflegegeld.
  const familyMonths = new Set<number>();
  const careMonths = new Set<number>();
  let careTotal = 0;
  const accById = new Map(accounts.map((a) => [a.id, a]));
  for (const t of txs) {
    const a = accById.get(t.account);
    if (!a || !isRepresentedAccount(a) || t.direction !== "in") continue;
    const month = Number(t.date.slice(5, 7));
    if (t.category === "family_allowance") familyMonths.add(month);
    if (t.category === "care_allowance") {
      careMonths.add(month);
      careTotal += t.amount;
    }
  }

  return {
    year,
    person: { id: person.id, name: person.name },
    sole: parts.sole,
    joint: parts.joint,
    trips: { count: trips.length, km, kmRate, valueAtKmRate: kmRate === null ? null : round2(km * kmRate) },
    representedIncome: {
      familyAllowanceMonths: [...familyMonths].sort((a, b) => a - b),
      careAllowanceMonths: [...careMonths].sort((a, b) => a - b),
      careAllowanceTotal: round2(careTotal),
    },
    rules: {
      flatRateIncreasedFb: ruleValue("tax_flat_rate_increased_fb", `${year}-12-31`),
      kfzAllowance: ruleValue("kfz_allowance", `${year}-12-31`),
    },
  };
}

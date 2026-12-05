// Shared business rules for the hooks. Hook handlers run in isolated
// contexts, so they load this module with require() inside the handler.

const NON_EXPENSE_CATEGORIES = ["income", "reimbursement", "transfer"];

function yearRange(year) {
  const y = parseInt(year, 10);
  if (!(y >= 2000 && y <= 2100)) {
    throw new BadRequestError("Ungültiges Jahr.");
  }
  return {
    year: y,
    from: `${y}-01-01 00:00:00.000Z`,
    to: `${y + 1}-01-01 00:00:00.000Z`,
  };
}

function representedPersonIds(app) {
  return app
    .findRecordsByFilter("persons", "role = 'represented'", "", 0, 0)
    .map((p) => p.id);
}

// An account belongs either to the represented person alone, or to one or
// both parents. Mixing the two would blur the court and tax ledgers.
function validateAccountOwners(app, record) {
  const owners = record.getStringSlice("owner");
  const represented = representedPersonIds(app);
  const hasRepresented = owners.some((id) => represented.includes(id));
  if (hasRepresented && owners.length > 1) {
    throw new BadRequestError(
      "Ein Konto der vertretenen Person darf keinen weiteren Besitzer haben.",
    );
  }
}

// Latest rule row in force on the given date ("YYYY-MM-DD ..."), or null.
function ruleValue(app, key, date) {
  const rows = app.findRecordsByFilter(
    "rules",
    "key = {:key} && valid_from <= {:date} && (valid_to = '' || valid_to >= {:date})",
    "-valid_from",
    1,
    0,
    { key, date },
  );
  return rows.length ? rows[0].getFloat("value") : null;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// Costs one parent bore in a year, for the Arbeitnehmerveranlagung.
// Only accounts owned by that parent count; an account of the represented
// person can never appear here (enforced by validateAccountOwners plus the
// explicit check below).
function taxSheet(app, year, personId) {
  const range = yearRange(year);
  const person = app.findRecordById("persons", personId);
  if (person.getString("role") !== "representative") {
    throw new BadRequestError("Ein Steuerblatt gibt es nur für Elternteile.");
  }
  const represented = representedPersonIds(app);

  const accounts = app
    .findRecordsByFilter("accounts", "owner ~ {:p}", "label", 0, 0, {
      p: personId,
    })
    .filter((a) => {
      const owners = a.getStringSlice("owner");
      return (
        owners.includes(personId) &&
        !owners.some((id) => represented.includes(id))
      );
    });

  const sections = { sole: newSection(), joint: newSection() };

  for (const account of accounts) {
    const kind = account.getStringSlice("owner").length > 1 ? "joint" : "sole";
    const section = sections[kind];
    const txs = app.findRecordsByFilter(
      "transactions",
      "account = {:a} && date >= {:from} && date < {:to}",
      "date",
      0,
      0,
      { a: account.id, from: range.from, to: range.to },
    );
    for (const tx of txs) {
      const amount = tx.getFloat("amount");
      const category = tx.getString("category");
      const direction = tx.getString("direction");
      if (direction === "in" && category === "reimbursement") {
        section.reimbursed += amount;
        section.items.push(item(tx, account));
        continue;
      }
      if (direction !== "out" || NON_EXPENSE_CATEGORIES.includes(category)) {
        continue;
      }
      section.gross += amount;
      section.byCategory[category] = (section.byCategory[category] || 0) + amount;
      section.items.push(item(tx, account));
    }
  }

  for (const key of Object.keys(sections)) {
    const s = sections[key];
    s.gross = round2(s.gross);
    s.reimbursed = round2(s.reimbursed);
    s.net = round2(s.gross - s.reimbursed);
    for (const c of Object.keys(s.byCategory)) {
      s.byCategory[c] = round2(s.byCategory[c]);
    }
  }

  const trips = app.findRecordsByFilter(
    "trips",
    "driver = {:p} && date >= {:from} && date < {:to}",
    "date",
    0,
    0,
    { p: personId, from: range.from, to: range.to },
  );
  let km = 0;
  for (const t of trips) km += t.getFloat("km");
  const kmRate = ruleValue(app, "km_rate_car", `${range.year}-12-31 00:00:00.000Z`);

  return {
    year: range.year,
    person: { id: person.id, name: person.getString("name") },
    period: { from: range.from, to: range.to },
    sole: sections.sole,
    // Joint accounts are listed apart: how the parents split them is an
    // open question in the plan.
    joint: sections.joint,
    trips: {
      count: trips.length,
      km: round2(km),
      kmRate,
      // Informational only; whether and how trips count is for the tax adviser.
      valueAtKmRate: kmRate === null ? null : round2(km * kmRate),
      ids: trips.map((t) => t.id),
    },
    disclaimer:
      "Arbeitsunterlage, keine Steuerberatung. Beträge vor Einreichung prüfen.",
  };
}

function newSection() {
  return { gross: 0, reimbursed: 0, net: 0, byCategory: {}, items: [] };
}

function item(tx, account) {
  return {
    id: tx.id,
    date: tx.getString("date"),
    direction: tx.getString("direction"),
    amount: tx.getFloat("amount"),
    category: tx.getString("category"),
    payee: tx.getString("payee"),
    account: account.getString("label"),
    receipts: tx.getStringSlice("receipt").length,
  };
}

module.exports = {
  validateAccountOwners,
  ruleValue,
  taxSheet,
  yearRange,
};

/// <reference path="../pb_data/types.d.ts" />

// Record who entered each entry.
onRecordCreateRequest(
  (e) => {
    if (e.auth) {
      e.record.set("created_by", e.auth.id);
    }
    e.next();
  },
  "trips",
  "transactions",
  "events",
  "documents",
);

// Keep the represented person's money apart from the parents' money.
onRecordValidate((e) => {
  const ledger = require(`${__hooks}/lib/ledger.js`);
  ledger.validateAccountOwners(e.app, e.record);
  e.next();
}, "accounts");

// GET /api/ev/tax-sheet/{year}/{person}
// Costs a parent bore in a year, for the Arbeitnehmerveranlagung.
routerAdd(
  "GET",
  "/api/ev/tax-sheet/{year}/{person}",
  (e) => {
    const ledger = require(`${__hooks}/lib/ledger.js`);
    const sheet = ledger.taxSheet(
      e.app,
      e.request.pathValue("year"),
      e.request.pathValue("person"),
    );
    return e.json(200, sheet);
  },
  $apis.requireAuth(),
);

/// <reference path="../pb_data/types.d.ts" />

// Initial schema for the MVP: people, accounts, trips, transactions,
// events (appointments, contacts, matters), documents and the rules table.
//
// Design rule from the plan: every euro carries whose money it was.
// A transaction always points to an account, and the account's owner
// decides whether it belongs to the court ledger (represented person's
// money) or to a parent's tax sheet.

const AUTH = '@request.auth.id != ""';

const PURPOSES = [
  "doctor",
  "therapy",
  "hospital",
  "pharmacy",
  "authority",
  "day_structure",
  "leisure",
  "shopping",
  "housing",
  "other",
];

const EXPENSE_CATEGORIES = [
  "medical_treatment",
  "medication",
  "aids",
  "therapy",
  "care_facility",
  "daily_needs",
  "housing",
  "insurance",
  "fees",
  "leisure",
  "travel",
  "income",
  "reimbursement",
  "transfer",
  "other",
];

function timestamps() {
  return [
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ];
}

function sharedRules() {
  return {
    listRule: AUTH,
    viewRule: AUTH,
    createRule: AUTH,
    updateRule: AUTH,
    deleteRule: AUTH,
  };
}

migrate(
  (app) => {
    // Only the two parents get accounts; nobody can sign up on their own.
    const users = app.findCollectionByNameOrId("users");
    users.createRule = null;
    app.save(users);

    const usersId = users.id;

    const persons = new Collection({
      type: "base",
      name: "persons",
      ...sharedRules(),
      fields: [
        { name: "name", type: "text", required: true, max: 200 },
        {
          name: "role",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["represented", "representative"],
        },
        { name: "insurance_number", type: "text", max: 20 },
        {
          name: "user",
          type: "relation",
          collectionId: usersId,
          maxSelect: 1,
          cascadeDelete: false,
        },
        ...timestamps(),
      ],
    });
    app.save(persons);

    const accounts = new Collection({
      type: "base",
      name: "accounts",
      ...sharedRules(),
      fields: [
        { name: "label", type: "text", required: true, max: 200 },
        {
          name: "owner",
          type: "relation",
          required: true,
          collectionId: persons.id,
          maxSelect: 2,
          cascadeDelete: false,
        },
        {
          name: "kind",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["bank", "cash", "card", "other"],
        },
        { name: "iban_label", type: "text", max: 50 },
        { name: "archived", type: "bool" },
        ...timestamps(),
      ],
    });
    app.save(accounts);

    const events = new Collection({
      type: "base",
      name: "events",
      ...sharedRules(),
      fields: [
        {
          name: "type",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["appointment", "inpatient_stay", "contact", "matter"],
        },
        { name: "date_start", type: "date", required: true },
        { name: "date_end", type: "date" },
        { name: "title", type: "text", max: 300 },
        { name: "notes", type: "text", max: 5000 },
        {
          name: "person",
          type: "relation",
          collectionId: persons.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: "contact_kind",
          type: "select",
          maxSelect: 1,
          values: ["visit", "call", "outing", "living_together"],
        },
        {
          name: "topic",
          type: "select",
          maxSelect: 1,
          values: ["housing", "health", "money", "authorities", "other"],
        },
        { name: "provider", type: "text", max: 200 },
        { name: "follow_up", type: "text", max: 2000 },
        { name: "court_approval_needed", type: "bool" },
        {
          name: "created_by",
          type: "relation",
          collectionId: usersId,
          maxSelect: 1,
        },
        ...timestamps(),
      ],
      indexes: ["CREATE INDEX idx_events_date ON events (date_start)"],
    });
    app.save(events);

    const trips = new Collection({
      type: "base",
      name: "trips",
      ...sharedRules(),
      fields: [
        { name: "date", type: "date", required: true },
        {
          name: "driver",
          type: "relation",
          required: true,
          collectionId: persons.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: "from", type: "text", required: true, max: 200 },
        { name: "to", type: "text", required: true, max: 200 },
        // Kilometres for the whole trip (there and back).
        { name: "km", type: "number", required: true, min: 0, max: 5000 },
        {
          name: "purpose",
          type: "select",
          required: true,
          maxSelect: 1,
          values: PURPOSES,
        },
        { name: "vehicle", type: "text", max: 100 },
        { name: "represented_on_board", type: "bool" },
        { name: "escort_needed", type: "bool" },
        { name: "confirmation_collected", type: "bool" },
        {
          name: "event",
          type: "relation",
          collectionId: events.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: "notes", type: "text", max: 2000 },
        {
          name: "created_by",
          type: "relation",
          collectionId: usersId,
          maxSelect: 1,
        },
        ...timestamps(),
      ],
      indexes: ["CREATE INDEX idx_trips_date ON trips (date)"],
    });
    app.save(trips);

    const transactions = new Collection({
      type: "base",
      name: "transactions",
      ...sharedRules(),
      fields: [
        { name: "date", type: "date", required: true },
        // Always positive; direction says whether money went out or came in.
        { name: "amount", type: "number", required: true, min: 0.01 },
        {
          name: "direction",
          type: "select",
          required: true,
          maxSelect: 1,
          values: ["out", "in"],
        },
        {
          name: "account",
          type: "relation",
          required: true,
          collectionId: accounts.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: "category",
          type: "select",
          required: true,
          maxSelect: 1,
          values: EXPENSE_CATEGORIES,
        },
        { name: "payee", type: "text", max: 200 },
        {
          name: "receipt",
          type: "file",
          maxSelect: 5,
          maxSize: 5 * 1024 * 1024,
          mimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
          protected: true,
        },
        { name: "reimbursable", type: "bool" },
        {
          name: "trip",
          type: "relation",
          collectionId: trips.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        {
          name: "event",
          type: "relation",
          collectionId: events.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: "notes", type: "text", max: 2000 },
        {
          name: "created_by",
          type: "relation",
          collectionId: usersId,
          maxSelect: 1,
        },
        ...timestamps(),
      ],
      indexes: ["CREATE INDEX idx_transactions_date ON transactions (date)"],
    });
    app.save(transactions);

    const documents = new Collection({
      type: "base",
      name: "documents",
      ...sharedRules(),
      fields: [
        {
          name: "type",
          type: "select",
          required: true,
          maxSelect: 1,
          values: [
            "court_decision",
            "ozvv_entry",
            "disability_pass",
            "assessment",
            "care_allowance",
            "family_allowance",
            "insurance",
            "notice",
            "letter",
            "receipt",
            "other",
          ],
        },
        { name: "title", type: "text", required: true, max: 300 },
        { name: "issuer", type: "text", max: 200 },
        { name: "date", type: "date" },
        { name: "valid_until", type: "date" },
        { name: "deadline", type: "date" },
        {
          name: "file",
          type: "file",
          maxSelect: 10,
          maxSize: 10 * 1024 * 1024,
          mimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
          protected: true,
        },
        { name: "response_sent", type: "bool" },
        { name: "notes", type: "text", max: 5000 },
        {
          name: "created_by",
          type: "relation",
          collectionId: usersId,
          maxSelect: 1,
        },
        ...timestamps(),
      ],
    });
    app.save(documents);

    // Amounts and thresholds, versioned by validity period. Readable by
    // both parents; edited by the superuser (or a later admin screen).
    const rules = new Collection({
      type: "base",
      name: "rules",
      listRule: AUTH,
      viewRule: AUTH,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "key", type: "text", required: true, max: 100 },
        { name: "label", type: "text", required: true, max: 300 },
        { name: "value", type: "number", required: true },
        { name: "unit", type: "text", max: 50 },
        { name: "valid_from", type: "date", required: true },
        { name: "valid_to", type: "date" },
        { name: "source", type: "url" },
        { name: "notes", type: "text", max: 2000 },
        ...timestamps(),
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_rules_key_from ON rules (key, valid_from)",
      ],
    });
    app.save(rules);
  },
  (app) => {
    for (const name of [
      "rules",
      "documents",
      "transactions",
      "trips",
      "events",
      "accounts",
      "persons",
    ]) {
      app.delete(app.findCollectionByNameOrId(name));
    }
    const users = app.findCollectionByNameOrId("users");
    users.createRule = "";
    app.save(users);
  },
);

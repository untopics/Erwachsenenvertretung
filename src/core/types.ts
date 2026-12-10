// Shared types for the event log and the state rebuilt from it.

export const SCHEMA_VERSION = 1;

export type RecordType =
  | "person"
  | "account"
  | "trip"
  | "transaction"
  | "entry"
  | "document"
  | "template"
  | "report"
  | "claim"
  | "option"
  | "preset";

export const RECORD_TYPES: RecordType[] = [
  "person",
  "account",
  "trip",
  "transaction",
  "entry",
  "document",
  "template",
  "report",
  "claim",
  "option",
  "preset",
];

export type Operation = "create" | "update" | "delete";

/**
 * One change. Events are never edited or removed; the current state is
 * rebuilt from them. create/update carry the full record, delete none.
 */
export interface LogEvent {
  id: string;
  device: string;
  /** Hybrid logical clock timestamp, see hlc.ts. Sorts as a string. */
  ts: string;
  type: RecordType;
  recordId: string;
  op: Operation;
  payload: Record<string, unknown> | null;
  /** Event id of the version this change was made on, if any. */
  prev: string | null;
  schema: number;
}

/** Local copy of an event plus where it is stored in S3 ("" = not yet uploaded). */
export interface StoredEvent extends LogEvent {
  batch: string;
}

export type PersonRole = "represented" | "representative" | "family";

export interface Person {
  id: string;
  name: string;
  role: PersonRole;
}

export interface Account {
  id: string;
  label: string;
  /** Person ids. The represented person never shares an account. */
  owners: string[];
  kind: "bank" | "cash" | "card" | "other";
  archived?: boolean;
}

export interface Trip {
  id: string;
  date: string; // YYYY-MM-DD
  driver: string; // person id
  from: string;
  to: string;
  /** Kilometres actually driven: there and back, or one way if oneWay. */
  km: number;
  /** Driven one way only. Missing on older trips, which were all round trips. */
  oneWay?: boolean;
  purpose: string;
  purposeLabel?: string;
  driverName?: string;
  fromPlace?: string;
  toPlace?: string;
  representedOnBoard: boolean;
  escortNeeded: boolean;
  confirmationCollected: boolean;
  notes?: string;
}

export interface Transaction {
  id: string;
  date: string;
  amount: number; // always positive
  direction: "out" | "in";
  account: string; // account id: decides whose money it was
  accountLabel?: string;
  category: string;
  categoryLabel?: string;
  payee?: string;
  receipts: string[]; // file ids (keyed hashes)
  reimbursable: boolean;
  trip?: string;
  notes?: string;
}

export type EntryType = "contact" | "matter" | "appointment" | "inpatient_stay" | "residence";

/** Contacts, handled matters, appointments: feed the Lebenssituationsbericht. */
export interface Entry {
  id: string;
  /** Built-in behaviour; drives the report sections. */
  type: EntryType;
  /** The chosen Art option (may be a custom one) and its text at the time. */
  art?: string;
  artLabel?: string;
  personName?: string;
  contactKindLabel?: string;
  topicLabel?: string;
  date: string;
  dateEnd?: string;
  person?: string;
  contactKind?: string;
  topic?: string;
  title?: string;
  notes?: string;
  followUp?: string;
  courtApprovalNeeded?: boolean;
}

export interface RecordMap {
  person: Person;
  account: Account;
  trip: Trip;
  transaction: Transaction;
  entry: Entry;
  document: DocumentRecord;
  template: ReportTemplate;
  report: ReportDraft;
  claim: Claim;
  option: import("./options").OptionRecord;
  preset: Preset;
}

/** A saved template that prefills a form (Fahrt, Geld, Kontakt). */
export interface Preset {
  id: string;
  form: "trip" | "money" | "entry";
  name: string;
  values: Record<string, unknown>;
}

/** Bescheide, letters, status papers. Deadline and validity drive reminders. */
export interface DocumentRecord {
  id: string;
  type: string;
  typeLabel?: string;
  title: string;
  issuer?: string;
  date?: string;
  validUntil?: string;
  deadline?: string;
  done?: boolean;
  files: string[];
  notes?: string;
}

export type ClaimStatus = "draft" | "submitted" | "paid" | "rejected";

/** A reimbursement claim, e.g. to ÖGK, with the trips and bills it covers. */
export interface Claim {
  id: string;
  office: string;
  title: string;
  status: ClaimStatus;
  submitted?: string;
  trips: string[];
  transactions: string[];
  amountPaid?: number;
  paidDate?: string;
  /** The reimbursement transaction created when the claim was paid. */
  paymentTransaction?: string;
  notes?: string;
}

export type SectionSource = "contacts" | "residence" | "health" | "matters_done" | "matters_planned" | "text";

export interface TemplateSection {
  key: string;
  title: string;
  source: SectionSource;
  /** Text before the generated part; may use {jahr}, {name}, {vertreter}. */
  intro: string;
}

export interface ReportTemplate {
  id: string;
  title: string;
  sections: TemplateSection[];
}

/** A saved, edited report for one year. */
export interface ReportDraft {
  id: string;
  year: number;
  title: string;
  sections: { key: string; title: string; text: string }[];
}

// Shared types for the event log and the state rebuilt from it.

export const SCHEMA_VERSION = 1;

export type RecordType =
  | "person"
  | "account"
  | "trip"
  | "transaction"
  | "entry"
  | "document"
  | "template";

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
  km: number; // round trip
  purpose: string;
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
  category: string;
  payee?: string;
  receipts: string[]; // file ids (keyed hashes)
  reimbursable: boolean;
  trip?: string;
  notes?: string;
}

export type EntryType = "contact" | "matter" | "appointment" | "inpatient_stay";

/** Contacts, handled matters, appointments: feed the Lebenssituationsbericht. */
export interface Entry {
  id: string;
  type: EntryType;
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
  document: { id: string } & Record<string, unknown>;
  template: { id: string } & Record<string, unknown>;
}

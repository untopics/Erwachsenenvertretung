// Rebuilds the current state from the event log.
//
// Per record the event with the highest timestamp wins (the device id in
// the timestamp breaks ties), so every device ends with the same result.
// No event is ever dropped: if two devices changed the same version of a
// record, the record is flagged and the other version can be restored.

import type { LogEvent, RecordMap, RecordType } from "./types";

export interface RecordState<T> {
  id: string;
  type: RecordType;
  /** Current value; null once deleted. */
  value: T | null;
  /** The winning event. */
  head: LogEvent;
  /** All events of this record, oldest first. */
  history: LogEvent[];
  /** Other versions made on the same base as the head, if any. */
  conflicts: LogEvent[];
}

export type State = {
  [K in RecordType]: Map<string, RecordState<RecordMap[K]>>;
};

export function emptyState(): State {
  return {
    person: new Map(),
    account: new Map(),
    trip: new Map(),
    transaction: new Map(),
    entry: new Map(),
    document: new Map(),
    template: new Map(),
    report: new Map(),
    claim: new Map(),
    option: new Map(),
    preset: new Map(),
  };
}

export function compareEvents(a: LogEvent, b: LogEvent): number {
  if (a.ts < b.ts) return -1;
  if (a.ts > b.ts) return 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function buildState(events: Iterable<LogEvent>): State {
  const byRecord = new Map<string, LogEvent[]>();
  for (const e of events) {
    const key = `${e.type}:${e.recordId}`;
    const list = byRecord.get(key);
    if (list) list.push(e);
    else byRecord.set(key, [e]);
  }

  const state = emptyState();
  for (const list of byRecord.values()) {
    list.sort(compareEvents);
    const head = list[list.length - 1];
    // Record types from a newer app version are kept in the log but not shown.
    if (!(head.type in state)) continue;
    const conflicts = list.filter(
      (e) => e !== head && e.device !== head.device && e.prev === head.prev && e.op !== "delete",
    );
    const value = head.op === "delete" ? null : { ...(head.payload ?? {}), id: head.recordId };
    (state[head.type] as Map<string, RecordState<unknown>>).set(head.recordId, {
      id: head.recordId,
      type: head.type,
      value,
      head,
      history: list,
      conflicts,
    });
  }
  return state;
}

/** Current, not deleted values of one type. */
export function live<K extends RecordType>(state: State, type: K): RecordMap[K][] {
  const out: RecordMap[K][] = [];
  for (const r of state[type].values()) {
    if (r.value) out.push(r.value as RecordMap[K]);
  }
  return out;
}

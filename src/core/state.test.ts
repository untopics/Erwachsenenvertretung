import { describe, expect, it } from "vitest";
import { buildState, live } from "./state";
import type { LogEvent } from "./types";

function ev(p: Partial<LogEvent> & Pick<LogEvent, "id" | "ts">): LogEvent {
  return {
    device: "d1",
    type: "trip",
    recordId: "t1",
    op: "update",
    payload: { km: 1 },
    prev: null,
    schema: 1,
    ...p,
  };
}

describe("buildState", () => {
  it("lets the newest event win regardless of arrival order", () => {
    const events = [
      ev({ id: "b", ts: "0000000002000-000000-d1", payload: { km: 2 }, prev: "a" }),
      ev({ id: "a", ts: "0000000001000-000000-d1", op: "create" }),
    ];
    const s = buildState(events);
    expect(s.trip.get("t1")?.value).toEqual({ km: 2, id: "t1" });
    expect(s.trip.get("t1")?.history.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("is the same on every device and flags concurrent edits", () => {
    const create = ev({ id: "a", ts: "0000000001000-000000-d1", op: "create" });
    const fromD1 = ev({ id: "b", ts: "0000000002000-000000-d1", payload: { km: 10 }, prev: "a" });
    const fromD2 = ev({ id: "c", device: "d2", ts: "0000000002000-000000-d2", payload: { km: 20 }, prev: "a" });
    const s1 = buildState([create, fromD1, fromD2]);
    const s2 = buildState([fromD2, create, fromD1]);
    expect(s1.trip.get("t1")?.value).toEqual({ km: 20, id: "t1" });
    expect(s2.trip.get("t1")?.value).toEqual(s1.trip.get("t1")?.value);
    expect(s1.trip.get("t1")?.conflicts.map((e) => e.id)).toEqual(["b"]);
  });

  it("clears the flag once someone edits the winning version", () => {
    const create = ev({ id: "a", ts: "0000000001000-000000-d1", op: "create" });
    const fromD1 = ev({ id: "b", ts: "0000000002000-000000-d1", payload: { km: 10 }, prev: "a" });
    const fromD2 = ev({ id: "c", device: "d2", ts: "0000000002000-000000-d2", payload: { km: 20 }, prev: "a" });
    const restore = ev({ id: "d", ts: "0000000003000-000000-d1", payload: { km: 10 }, prev: "c" });
    const s = buildState([create, fromD1, fromD2, restore]);
    expect(s.trip.get("t1")?.value).toEqual({ km: 10, id: "t1" });
    expect(s.trip.get("t1")?.conflicts).toEqual([]);
  });

  it("keeps deleted records in the history but not in live()", () => {
    const s = buildState([
      ev({ id: "a", ts: "0000000001000-000000-d1", op: "create" }),
      ev({ id: "b", ts: "0000000002000-000000-d1", op: "delete", payload: null, prev: "a" }),
    ]);
    expect(s.trip.get("t1")?.value).toBeNull();
    expect(s.trip.get("t1")?.history).toHaveLength(2);
    expect(live(s, "trip")).toEqual([]);
  });
});

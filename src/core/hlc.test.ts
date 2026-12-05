import { describe, expect, it } from "vitest";
import { parseTs, receive, tick } from "./hlc";

describe("hybrid logical clock", () => {
  it("follows wall time and counts within the same millisecond", () => {
    let s = { wall: 0, counter: 0 };
    const a = tick(s, 1000, "devA");
    s = a.state;
    const b = tick(s, 1000, "devA");
    const c = tick(b.state, 999, "devA"); // clock went backwards
    expect(a.ts < b.ts && b.ts < c.ts).toBe(true);
    expect(parseTs(c.ts)).toEqual({ wall: 1000, counter: 2, device: "devA" });
  });

  it("moves past a remote timestamp from a device with a fast clock", () => {
    const remote = tick({ wall: 0, counter: 0 }, 5000, "devB").ts;
    const s = receive({ wall: 1000, counter: 3 }, remote, 1200);
    const next = tick(s, 1300, "devA");
    expect(next.ts > remote).toBe(true);
  });

  it("breaks ties by device id", () => {
    const a = tick({ wall: 0, counter: 0 }, 1000, "aaa").ts;
    const b = tick({ wall: 0, counter: 0 }, 1000, "bbb").ts;
    expect(a < b).toBe(true);
  });
});

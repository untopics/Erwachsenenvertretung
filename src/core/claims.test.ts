import { describe, expect, it } from "vitest";
import { checkTrip, oegkCandidates } from "./claims";
import { reminders } from "./reminders";
import { buildState } from "./state";
import type { DocumentRecord, LogEvent, RecordType, Trip } from "./types";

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

const trip = (p: Partial<Trip>): Trip => ({
  id: "t",
  date: "2026-03-01",
  driver: "k",
  from: "A",
  to: "B",
  km: 60,
  purpose: "doctor",
  representedOnBoard: true,
  escortNeeded: false,
  confirmationCollected: true,
  ...p,
});

const exemption: DocumentRecord = {
  id: "x",
  type: "prescription_fee_exemption",
  title: "Befreiung",
  date: "2026-01-01",
  validUntil: "2026-12-31",
  files: [],
};

describe("checkTrip", () => {
  it("accepts a 30 km trip with exemption and confirmation at the flat rate", () => {
    expect(checkTrip(trip({}), [exemption])).toMatchObject({ eligible: true, oneWayKm: 30, estimate: 7.2 });
    expect(checkTrip(trip({ escortNeeded: true }), [exemption]).estimate).toBe(10.8);
  });

  it("counts the whole distance of a one-way trip as the single way", () => {
    // 30 km entered as round trip = 15 km one way, not claimable;
    // 30 km entered as one way is.
    expect(checkTrip(trip({ km: 30 }), [exemption]).oneWayKm).toBe(15);
    expect(checkTrip(trip({ km: 30, oneWay: true }), [exemption])).toMatchObject({ eligible: true, oneWayKm: 30, estimate: 7.2 });
    expect(checkTrip(trip({ km: 80, oneWay: true }), [exemption]).estimate).toBe(10.4);
  });

  it("pays per km above 50 km one way", () => {
    expect(checkTrip(trip({ km: 160 }), [exemption]).estimate).toBe(10.4);
  });

  it("names what is missing", () => {
    const c = checkTrip(trip({ km: 30, confirmationCollected: false }), []);
    expect(c.eligible).toBe(false);
    expect(c.missing).toEqual([
      "einfache Strecke nicht über 20 km",
      "keine Rezeptgebührenbefreiung für dieses Datum erfasst",
      "Bestätigung oder Transportschein fehlt",
    ]);
    expect(checkTrip(trip({ date: "2027-02-01" }), [exemption]).eligible).toBe(false);
  });
});

describe("oegkCandidates and reminders", () => {
  const events = [
    create("document", "x", { ...exemption }),
    create("trip", "t1", { ...trip({}), id: undefined }),
    create("trip", "t2", { ...trip({ km: 20 }), id: undefined }),
    create("transaction", "b1", {
      date: "2026-03-01",
      amount: 80,
      direction: "out",
      account: "a",
      category: "medical_treatment",
      reimbursable: true,
      receipts: [],
    }),
    create("transaction", "b2", {
      date: "2026-03-02",
      amount: 5,
      direction: "out",
      account: "a",
      category: "medication",
      reimbursable: true,
      receipts: [],
    }),
    create("document", "d1", { type: "notice", title: "Pflegegeld", deadline: "2026-06-10", files: [] }),
    create("document", "d2", { type: "court_decision", title: "Bestellung", validUntil: "2026-10-01", files: [] }),
  ];

  it("lists long trips and claimable bills, not yet claimed", () => {
    const state = buildState(events);
    const c = oegkCandidates(state, 2026);
    expect(c.trips.map((t) => t.trip.id)).toEqual(["t1"]);
    expect(c.bills.map((b) => b.id)).toEqual(["b1"]);
    const claimed = buildState([
      ...events,
      create("claim", "c1", { office: "ÖGK", title: "März", status: "submitted", trips: ["t1"], transactions: ["b1"] }),
    ]);
    expect(oegkCandidates(claimed, 2026)).toEqual({ trips: [], bills: [] });
  });

  it("reminds of deadlines, the court term and unclaimed costs", () => {
    const r = reminders(buildState(events), "2026-06-01");
    expect(r.map((x) => x.key)).toEqual(["unclaimed", "deadline-d1", "expiry-d2"]);
    expect(r[0].title).toBe("2 erstattbare Ausgaben noch nicht eingereicht");
  });

  it("reminds of the yearly report from mid November until a draft is saved", () => {
    expect(reminders(buildState([]), "2026-11-20").map((x) => x.key)).toEqual(["report-2026"]);
    const saved = buildState([create("report", "lsb-2026", { year: 2026, title: "x", sections: [] })]);
    expect(reminders(saved, "2026-11-20")).toEqual([]);
  });
});

// ÖGK claim packs: which trips and bills can be claimed back.
//
// Travel costs (values from the rules table): only for trips over 20 km
// one way, only while a Rezeptgebühr exemption is on file, and only with a
// confirmation or Transportschein. Amounts are estimates; ÖGK decides.
// Wahlarzt bills: ÖGK refunds 80 % of its contract tariff, which the app
// cannot know, so bills are listed without an estimate.

import { ruleValue } from "./rules";
import { live, type State } from "./state";
import type { Claim, DocumentRecord, Transaction, Trip } from "./types";

export const CLAIMABLE_BILL_CATEGORIES = new Set(["medical_treatment", "therapy", "aids"]);

export interface TripCheck {
  trip: Trip;
  oneWayKm: number;
  eligible: boolean;
  /** Why it cannot be claimed (yet). */
  missing: string[];
  estimate: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Distance of the single way, whether the trip went back or not. */
export const oneWayDistance = (trip: Trip): number => (trip.oneWay ? trip.km : trip.km / 2);

function hasExemption(docs: DocumentRecord[], date: string): boolean {
  return docs.some(
    (d) =>
      d.type === "prescription_fee_exemption" &&
      (!d.date || d.date <= date) &&
      (!d.validUntil || d.validUntil >= date),
  );
}

export function checkTrip(trip: Trip, docs: DocumentRecord[]): TripCheck {
  const oneWayKm = oneWayDistance(trip);
  const missing: string[] = [];
  if (oneWayKm <= 20) missing.push("einfache Strecke nicht über 20 km");
  if (!trip.representedOnBoard) missing.push("Tochter war nicht dabei");
  if (!hasExemption(docs, trip.date)) missing.push("keine Rezeptgebührenbefreiung für dieses Datum erfasst");
  if (!trip.confirmationCollected) missing.push("Bestätigung oder Transportschein fehlt");

  let estimate: number | null = null;
  if (oneWayKm > 20) {
    if (oneWayKm <= 50) {
      estimate = ruleValue(trip.escortNeeded ? "oegk_trip_20_50_escort" : "oegk_trip_20_50", trip.date);
    } else {
      const perKm = ruleValue(trip.escortNeeded ? "oegk_km_above_50_escort" : "oegk_km_above_50", trip.date);
      estimate = perKm === null ? null : round2(perKm * oneWayKm);
    }
  }
  return { trip, oneWayKm, eligible: missing.length === 0, missing, estimate };
}

/** Trip and transaction ids already in a claim that was not rejected. */
export function claimedIds(state: State): Set<string> {
  const ids = new Set<string>();
  for (const c of live(state, "claim")) {
    if (c.status === "rejected") continue;
    for (const id of [...c.trips, ...c.transactions]) ids.add(id);
  }
  return ids;
}

export interface Candidates {
  trips: TripCheck[];
  bills: Transaction[];
}

/** Trips over 20 km and reimbursable medical bills not yet in a claim. */
export function oegkCandidates(state: State, year: number): Candidates {
  const claimed = claimedIds(state);
  const docs = live(state, "document");
  const prefix = `${year}-`;
  const trips = live(state, "trip")
    .filter((t) => t.date.startsWith(prefix) && !claimed.has(t.id) && oneWayDistance(t) > 20)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => checkTrip(t, docs));
  const bills = live(state, "transaction")
    .filter(
      (t) =>
        t.date.startsWith(prefix) &&
        !claimed.has(t.id) &&
        t.direction === "out" &&
        t.reimbursable &&
        CLAIMABLE_BILL_CATEGORIES.has(t.category),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  return { trips, bills };
}

export function claimEstimate(state: State, claim: Claim): number {
  const docs = live(state, "document");
  let sum = 0;
  for (const id of claim.trips) {
    const t = state.trip.get(id)?.value;
    if (!t) continue;
    sum += checkTrip(t, docs).estimate ?? 0;
  }
  return round2(sum);
}

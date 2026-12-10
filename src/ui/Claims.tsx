import { useMemo, useState } from "react";
import { useDeviceSetting, useLedgerState, useSession } from "../app/hooks";
import { formatDay, formatEuro, parseAmount, today } from "../app/format";
import { CLAIM_STATUS } from "../app/labels";
import { categoryText, purposeText } from "../core/options";
import { claimEstimate, oegkCandidates, oneWayDistance } from "../core/claims";
import { live } from "../core/state";
import type { Claim } from "../core/types";
import { Section, Select, accountOptions } from "./Field";

// ÖGK claim packs: pick trips and bills, print the pack, track the claim.
export default function Claims({ year }: { year: number }) {
  const session = useSession();
  const state = useLedgerState();
  const cand = useMemo(() => oegkCandidates(state, year), [state, year]);
  const claims = live(state, "claim").sort((a, b) => (b.submitted ?? "9").localeCompare(a.submitted ?? "9"));
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function createClaim() {
    const trips = cand.trips.filter((t) => picked.has(t.trip.id)).map((t) => t.trip.id);
    const transactions = cand.bills.filter((b) => picked.has(b.id)).map((b) => b.id);
    await session.ledger.save("claim", {
      office: "ÖGK",
      title: `ÖGK ${formatDay(today())}`,
      status: "draft",
      trips,
      transactions,
    });
    setPicked(new Set());
  }

  return (
    <div className="stack">
      <p className="hint no-print">
        Fahrtkosten gibt es nur bei mehr als 20 km einfacher Strecke, mit Rezeptgebührenbefreiung (unter Mehr →
        Dokumente erfassen) und mit Bestätigung oder Transportschein. Beträge sind Schätzungen; die ÖGK rechnet selbst.
        Wahlarzt-Rechnungen erstattet die ÖGK zu 80 % ihres Kassentarifs.
      </p>
      <Section title={`Noch nicht eingereicht (${year})`}>
        {cand.trips.length + cand.bills.length === 0 && <p className="hint">Nichts offen.</p>}
        <ul className="recent">
          {cand.trips.map((c) => (
            <li key={c.trip.id}>
              <label className="check">
                <input type="checkbox" disabled={!c.eligible} checked={picked.has(c.trip.id)} onChange={() => toggle(c.trip.id)} />
                {formatDay(c.trip.date)} Fahrt {c.trip.from} → {c.trip.to}, {c.oneWayKm} km einfach (
                {purposeText(state, c.trip)})
                {c.estimate !== null && <span className="hint"> · ca. {formatEuro(c.estimate)}</span>}
              </label>
              {c.missing.length > 0 && <div className="hint">Fehlt: {c.missing.join("; ")}</div>}
            </li>
          ))}
          {cand.bills.map((b) => (
            <li key={b.id}>
              <label className="check">
                <input type="checkbox" checked={picked.has(b.id)} onChange={() => toggle(b.id)} />
                {formatDay(b.date)} {b.payee || categoryText(state, b)} {formatEuro(b.amount)}
                <span className="hint"> · {b.receipts.length ? "mit Beleg" : "Beleg fehlt"}</span>
              </label>
            </li>
          ))}
        </ul>
        <button disabled={picked.size === 0} onClick={() => void createClaim()}>
          Paket mit {picked.size} {picked.size === 1 ? "Position" : "Positionen"} erstellen
        </button>
      </Section>
      {claims.map((c) => (
        <ClaimCard key={c.id} claim={c} />
      ))}
    </div>
  );
}

function ClaimCard({ claim }: { claim: Claim }) {
  const session = useSession();
  const state = useLedgerState();
  const [me] = useDeviceSetting<string>("me");
  const persons = live(state, "person");
  const accounts = live(state, "account");
  const [paid, setPaid] = useState("");
  const myAccount = accounts.find((a) => me && a.owners.length === 1 && a.owners[0] === me)?.id ?? "";
  const [account, setAccount] = useState("");
  const [printing, setPrinting] = useState(false);
  const trips = claim.trips.map((id) => state.trip.get(id)?.value).filter((t) => !!t);
  const bills = claim.transactions.map((id) => state.transaction.get(id)?.value).filter((t) => !!t);
  const estimate = claimEstimate(state, claim);

  const save = (patch: Partial<Claim>) => session.ledger.save("claim", { ...claim, ...patch });

  async function markPaid() {
    const amount = parseAmount(paid);
    const acc = account || myAccount;
    if (!(amount > 0) || !acc) return;
    const paymentTransaction = await session.ledger.save("transaction", {
      date: today(),
      amount,
      direction: "in",
      account: acc,
      category: "reimbursement",
      payee: claim.office,
      receipts: [],
      reimbursable: false,
      notes: `Erstattung zu „${claim.title}“`,
    });
    await save({ status: "paid", amountPaid: amount, paidDate: today(), paymentTransaction });
  }

  async function printPack() {
    setPrinting(true);
    setTimeout(() => {
      window.print();
      setPrinting(false);
    }, 50);
  }

  return (
    <section className={`card ${printing ? "print-area" : ""}`}>
      <h2>
        {claim.title} <span className="hint">· {CLAIM_STATUS[claim.status]}</span>
      </h2>
      <p className="print-only">Antrag auf Kostenerstattung, Aufstellung</p>
      {trips.length > 0 && (
        <>
          <h3>Fahrten</h3>
          <ul className="plain">
            {trips.map((t) => (
              <li key={t.id}>
                {formatDay(t.date)}: {t.from} → {t.to}, {oneWayDistance(t)} km einfache Strecke
                {t.escortNeeded ? ", mit Begleitperson" : ""}
              </li>
            ))}
          </ul>
        </>
      )}
      {bills.length > 0 && (
        <>
          <h3>Rechnungen</h3>
          <ul className="plain">
            {bills.map((b) => (
              <li key={b.id}>
                {formatDay(b.date)}: {b.payee || categoryText(state, b)}, {formatEuro(b.amount)}
              </li>
            ))}
          </ul>
        </>
      )}
      {estimate > 0 && <p className="hint">Geschätzte Fahrtkosten-Erstattung: {formatEuro(estimate)}</p>}
      {claim.submitted && <p className="hint">Eingereicht am {formatDay(claim.submitted)}</p>}
      {claim.status === "paid" && (
        <p className="ok">
          Bezahlt: {formatEuro(claim.amountPaid ?? 0)} am {formatDay(claim.paidDate)}
        </p>
      )}
      <div className="stack no-print">
        <button className="secondary" onClick={() => void printPack()}>
          Aufstellung drucken
        </button>
        {claim.status === "draft" && (
          <button onClick={() => void save({ status: "submitted", submitted: today() })}>Als eingereicht markieren</button>
        )}
        {claim.status === "submitted" && (
          <>
            <label>
              Erstatteter Betrag in €
              <input inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} />
            </label>
            <Select
              label="Eingegangen auf"
              value={account || myAccount}
              onChange={setAccount}
              options={accountOptions(accounts, persons)}
              empty="Bitte wählen"
            />
            <button onClick={() => void markPaid()}>Als bezahlt markieren</button>
            <button className="link danger" onClick={() => void save({ status: "rejected" })}>
              Abgelehnt
            </button>
          </>
        )}
      </div>
    </section>
  );
}

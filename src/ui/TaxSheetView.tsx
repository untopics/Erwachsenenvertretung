import { useMemo, useState } from "react";
import { useDeviceSetting, useLedgerState } from "../app/hooks";
import { formatDay, formatEuro } from "../app/format";
import { CATEGORY_LABELS } from "../app/labels";
import { toCsv } from "../core/exportCsv";
import { live } from "../core/state";
import { taxSheet, type TaxPart } from "../core/taxSheet";
import { Select, personOptions } from "./Field";

const MONTHS = ["Jän", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

function months(list: number[]): string {
  if (list.length === 0) return "keine erfasst";
  if (list.length === 12) return "alle 12 Monate";
  return `${list.length} (${list.map((m) => MONTHS[m - 1]).join(", ")})`;
}

export default function TaxSheetView({ year }: { year: number }) {
  const state = useLedgerState();
  const [me] = useDeviceSetting<string>("me");
  const parents = personOptions(live(state, "person"), "representative");
  const [chosen, setChosen] = useState("");
  const personId = chosen || (me && parents[me] ? me : Object.keys(parents)[0] ?? "");

  const sheet = useMemo(() => {
    if (!personId) return null;
    try {
      return taxSheet(state, year, personId);
    } catch {
      return null;
    }
  }, [state, year, personId]);

  if (!sheet) return <p className="hint">Bitte zuerst unter „Mehr“ die Elternteile anlegen.</p>;

  function downloadCsv() {
    const rows = [...sheet!.sole.costs, ...sheet!.joint.costs].map((c) => [
      c.date,
      c.amount,
      CATEGORY_LABELS[c.category] ?? c.category,
      c.payee,
      c.account,
      c.receipts,
      c.id,
    ]);
    const csv = toCsv(["Datum", "Betrag", "Kategorie", "Empfänger", "Konto", "Belege", "ID"], rows);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `steuerblatt-${sheet!.person.name.replace(/\W+/g, "_")}-${year}.csv`;
    a.click();
  }

  return (
    <div className="report print-area tax">
      <div className="no-print">
        <Select label="Elternteil" value={personId} onChange={setChosen} options={parents} />
      </div>
      <h2 className="report-title">
        Steuerblatt {year}: {sheet.person.name}
      </h2>
      <p className="hint">
        Arbeitsunterlage für die Arbeitnehmerveranlagung (außergewöhnliche Belastungen, Beilage L1k). Keine
        Steuerberatung; offene Fragen laut Plan mit der Steuerberatung klären.
      </p>

      <Part title="Selbst bezahlte Kosten" part={sheet.sole} />
      {sheet.joint.costs.length + sheet.joint.reimbursements.length > 0 && (
        <Part title="Von gemeinsamen Konten bezahlt (Aufteilung offen)" part={sheet.joint} />
      )}

      <h3>Fahrten als Fahrer</h3>
      <p>
        {sheet.trips.count === 1 ? "1 Fahrt" : `${sheet.trips.count} Fahrten`}, {sheet.trips.km.toLocaleString("de-AT")} km
        {sheet.trips.valueAtKmRate !== null &&
          `, entspricht ${formatEuro(sheet.trips.valueAtKmRate)} zum amtlichen Kilometergeld (${formatEuro(sheet.trips.kmRate!)}/km, nur zur Information)`}
        .
      </p>

      <h3>Angaben zur vertretenen Person</h3>
      <ul className="plain">
        <li>Monate mit (erhöhter) Familienbeihilfe: {months(sheet.representedIncome.familyAllowanceMonths)}</li>
        <li>
          Monate mit Pflegegeld: {months(sheet.representedIncome.careAllowanceMonths)}, Summe{" "}
          {formatEuro(sheet.representedIncome.careAllowanceTotal)}
        </li>
        {sheet.rules.flatRateIncreasedFb !== null && (
          <li>
            Pauschale bei erhöhter Familienbeihilfe: {formatEuro(sheet.rules.flatRateIncreasedFb)} pro Monat, vermindert
            um das Pflegegeld
          </li>
        )}
      </ul>

      <div className="row no-print">
        <button onClick={() => window.print()}>Drucken / PDF</button>
        <button className="secondary" onClick={downloadCsv}>
          Belegliste als CSV
        </button>
      </div>
    </div>
  );
}

function Part({ title, part }: { title: string; part: TaxPart }) {
  return (
    <>
      <h3>{title}</h3>
      <table className="sums">
        <tbody>
          {Object.entries(part.byCategory).map(([k, v]) => (
            <tr key={k}>
              <td>{CATEGORY_LABELS[k] ?? k}</td>
              <td className="num">{formatEuro(v)}</td>
            </tr>
          ))}
          <tr className="total">
            <td>Summe</td>
            <td className="num">{formatEuro(part.gross)}</td>
          </tr>
          <tr>
            <td>abzüglich Erstattungen</td>
            <td className="num">− {formatEuro(part.reimbursed)}</td>
          </tr>
          <tr className="total">
            <td>Selbst getragen</td>
            <td className="num">{formatEuro(part.net)}</td>
          </tr>
        </tbody>
      </table>
      {part.openClaims.length > 0 && (
        <p className="warn">
          Achtung: {part.openClaims.length === 1 ? "Eine als erstattbar markierte Ausgabe ist" : `${part.openClaims.length} als erstattbar markierte Ausgaben sind`}{" "}
          noch nicht durch Erstattungen gedeckt.
          Vor Jahresende einreichen oder die Markierung entfernen.
        </p>
      )}
      {part.costs.length > 0 && (
        <details open>
          <summary>Belegliste ({part.costs.length})</summary>
          <table className="items">
            <tbody>
              {part.costs.map((c) => (
                <tr key={c.id}>
                  <td>{formatDay(c.date)}</td>
                  <td>
                    {c.payee || CATEGORY_LABELS[c.category]}
                    <span className="hint"> · {c.receipts ? `${c.receipts} Beleg` : "ohne Beleg"} · {c.id.slice(0, 6)}</span>
                  </td>
                  <td className="num">{formatEuro(c.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  );
}

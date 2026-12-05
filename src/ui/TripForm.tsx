import { useState, type FormEvent } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { today } from "../app/format";
import { PURPOSES } from "../app/labels";
import { live } from "../core/state";
import type { Trip } from "../core/types";
import { Area, Check, Select, Text, personOptions } from "./Field";

export default function TripForm({
  me,
  onSaved,
  existing,
  onCancel,
}: {
  me?: string;
  onSaved: () => void;
  existing?: Trip;
  onCancel?: () => void;
}) {
  const session = useSession();
  const persons = live(useLedgerState(), "person");
  const initial = () => ({
    date: existing?.date ?? today(),
    driver: existing?.driver ?? me ?? "",
    from: existing?.from ?? "",
    to: existing?.to ?? "",
    km: existing ? String(existing.km).replace(".", ",") : "",
    purpose: existing?.purpose ?? "doctor",
    representedOnBoard: existing?.representedOnBoard ?? true,
    escortNeeded: existing?.escortNeeded ?? false,
    confirmationCollected: existing?.confirmationCollected ?? false,
    notes: existing?.notes ?? "",
  });
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const set =
    <K extends keyof ReturnType<typeof initial>>(k: K) =>
    (v: ReturnType<typeof initial>[K]) =>
      setF((s) => ({ ...s, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const km = Number(f.km.replace(",", "."));
    if (!(km >= 0)) return setError("Kilometer bitte als Zahl angeben.");
    try {
      await session.ledger.save("trip", { ...f, id: existing?.id, driver: f.driver || me || "", km });
      setF(initial());
      setError("");
      onSaved();
    } catch (err) {
      setError(String(err));
    }
  }

  return (
    <form onSubmit={submit}>
      <Text label="Datum" type="date" value={f.date} onChange={set("date")} required />
      <Select
        label="Fahrer"
        value={f.driver || me || ""}
        onChange={set("driver")}
        options={personOptions(persons, "representative")}
        empty="Bitte wählen"
        required
      />
      <Text label="Von" value={f.from} onChange={set("from")} required />
      <Text label="Nach" value={f.to} onChange={set("to")} required />
      <Text label="Kilometer (hin und zurück)" inputMode="decimal" value={f.km} onChange={set("km")} required />
      <Select label="Zweck" value={f.purpose} onChange={set("purpose")} options={PURPOSES} required />
      <Check label="Tochter war dabei" checked={f.representedOnBoard} onChange={set("representedOnBoard")} />
      <Check label="Begleitung nötig" checked={f.escortNeeded} onChange={set("escortNeeded")} />
      <Check
        label="Bestätigung / Transportschein erhalten"
        checked={f.confirmationCollected}
        onChange={set("confirmationCollected")}
      />
      <Area label="Notiz" value={f.notes} onChange={set("notes")} />
      {error && <p className="error">{error}</p>}
      <button type="submit">{existing ? "Änderung speichern" : "Fahrt speichern"}</button>
      {onCancel && (
        <button type="button" className="secondary" onClick={onCancel}>
          Abbrechen
        </button>
      )}
    </form>
  );
}

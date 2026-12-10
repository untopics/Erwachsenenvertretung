import { useState, type FormEvent } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { today } from "../app/format";
import { labelFor, options, personText, previousValues } from "../core/options";
import { live } from "../core/state";
import type { Trip } from "../core/types";
import { Area, Check, Select, Text, personOptions } from "./Field";
import { OptionSelect, usePresets, Suggest, pick } from "./Options";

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
  const state = useLedgerState();
  const persons = live(state, "person");
  const places = options(state, "place");
  const placeNames = [
    ...places.map((p) => p.label),
    ...previousValues(live(state, "trip").flatMap((t) => [t.from, t.to])),
  ].filter((v, i, all) => all.indexOf(v) === i);

  const initial = () => ({
    date: existing?.date ?? today(),
    driver: existing?.driver ?? me ?? "",
    from: existing?.from ?? "",
    to: existing?.to ?? "",
    km: existing ? String(existing.km).replace(".", ",") : "",
    oneWay: existing?.oneWay ?? false,
    purpose: existing?.purpose ?? "doctor",
    representedOnBoard: existing?.representedOnBoard ?? true,
    escortNeeded: existing?.escortNeeded ?? false,
    confirmationCollected: existing?.confirmationCollected ?? false,
    notes: existing?.notes ?? "",
  });
  type Fields = ReturnType<typeof initial>;
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const set =
    <K extends keyof Fields>(k: K) =>
    (v: Fields[K]) =>
      setF((s) => ({ ...s, [k]: v }));

  const placeId = (text: string) => places.find((p) => p.label.toLowerCase() === text.trim().toLowerCase())?.value;

  const presets = usePresets({
    form: "trip",
    onApply: apply,
    current: () => {
      const { date: _date, ...rest } = f;
      return rest;
    },
    onClear: () => setF((s) => ({ ...initial(), date: s.date })),
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const km = Number(f.km.replace(",", "."));
    if (!(km >= 0)) return setError("Kilometer bitte als Zahl angeben.");
    const driver = f.driver || me || "";
    // Keep the text shown when the entry was made, unless the choice changed.
    const purposeLabel =
      existing && existing.purpose === f.purpose && existing.purposeLabel
        ? existing.purposeLabel
        : labelFor(state, "purpose", f.purpose);
    const trip: Record<string, unknown> = {
      ...f,
      id: existing?.id,
      from: f.from.trim(),
      to: f.to.trim(),
      driver,
      driverName: personText(state, driver),
      km,
      purposeLabel,
      fromPlace: placeId(f.from),
      toPlace: placeId(f.to),
    };
    setF(initial());
    setError("");
    try {
      await session.ledger.save("trip", trip);
      presets.clear();
      onSaved();
    } catch (err) {
      setError(String(err));
    }
  }

  function apply(v: Record<string, unknown>) {
    setF((s) => ({ ...initial(), ...pick(v, s), date: s.date }));
  }

  return (
    <form onSubmit={submit}>
      {!existing && presets.top}
      <Text label="Datum" type="date" value={f.date} onChange={set("date")} required />
      <Select
        label="Fahrer"
        value={f.driver || me || ""}
        onChange={set("driver")}
        options={personOptions(persons, "representative")}
        empty="Bitte wählen"
        required
      />
      <Suggest label="Von" value={f.from} onChange={set("from")} suggestions={placeNames} required />
      <Suggest label="Nach" value={f.to} onChange={set("to")} suggestions={placeNames} required />
      <Check label="Nur Hinfahrt (keine Rückfahrt)" checked={f.oneWay} onChange={set("oneWay")} />
      <Text
        label={f.oneWay ? "Kilometer (nur Hinfahrt)" : "Kilometer (hin und zurück)"}
        inputMode="decimal"
        value={f.km}
        onChange={set("km")}
        required
      />
      <OptionSelect label="Zweck" list="purpose" value={f.purpose} onChange={set("purpose")} stored={existing?.purposeLabel} required />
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
      {!existing && presets.bottom}
    </form>
  );
}


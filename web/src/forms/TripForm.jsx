import { useState } from "react";
import { pb, today, toPbDate } from "../pb.js";
import { PURPOSES } from "../labels.js";
import { Check, Select, personOptions } from "./Field.jsx";

export default function TripForm({ lookups, me, onSaved }) {
  const initial = () => ({
    date: today(),
    driver: me?.id || "",
    from: "",
    to: "",
    km: "",
    purpose: "doctor",
    represented_on_board: true,
    escort_needed: false,
    confirmation_collected: false,
    notes: "",
  });
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await pb.collection("trips").create({ ...f, date: toPbDate(f.date), km: Number(f.km) });
      setF(initial());
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label>
        Datum
        <input type="date" value={f.date} onChange={(e) => set("date")(e.target.value)} required />
      </label>
      <Select
        label="Fahrer"
        value={f.driver}
        onChange={set("driver")}
        options={personOptions(lookups.persons, "representative")}
        empty="Bitte wählen"
        required
      />
      <label>
        Von
        <input value={f.from} onChange={(e) => set("from")(e.target.value)} required />
      </label>
      <label>
        Nach
        <input value={f.to} onChange={(e) => set("to")(e.target.value)} required />
      </label>
      <label>
        Kilometer (hin und zurück)
        <input type="number" inputMode="decimal" min="0" step="0.1" value={f.km} onChange={(e) => set("km")(e.target.value)} required />
      </label>
      <Select label="Zweck" value={f.purpose} onChange={set("purpose")} options={PURPOSES} required />
      <Check label="Tochter war dabei" checked={f.represented_on_board} onChange={set("represented_on_board")} />
      <Check label="Begleitung nötig" checked={f.escort_needed} onChange={set("escort_needed")} />
      <Check label="Bestätigung / Transportschein erhalten" checked={f.confirmation_collected} onChange={set("confirmation_collected")} />
      <label>
        Notiz
        <textarea value={f.notes} onChange={(e) => set("notes")(e.target.value)} rows={2} />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy}>
        Fahrt speichern
      </button>
    </form>
  );
}

import { useState } from "react";
import { pb, today, toPbDate } from "../pb.js";
import { CONTACT_KINDS, EVENT_TYPES, TOPICS } from "../labels.js";
import { Check, Select, personOptions } from "./Field.jsx";

// Contacts and handled matters feed the Lebenssituationsbericht.
export default function EventForm({ lookups, me, onSaved }) {
  const initial = () => ({
    type: "contact",
    date_start: today(),
    person: me?.id || "",
    contact_kind: "visit",
    topic: "health",
    title: "",
    notes: "",
    follow_up: "",
    court_approval_needed: false,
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
      const data = { ...f, date_start: toPbDate(f.date_start) };
      if (f.type !== "contact") data.contact_kind = "";
      if (f.type !== "matter") {
        data.topic = "";
        data.court_approval_needed = false;
      }
      await pb.collection("events").create(data);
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
      <Select label="Art" value={f.type} onChange={set("type")} options={EVENT_TYPES} required />
      <label>
        Datum
        <input type="date" value={f.date_start} onChange={(e) => set("date_start")(e.target.value)} required />
      </label>
      <Select
        label="Elternteil"
        value={f.person}
        onChange={set("person")}
        options={personOptions(lookups.persons, "representative")}
        empty="—"
      />
      {f.type === "contact" && (
        <Select label="Kontaktart" value={f.contact_kind} onChange={set("contact_kind")} options={CONTACT_KINDS} />
      )}
      {f.type === "matter" && <Select label="Bereich" value={f.topic} onChange={set("topic")} options={TOPICS} />}
      <label>
        Kurzbeschreibung
        <input value={f.title} onChange={(e) => set("title")(e.target.value)} />
      </label>
      <label>
        Notiz
        <textarea value={f.notes} onChange={(e) => set("notes")(e.target.value)} rows={3} />
      </label>
      {f.type === "matter" && (
        <>
          <label>
            Offene Schritte
            <textarea value={f.follow_up} onChange={(e) => set("follow_up")(e.target.value)} rows={2} />
          </label>
          <Check label="Gerichtliche Genehmigung nötig" checked={f.court_approval_needed} onChange={set("court_approval_needed")} />
        </>
      )}
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy}>
        Speichern
      </button>
    </form>
  );
}

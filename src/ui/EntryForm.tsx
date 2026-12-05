import { useState, type FormEvent } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { today } from "../app/format";
import { CONTACT_KINDS, EVENT_TYPES, TOPICS } from "../app/labels";
import { live } from "../core/state";
import type { Entry } from "../core/types";
import { Area, Check, Select, Text, personOptions } from "./Field";

// Contacts and handled matters feed the Lebenssituationsbericht.
export default function EntryForm({
  me,
  onSaved,
  existing,
  onCancel,
}: {
  me?: string;
  onSaved: () => void;
  existing?: Entry;
  onCancel?: () => void;
}) {
  const session = useSession();
  const persons = live(useLedgerState(), "person");
  const initial = () => ({
    type: (existing?.type ?? "contact") as string,
    date: existing?.date ?? today(),
    dateEnd: existing?.dateEnd ?? "",
    person: existing?.person ?? "",
    contactKind: existing?.contactKind ?? "visit",
    topic: existing?.topic ?? "health",
    title: existing?.title ?? "",
    notes: existing?.notes ?? "",
    followUp: existing?.followUp ?? "",
    courtApprovalNeeded: existing?.courtApprovalNeeded ?? false,
  });
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const set =
    <K extends keyof ReturnType<typeof initial>>(k: K) =>
    (v: ReturnType<typeof initial>[K]) =>
      setF((s) => ({ ...s, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const entry: Record<string, unknown> = {
      id: existing?.id,
      type: f.type,
      date: f.date,
      person: f.person || me || "",
      title: f.title,
      notes: f.notes,
    };
    if (f.type === "contact") entry.contactKind = f.contactKind;
    if (f.type === "inpatient_stay" && f.dateEnd) entry.dateEnd = f.dateEnd;
    if (f.type === "matter") {
      entry.topic = f.topic;
      entry.followUp = f.followUp;
      entry.courtApprovalNeeded = f.courtApprovalNeeded;
    }
    try {
      await session.ledger.save("entry", entry);
      setF(initial());
      setError("");
      onSaved();
    } catch (err) {
      setError(String(err));
    }
  }

  return (
    <form onSubmit={submit}>
      <Select label="Art" value={f.type} onChange={set("type")} options={EVENT_TYPES} required />
      <Text label={f.type === "inpatient_stay" ? "Von" : "Datum"} type="date" value={f.date} onChange={set("date")} required />
      {f.type === "inpatient_stay" && <Text label="Bis" type="date" value={f.dateEnd} onChange={set("dateEnd")} />}
      <Select
        label="Elternteil"
        value={f.person || me || ""}
        onChange={set("person")}
        options={personOptions(persons, "representative")}
        empty="—"
      />
      {f.type === "contact" && (
        <Select label="Kontaktart" value={f.contactKind} onChange={set("contactKind")} options={CONTACT_KINDS} />
      )}
      {f.type === "matter" && <Select label="Bereich" value={f.topic} onChange={set("topic")} options={TOPICS} />}
      <Text
        label={f.type === "residence" ? "Wohnform und Ort" : "Kurzbeschreibung"}
        value={f.title}
        onChange={set("title")}
        placeholder={f.type === "residence" ? "z. B. betreute Wohngemeinschaft in …" : undefined}
      />
      <Area label="Notiz" value={f.notes} onChange={set("notes")} rows={3} />
      {f.type === "matter" && (
        <>
          <Area label="Offene Schritte" value={f.followUp} onChange={set("followUp")} />
          <Check
            label="Gerichtliche Genehmigung nötig"
            checked={f.courtApprovalNeeded}
            onChange={set("courtApprovalNeeded")}
          />
        </>
      )}
      {error && <p className="error">{error}</p>}
      <button type="submit">{existing ? "Änderung speichern" : "Speichern"}</button>
      {onCancel && (
        <button type="button" className="secondary" onClick={onCancel}>
          Abbrechen
        </button>
      )}
    </form>
  );
}

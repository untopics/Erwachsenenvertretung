import { useState, type FormEvent } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { today } from "../app/format";
import { entryKind, labelFor, personText, type OptionList } from "../core/options";
import { live } from "../core/state";
import type { Entry } from "../core/types";
import { Area, Check, Select, Text, personOptions } from "./Field";
import { OptionSelect, usePresets, pick } from "./Options";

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
  const state = useLedgerState();
  const persons = live(state, "person");
  const initial = () => ({
    art: (existing?.art ?? existing?.type ?? "contact") as string,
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

  const type = entryKind(state, f.art);

  // Keep the text shown when the entry was made, unless the choice changed.
  const text = (list: OptionList, value: string, old?: string, oldText?: string) =>
    old === value && oldText ? oldText : labelFor(state, list, value);

  const presets = usePresets({
    form: "entry",
    onApply: (v) => setF((s) => ({ ...initial(), ...pick(v, s), date: s.date, dateEnd: "" })),
    current: () => {
      const { date: _date, dateEnd: _end, ...rest } = f;
      return rest;
    },
    onClear: () => setF((s) => ({ ...initial(), date: s.date })),
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const person = f.person || me || "";
    const entry: Record<string, unknown> = {
      id: existing?.id,
      type,
      art: f.art,
      artLabel: text("entry_type", f.art, existing?.art ?? existing?.type, existing?.artLabel),
      date: f.date,
      person,
      personName: personText(state, person),
      title: f.title,
      notes: f.notes,
    };
    if (type === "contact") {
      entry.contactKind = f.contactKind;
      entry.contactKindLabel = text("contact_kind", f.contactKind, existing?.contactKind, existing?.contactKindLabel);
    }
    if (type === "inpatient_stay" && f.dateEnd) entry.dateEnd = f.dateEnd;
    if (type === "matter") {
      entry.topic = f.topic;
      entry.topicLabel = text("topic", f.topic, existing?.topic, existing?.topicLabel);
      entry.followUp = f.followUp;
      entry.courtApprovalNeeded = f.courtApprovalNeeded;
    }
    setF(initial());
    setError("");
    try {
      await session.ledger.save("entry", entry);
      presets.clear();
      onSaved();
    } catch (err) {
      setError(String(err));
    }
  }

  return (
    <form onSubmit={submit}>
      {!existing && presets.top}
      <OptionSelect label="Art" list="entry_type" value={f.art} onChange={set("art")} stored={existing?.artLabel} required />
      <Text label={type === "inpatient_stay" ? "Von" : "Datum"} type="date" value={f.date} onChange={set("date")} required />
      {type === "inpatient_stay" && <Text label="Bis" type="date" value={f.dateEnd} onChange={set("dateEnd")} />}
      <Select
        label="Elternteil"
        value={f.person || me || ""}
        onChange={set("person")}
        options={personOptions(persons, "representative")}
        empty="—"
      />
      {type === "contact" && (
        <OptionSelect
          label="Kontaktart"
          list="contact_kind"
          value={f.contactKind}
          onChange={set("contactKind")}
          stored={existing?.contactKindLabel}
        />
      )}
      {type === "matter" && (
        <OptionSelect label="Bereich" list="topic" value={f.topic} onChange={set("topic")} stored={existing?.topicLabel} />
      )}
      <Text
        label={type === "residence" ? "Wohnform und Ort" : "Kurzbeschreibung"}
        value={f.title}
        onChange={set("title")}
        placeholder={type === "residence" ? "z. B. betreute Wohngemeinschaft in …" : undefined}
      />
      <Area label="Notiz" value={f.notes} onChange={set("notes")} rows={3} />
      {type === "matter" && (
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
      {!existing && presets.bottom}
    </form>
  );
}

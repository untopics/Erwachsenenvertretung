import { useId, useState, type KeyboardEvent } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { randomId } from "../core/encoding";
import { labelFor, optionRecordId, options, type OptionList } from "../core/options";
import { live } from "../core/state";
import type { EntryType, Preset } from "../core/types";
import { EVENT_TYPES } from "../core/labels";

const NEW = "__new";

/** A select over a configurable list, with "+ Neu …" to add an entry on the spot. */
export function OptionSelect(props: {
  label: string;
  list: OptionList;
  value: string;
  onChange: (v: string) => void;
  /** The text saved with the entry, shown if the option was removed since. */
  stored?: string;
  required?: boolean;
  empty?: string;
  /** Only these values (e.g. income vs. expense). */
  filter?: (value: string) => boolean;
}) {
  const session = useSession();
  const state = useLedgerState();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<EntryType>("contact");
  const opts = options(state, props.list).filter((o) => !props.filter || props.filter(o.value));
  const known = opts.some((o) => o.value === props.value);

  async function add() {
    const label = text.trim();
    if (!label) return;
    const value = randomId(8);
    await session.ledger.save("option", {
      id: optionRecordId(props.list, value),
      list: props.list,
      value,
      label,
      ...(props.list === "entry_type" ? { kind } : {}),
    });
    props.onChange(value);
    setText("");
    setAdding(false);
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      void add();
    }
  }

  return (
    <>
      <label>
        {props.label}
        <select
          value={adding ? NEW : props.value}
          required={props.required}
          onChange={(e) => (e.target.value === NEW ? setAdding(true) : (setAdding(false), props.onChange(e.target.value)))}
        >
          {props.empty !== undefined && <option value="">{props.empty}</option>}
          {props.value && !known && (
            <option value={props.value}>{labelFor(state, props.list, props.value, props.stored)} (entfernt)</option>
          )}
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
          <option value={NEW}>+ Neu …</option>
        </select>
      </label>
      {adding && (
        <div className="inline-add">
          <label>
            Neuer Eintrag für „{props.label}“
            <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} autoFocus />
          </label>
          {props.list === "entry_type" && (
            <label>
              Wird im Bericht behandelt wie
              <select value={kind} onChange={(e) => setKind(e.target.value as EntryType)}>
                {Object.entries(EVENT_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="row">
            <button type="button" onClick={() => void add()}>
              Hinzufügen
            </button>
            <button type="button" className="secondary" onClick={() => setAdding(false)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** A text field that suggests earlier or saved values; free text is always allowed. */
export function Suggest(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suggestions: string[];
  required?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <label>
      {props.label}
      <input
        list={id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        required={props.required}
        placeholder={props.placeholder}
        autoComplete="off"
      />
      <datalist id={id}>
        {props.suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </label>
  );
}

/**
 * Saved templates for a form. `top` is a dropdown that prefills the form;
 * `bottom` holds the rarely used actions: save as new template, or, with a
 * template selected, update it, delete it or unselect it.
 */
export function usePresets(props: {
  form: Preset["form"];
  onApply: (values: Record<string, unknown>) => void;
  current: () => Record<string, unknown>;
  onClear?: () => void;
}) {
  const session = useSession();
  const presets = live(useLedgerState(), "preset")
    .filter((p) => p.form === props.form)
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  const [selected, setSelected] = useState("");
  const [msg, setMsg] = useState("");
  const chosen = presets.find((p) => p.id === selected);

  function flash(text: string) {
    setMsg(text);
    setTimeout(() => setMsg(""), 2500);
  }

  function choose(id: string) {
    setSelected(id);
    const p = presets.find((x) => x.id === id);
    if (p) props.onApply(p.values);
    else props.onClear?.();
  }

  async function saveNew() {
    const name = prompt("Name der Vorlage (z. B. „Therapie Mittwoch“):")?.trim();
    if (!name) return;
    const existing = presets.find((p) => p.name === name);
    if (existing && !confirm(`Vorlage „${name}“ gibt es schon. Überschreiben?`)) return;
    const id = await session.ledger.save("preset", { id: existing?.id, form: props.form, name, values: props.current() });
    setSelected(id);
    flash(`Vorlage „${name}“ gespeichert.`);
  }

  async function update() {
    if (!chosen) return;
    const name = prompt("Vorlage mit den aktuellen Werten aktualisieren. Name:", chosen.name)?.trim();
    if (!name) return;
    await session.ledger.save("preset", { ...chosen, name, values: props.current() });
    flash(`Vorlage „${name}“ aktualisiert.`);
  }

  async function remove() {
    if (!chosen || !confirm(`Vorlage „${chosen.name}“ löschen?`)) return;
    await session.ledger.remove("preset", chosen.id);
    setSelected("");
    flash("Vorlage gelöscht.");
  }

  const top =
    presets.length > 0 ? (
      <label>
        Vorlage
        <select value={chosen ? selected : ""} onChange={(e) => choose(e.target.value)}>
          <option value="">— keine —</option>
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
    ) : null;

  const bottom = (
    <div className="presets">
      {chosen ? (
        <>
          <span className="hint">Vorlage „{chosen.name}“:</span>
          <button type="button" className="link" onClick={() => void update()}>
            Aktualisieren
          </button>
          <button type="button" className="link danger" onClick={() => void remove()}>
            Löschen
          </button>
          <button type="button" className="link" onClick={() => choose("")}>
            Auswahl aufheben
          </button>
        </>
      ) : (
        <button type="button" className="link" onClick={() => void saveNew()}>
          Als Vorlage speichern
        </button>
      )}
      {msg && <span className="ok-inline">{msg}</span>}
    </div>
  );

  return { top, bottom, clear: () => setSelected("") };
}

/** Only the template values whose type fits the form's fields. */
export function pick<T extends Record<string, unknown>>(values: Record<string, unknown>, shape: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(shape) as (keyof T)[]) {
    const v = values[k as string];
    if (v !== undefined && typeof v === typeof shape[k]) out[k] = v as T[keyof T];
  }
  return out;
}

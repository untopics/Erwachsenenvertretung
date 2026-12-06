import { useState, type FormEvent } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { ACCOUNT_KINDS, EVENT_TYPES, ROLES } from "../app/labels";
import { randomId } from "../core/encoding";
import { OPTION_LISTS, optionRecordId, options, renameInEntries, type Option, type OptionList } from "../core/options";
import { live, type State } from "../core/state";
import type { Account, EntryType, Person, Preset } from "../core/types";
import { Check, Section, Select, Text, accountLabel } from "./Field";

// Everything the parents can set up themselves: people, accounts,
// choice lists and form templates.
export default function Config() {
  return (
    <div className="stack">
      <People />
      <Accounts />
      <Lists />
      <Presets />
    </div>
  );
}

function usage(state: State, personId: string): number {
  let n = 0;
  for (const t of live(state, "trip")) if (t.driver === personId) n++;
  for (const e of live(state, "entry")) if (e.person === personId) n++;
  for (const a of live(state, "account")) if (a.owners.includes(personId)) n++;
  return n;
}

function People() {
  const session = useSession();
  const state = useLedgerState();
  const persons = live(state, "person");
  const [editing, setEditing] = useState<Person | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<Person["role"]>("representative");
  const [error, setError] = useState("");

  function edit(p: Person | null) {
    setEditing(p);
    setName(p?.name ?? "");
    setRole(p?.role ?? "representative");
    setError("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (role === "represented" && persons.some((p) => p.role === "represented" && p.id !== editing?.id)) {
      return setError("Es gibt schon eine vertretene Person.");
    }
    const value = { ...editing, name: name.trim(), role };
    edit(null);
    await session.ledger.save("person", value);
  }

  async function remove(p: Person) {
    const n = usage(state, p.id);
    const text =
      n > 0
        ? `„${p.name}“ löschen?\n\n${n} Einträge oder Konten verweisen auf diese Person. Einträge behalten den gespeicherten Namen; Konten verlieren den Besitzer.`
        : `„${p.name}“ löschen?`;
    if (!confirm(text)) return;
    if (editing?.id === p.id) edit(null);
    await session.ledger.remove("person", p.id);
  }

  return (
    <Section title="Personen">
      <ul className="plain config">
        {persons.map((p) => (
          <li key={p.id}>
            <span>
              {p.name} <span className="hint">· {ROLES[p.role]}</span>
            </span>
            <span>
              <button className="link" onClick={() => edit(p)}>
                Bearbeiten
              </button>
              <button className="link danger" onClick={() => void remove(p)}>
                Löschen
              </button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={submit}>
        {editing && <h3>„{editing.name}“ bearbeiten</h3>}
        <Text label="Name" value={name} onChange={setName} required />
        <Select label="Rolle" value={role} onChange={(v) => setRole(v as Person["role"])} options={ROLES} />
        {error && <p className="error">{error}</p>}
        <button type="submit">{editing ? "Änderung speichern" : "Person hinzufügen"}</button>
        {editing && (
          <button type="button" className="secondary" onClick={() => edit(null)}>
            Abbrechen
          </button>
        )}
      </form>
    </Section>
  );
}

function Accounts() {
  const session = useSession();
  const state = useLedgerState();
  const persons = live(state, "person");
  const accounts = live(state, "account");
  const [editing, setEditing] = useState<Account | null>(null);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<Account["kind"]>("bank");
  const [owners, setOwners] = useState<string[]>([]);
  const [error, setError] = useState("");

  const represented = new Set(persons.filter((p) => p.role === "represented").map((p) => p.id));

  function edit(a: Account | null) {
    setEditing(a);
    setLabel(a?.label ?? "");
    setKind(a?.kind ?? "bank");
    setOwners(a?.owners.filter((o) => persons.some((p) => p.id === o)) ?? []);
    setError("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (owners.length === 0) return setError("Bitte mindestens einen Besitzer wählen.");
    // Keep the represented person's money apart from the parents' money.
    if (owners.some((o) => represented.has(o)) && owners.length > 1) {
      return setError("Ein Konto der vertretenen Person darf keinen weiteren Besitzer haben.");
    }
    const value = { ...editing, label: label.trim(), kind, owners };
    edit(null);
    await session.ledger.save("account", value);
  }

  async function archive(a: Account) {
    await session.ledger.save("account", { ...a, archived: !a.archived });
  }

  async function remove(a: Account) {
    const n = live(state, "transaction").filter((t) => t.account === a.id).length;
    const text =
      n > 0
        ? `„${a.label}“ löschen?\n\n${n} Buchungen gehören zu diesem Konto. Sie fehlen dann im Steuerblatt. Besser „archivieren“, wenn das Konto nur nicht mehr genutzt wird.`
        : `„${a.label}“ löschen?`;
    if (!confirm(text)) return;
    if (editing?.id === a.id) edit(null);
    await session.ledger.remove("account", a.id);
  }

  return (
    <Section title="Konten (wessen Geld?)">
      <ul className="plain config">
        {accounts.map((a) => (
          <li key={a.id} className={a.archived ? "muted" : ""}>
            <span>
              {accountLabel(a, persons)} <span className="hint">· {ACCOUNT_KINDS[a.kind]}</span>
            </span>
            <span>
              <button className="link" onClick={() => edit(a)}>
                Bearbeiten
              </button>
              <button className="link" onClick={() => void archive(a)}>
                {a.archived ? "Reaktivieren" : "Archivieren"}
              </button>
              <button className="link danger" onClick={() => void remove(a)}>
                Löschen
              </button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={submit}>
        {editing && <h3>„{editing.label}“ bearbeiten</h3>}
        <Text label="Bezeichnung" value={label} onChange={setLabel} required placeholder="z. B. Girokonto Elternteil A" />
        <Select label="Art" value={kind} onChange={(v) => setKind(v as Account["kind"])} options={ACCOUNT_KINDS} />
        <fieldset>
          <legend>Besitzer</legend>
          {persons.map((p) => (
            <Check
              key={p.id}
              label={p.name}
              checked={owners.includes(p.id)}
              onChange={(on) => setOwners((o) => (on ? [...o, p.id] : o.filter((x) => x !== p.id)))}
            />
          ))}
        </fieldset>
        {error && <p className="error">{error}</p>}
        <button type="submit">{editing ? "Änderung speichern" : "Konto hinzufügen"}</button>
        {editing && (
          <button type="button" className="secondary" onClick={() => edit(null)}>
            Abbrechen
          </button>
        )}
      </form>
    </Section>
  );
}

const LIST_ORDER: OptionList[] = [
  "place",
  "purpose",
  "expense_category",
  "income_category",
  "entry_type",
  "contact_kind",
  "topic",
  "document_type",
];

function Lists() {
  const session = useSession();
  const state = useLedgerState();
  const [list, setList] = useState<OptionList>("place");
  const [renaming, setRenaming] = useState<Option | null>(null);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<EntryType>("contact");
  const [alsoEntries, setAlsoEntries] = useState(true);
  const [msg, setMsg] = useState("");
  const all = options(state, list, true);

  function record(o: Option, change: Record<string, unknown>) {
    return {
      id: optionRecordId(list, o.value),
      list,
      value: o.value,
      label: o.label,
      ...(o.kind && !o.builtIn ? { kind: o.kind } : {}),
      ...(o.note ? { note: o.note } : {}),
      ...(o.hidden ? { hidden: true } : {}),
      ...change,
    };
  }

  function startRename(o: Option | null) {
    setRenaming(o);
    setText(o?.label ?? "");
    setMsg("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const label = text.trim();
    if (!label) return;
    if (renaming) {
      const o = renaming;
      startRename(null);
      await session.ledger.save("option", record(o, { label }));
      if (alsoEntries) {
        const changes = renameInEntries(state, list, o.value, label);
        for (const [type, value] of changes) await session.ledger.save(type, value as unknown as Record<string, unknown>);
        setMsg(changes.length ? `Umbenannt, ${changes.length} Einträge angepasst.` : "Umbenannt.");
      } else {
        setMsg("Umbenannt. Bestehende Einträge behalten den alten Text.");
      }
    } else {
      setText("");
      const value = randomId(8);
      await session.ledger.save("option", {
        id: optionRecordId(list, value),
        list,
        value,
        label,
        ...(list === "entry_type" ? { kind } : {}),
      });
      setMsg(`„${label}“ hinzugefügt.`);
    }
  }

  async function toggle(o: Option) {
    if (!o.hidden && !confirm(`„${o.label}“ aus der Auswahl entfernen?\n\nBestehende Einträge behalten den Text.`)) return;
    await session.ledger.save("option", record(o, { hidden: !o.hidden }));
  }

  return (
    <Section title="Auswahllisten">
      <Select
        label="Liste"
        value={list}
        onChange={(v) => {
          setList(v as OptionList);
          startRename(null);
        }}
        options={Object.fromEntries(LIST_ORDER.map((l) => [l, OPTION_LISTS[l].title]))}
      />
      {list === "place" && (
        <p className="hint">Bekannte Orte erscheinen bei „Von“ und „Nach“ als Vorschlag. Freitext geht immer.</p>
      )}
      <ul className="plain config">
        {all.length === 0 && <li className="hint">Noch keine Einträge.</li>}
        {all.map((o) => (
          <li key={o.value} className={o.hidden ? "muted" : ""}>
            <span>
              {o.label}
              {list === "entry_type" && !o.builtIn && o.kind && (
                <span className="hint"> · wie „{EVENT_TYPES[o.kind]}“</span>
              )}
              {o.hidden && <span className="hint"> · ausgeblendet</span>}
            </span>
            <span>
              <button className="link" onClick={() => startRename(o)}>
                Umbenennen
              </button>
              {!o.locked && (
                <button className={o.hidden ? "link" : "link danger"} onClick={() => void toggle(o)}>
                  {o.hidden ? "Wieder anzeigen" : "Entfernen"}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={submit}>
        {renaming && <h3>„{renaming.label}“ umbenennen</h3>}
        <Text label={renaming ? "Neuer Text" : "Neuer Eintrag"} value={text} onChange={setText} required />
        {!renaming && list === "entry_type" && (
          <Select
            label="Wird im Bericht behandelt wie"
            value={kind}
            onChange={(v) => setKind(v as EntryType)}
            options={EVENT_TYPES}
          />
        )}
        {renaming && list !== "document_type" && (
          <Check label="Auch in bestehenden Einträgen ändern" checked={alsoEntries} onChange={setAlsoEntries} />
        )}
        {msg && <p className="ok-inline">{msg}</p>}
        <button type="submit">{renaming ? "Umbenennen" : "Hinzufügen"}</button>
        {renaming && (
          <button type="button" className="secondary" onClick={() => startRename(null)}>
            Abbrechen
          </button>
        )}
      </form>
    </Section>
  );
}

const FORM_NAMES: Record<Preset["form"], string> = { trip: "Fahrt", money: "Geld", entry: "Kontakt" };

function Presets() {
  const session = useSession();
  const presets = live(useLedgerState(), "preset").sort(
    (a, b) => a.form.localeCompare(b.form) || a.name.localeCompare(b.name, "de"),
  );

  async function rename(p: Preset) {
    const name = prompt("Neuer Name der Vorlage:", p.name)?.trim();
    if (name && name !== p.name) await session.ledger.save("preset", { ...p, name });
  }

  async function remove(p: Preset) {
    if (confirm(`Vorlage „${p.name}“ löschen?`)) await session.ledger.remove("preset", p.id);
  }

  return (
    <Section title="Vorlagen">
      <p className="hint">
        Vorlagen füllen ein Formular mit einem Tipp aus; das Datum bleibt das heutige. Neue Vorlagen über „Als Vorlage
        speichern“ direkt im Formular Fahrt, Geld oder Kontakt.
      </p>
      <ul className="plain config">
        {presets.length === 0 && <li className="hint">Noch keine Vorlagen.</li>}
        {presets.map((p) => (
          <li key={p.id}>
            <span>
              {p.name} <span className="hint">· {FORM_NAMES[p.form]}</span>
            </span>
            <span>
              <button className="link" onClick={() => void rename(p)}>
                Umbenennen
              </button>
              <button className="link danger" onClick={() => void remove(p)}>
                Löschen
              </button>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

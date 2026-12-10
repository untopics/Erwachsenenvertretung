import { useState, type FormEvent } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { compressImage, formatDay } from "../app/format";
import { labelFor } from "../core/options";
import { OptionSelect } from "./Options";
import { live } from "../core/state";
import type { DocumentRecord } from "../core/types";
import { Area, Check, Section, Text } from "./Field";

// Bescheide, letters and status papers with deadline and validity.
export default function Documents() {
  const session = useSession();
  const state = useLedgerState();
  const docs = live(state, "document").sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  async function open(id: string) {
    const blob = await session.ledger.getFile(id);
    if (blob) window.open(URL.createObjectURL(blob), "_blank");
  }

  async function remove(d: DocumentRecord) {
    if (confirm(`Dokument löschen?\n\n${d.title}\n\nEs bleibt im Verlauf erhalten.`)) {
      await session.ledger.remove("document", d.id);
      if (editing === d.id) setEditing(null);
    }
  }

  return (
    <Section title="Dokumente und Fristen">
      <ul className="recent">
        {docs.map((d) =>
          editing === d.id ? (
            <li key={d.id}>
              <DocumentForm existing={d} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={d.id} className={d.done ? "muted" : ""}>
              <div>
                <strong>{d.title}</strong>{" "}
                <span className="hint">· {labelFor(state, "document_type", d.type, d.typeLabel)}</span>
              </div>
              <div className="hint">
                {[
                  d.issuer,
                  d.date && `vom ${formatDay(d.date)}`,
                  d.deadline && `Frist ${formatDay(d.deadline)}`,
                  d.validUntil && `gültig bis ${formatDay(d.validUntil)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
              <div className="actions">
                {d.files.map((f, i) => (
                  <button key={f} className="link" onClick={() => void open(f)}>
                    Datei {d.files.length > 1 ? i + 1 : ""}
                  </button>
                ))}
                {d.deadline && (
                  <button
                    className="link"
                    onClick={() => void session.ledger.save("document", { ...d, done: !d.done })}
                  >
                    {d.done ? "wieder offen" : "erledigt"}
                  </button>
                )}
                <button
                  className="link"
                  onClick={() => {
                    setAdding(false);
                    setEditing(d.id);
                  }}
                >
                  Bearbeiten
                </button>
                <button className="link danger" onClick={() => void remove(d)}>
                  Löschen
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
      {adding ? (
        <DocumentForm onDone={() => setAdding(false)} />
      ) : (
        <button onClick={() => setAdding(true)}>Dokument hinzufügen</button>
      )}
    </Section>
  );
}

function DocumentForm({ onDone, existing }: { onDone: () => void; existing?: DocumentRecord }) {
  const session = useSession();
  const state = useLedgerState();
  const [f, setF] = useState({
    type: existing?.type ?? "notice",
    title: existing?.title ?? "",
    issuer: existing?.issuer ?? "",
    date: existing?.date ?? "",
    deadline: existing?.deadline ?? "",
    validUntil: existing?.validUntil ?? "",
    notes: existing?.notes ?? "",
    done: existing?.done ?? false,
  });
  /** Files already attached that stay; unticking one removes it on save. */
  const [kept, setKept] = useState<string[]>(existing?.files ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const set =
    <K extends keyof typeof f>(k: K) =>
    (v: (typeof f)[K]) =>
      setF((s) => ({ ...s, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const ids: string[] = [...kept];
      for (const file of files) {
        const id = await session.ledger.addFile(await compressImage(file));
        if (!ids.includes(id)) ids.push(id);
      }
      // Keep the text shown when the document was saved, unless the Art changed.
      const typeLabel =
        existing && existing.type === f.type && existing.typeLabel
          ? existing.typeLabel
          : labelFor(state, "document_type", f.type);
      const doc: Partial<DocumentRecord> = { ...f, id: existing?.id, typeLabel, files: ids };
      if (!doc.id) delete doc.id;
      for (const k of ["issuer", "date", "deadline", "validUntil", "notes"] as const) {
        if (!doc[k]) delete doc[k];
      }
      await session.ledger.save("document", doc as unknown as Record<string, unknown>);
      onDone();
    } finally {
      setBusy(false);
    }
  }

  async function open(id: string) {
    const blob = await session.ledger.getFile(id);
    if (blob) window.open(URL.createObjectURL(blob), "_blank");
  }

  return (
    <form onSubmit={submit}>
      <OptionSelect
        label="Art"
        list="document_type"
        value={f.type}
        onChange={set("type")}
        stored={existing?.typeLabel}
      />
      <Text label="Bezeichnung" value={f.title} onChange={set("title")} required />
      <Text label="Von (Behörde, Gericht, Arzt …)" value={f.issuer} onChange={set("issuer")} />
      <Text label="Datum des Dokuments / gültig ab" type="date" value={f.date} onChange={set("date")} />
      <Text label="Frist (z. B. Einspruch, Antwort)" type="date" value={f.deadline} onChange={set("deadline")} />
      <Text label="Gültig bis" type="date" value={f.validUntil} onChange={set("validUntil")} />
      {existing && existing.files.length > 0 && (
        <fieldset>
          <legend>Angehängte Dateien (Haken entfernen zum Löschen)</legend>
          {existing.files.map((id, i) => (
            <div key={id} className="actions">
              <Check
                label={`Datei ${i + 1}`}
                checked={kept.includes(id)}
                onChange={(on) =>
                  setKept((k) =>
                    on ? existing.files.filter((x) => x === id || k.includes(x)) : k.filter((x) => x !== id),
                  )
                }
              />
              <button type="button" className="link" onClick={() => void open(id)}>
                ansehen
              </button>
            </div>
          ))}
        </fieldset>
      )}
      <label>
        {existing ? "Datei hinzufügen oder ersetzen (Foto oder PDF)" : "Datei (Foto oder PDF)"}
        <input
          type="file"
          accept="image/*,application/pdf"
          multiple
          onChange={(e) => setFiles([...(e.target.files ?? [])])}
        />
      </label>
      <Area label="Notiz" value={f.notes} onChange={set("notes")} />
      <Check label="Bereits erledigt" checked={f.done} onChange={set("done")} />
      <button type="submit" disabled={busy}>
        {existing ? "Änderung speichern" : "Dokument speichern"}
      </button>
      <button type="button" className="secondary" onClick={onDone}>
        Abbrechen
      </button>
    </form>
  );
}

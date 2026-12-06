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

  async function open(id: string) {
    const blob = await session.ledger.getFile(id);
    if (blob) window.open(URL.createObjectURL(blob), "_blank");
  }

  return (
    <Section title="Dokumente und Fristen">
      <ul className="recent">
        {docs.map((d) => (
          <li key={d.id} className={d.done ? "muted" : ""}>
            <div>
              <strong>{d.title}</strong> <span className="hint">· {labelFor(state, "document_type", d.type, d.typeLabel)}</span>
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
                <button className="link" onClick={() => void session.ledger.save("document", { ...d, done: !d.done })}>
                  {d.done ? "wieder offen" : "erledigt"}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {adding ? (
        <DocumentForm onDone={() => setAdding(false)} />
      ) : (
        <button onClick={() => setAdding(true)}>Dokument hinzufügen</button>
      )}
    </Section>
  );
}

function DocumentForm({ onDone }: { onDone: () => void }) {
  const session = useSession();
  const state = useLedgerState();
  const [f, setF] = useState({
    type: "notice",
    title: "",
    issuer: "",
    date: "",
    deadline: "",
    validUntil: "",
    notes: "",
    done: false,
  });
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
      const ids: string[] = [];
      for (const file of files) ids.push(await session.ledger.addFile(await compressImage(file)));
      const doc: Omit<DocumentRecord, "id"> = { ...f, typeLabel: labelFor(state, "document_type", f.type), files: ids };
      for (const k of ["issuer", "date", "deadline", "validUntil", "notes"] as const) {
        if (!doc[k]) delete doc[k];
      }
      await session.ledger.save("document", doc as unknown as Record<string, unknown>);
      onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <OptionSelect label="Art" list="document_type" value={f.type} onChange={set("type")} />
      <Text label="Bezeichnung" value={f.title} onChange={set("title")} required />
      <Text label="Von (Behörde, Gericht, Arzt …)" value={f.issuer} onChange={set("issuer")} />
      <Text label="Datum des Dokuments / gültig ab" type="date" value={f.date} onChange={set("date")} />
      <Text label="Frist (z. B. Einspruch, Antwort)" type="date" value={f.deadline} onChange={set("deadline")} />
      <Text label="Gültig bis" type="date" value={f.validUntil} onChange={set("validUntil")} />
      <label>
        Datei (Foto oder PDF)
        <input type="file" accept="image/*,application/pdf" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} />
      </label>
      <Area label="Notiz" value={f.notes} onChange={set("notes")} />
      <Check label="Bereits erledigt" checked={f.done} onChange={set("done")} />
      <button type="submit" disabled={busy}>
        Dokument speichern
      </button>
      <button type="button" className="secondary" onClick={onDone}>
        Abbrechen
      </button>
    </form>
  );
}

import { useEffect, useMemo, useState } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { entriesCsv, transactionsCsv, tripsCsv } from "../core/exportCsv";
import { DEFAULT_TEMPLATE, REPORT_TEMPLATE_ID, SECTION_SOURCES, generateReport } from "../core/report";
import type { State } from "../core/state";
import type { ReportDraft, ReportTemplate, TemplateSection } from "../core/types";
import { Section, Select } from "./Field";
import TaxSheetView from "./TaxSheetView";
import Claims from "./Claims";

function yearsWithData(state: State): number[] {
  const years = new Set<number>([new Date().getFullYear()]);
  for (const type of ["trip", "transaction", "entry"] as const) {
    for (const r of state[type].values()) {
      const d = (r.value as { date?: string } | null)?.date;
      if (d) years.add(Number(d.slice(0, 4)));
    }
  }
  return [...years].sort((a, b) => b - a);
}

export default function Reports() {
  const state = useLedgerState();
  const years = useMemo(() => yearsWithData(state), [state]);
  const [year, setYear] = useState(years[0]);
  const [view, setView] = useState<"report" | "template" | "tax" | "claims">("report");

  return (
    <div className="stack">
      <Select
        label="Jahr"
        value={String(year)}
        onChange={(v) => setYear(Number(v))}
        options={Object.fromEntries(years.map((y) => [String(y), String(y)]))}
      />
      <div className="row no-print">
        <button className={view === "report" ? "" : "secondary"} onClick={() => setView("report")}>
          Lebenssituationsbericht
        </button>
        <button className={view === "template" ? "" : "secondary"} onClick={() => setView("template")}>
          Vorlage
        </button>
        <button className={view === "tax" ? "" : "secondary"} onClick={() => setView("tax")}>
          Steuerblatt
        </button>
        <button className={view === "claims" ? "" : "secondary"} onClick={() => setView("claims")}>
          ÖGK
        </button>
      </div>
      {view === "report" && <ReportEditor year={year} />}
      {view === "template" && <TemplateEditor />}
      {view === "tax" && <TaxSheetView year={year} />}
      {view === "claims" && <Claims year={year} />}
      <Exports year={year} />
    </div>
  );
}

function useTemplate(): ReportTemplate {
  const state = useLedgerState();
  return (state.template.get(REPORT_TEMPLATE_ID)?.value as ReportTemplate | null) ?? DEFAULT_TEMPLATE;
}

function ReportEditor({ year }: { year: number }) {
  const session = useSession();
  const state = useLedgerState();
  const template = useTemplate();
  const draftId = `lsb-${year}`;
  const saved = state.report.get(draftId)?.value as ReportDraft | null | undefined;
  const generated = useMemo(() => generateReport(state, year, template), [state, year, template]);
  const sources = new Map(generated.sections.map((s) => [s.key, s.sources.length]));

  const fromGenerated = (): ReportDraft => ({
    id: draftId,
    year,
    title: generated.title,
    sections: generated.sections.map(({ key, title, text }) => ({ key, title, text })),
  });

  const [draft, setDraft] = useState<ReportDraft>(() => saved ?? fromGenerated());
  const [dirty, setDirty] = useState(false);

  // Switching the year, or a saved draft arriving by sync, reloads the editor.
  useEffect(() => {
    if (!dirty) setDraft(saved ?? fromGenerated());
  }, [year, saved, generated]);

  function edit(i: number, text: string) {
    setDirty(true);
    setDraft((d) => ({ ...d, sections: d.sections.map((s, j) => (j === i ? { ...s, text } : s)) }));
  }

  async function save() {
    await session.ledger.save("report", { ...draft });
    setDirty(false);
  }

  function regenerate() {
    if (saved && !confirm("Den gespeicherten Entwurf durch neu erzeugten Text ersetzen?")) return;
    setDraft(fromGenerated());
    setDirty(true);
  }

  return (
    <div className="report print-area">
      <p className="hint no-print">
        {saved ? "Gespeicherter Entwurf." : "Neu aus den Einträgen erzeugt, noch nicht gespeichert."} Text frei
        bearbeiten, dann speichern und drucken (im Druckdialog „Als PDF speichern“ wählen).
      </p>
      <h2 className="report-title">{draft.title}</h2>
      <p className="hint">Zeitraum: 01.01.{year} bis 31.12.{year}</p>
      {draft.sections.map((s, i) => (
        <div key={s.key} className={`report-section${s.text.trim() ? "" : " no-print"}`}>
          <h3>{s.title}</h3>
          <textarea
            className="no-print"
            value={s.text}
            onChange={(e) => edit(i, e.target.value)}
            rows={Math.max(3, s.text.split("\n").reduce((n, line) => n + Math.ceil((line.length + 1) / 38), 0) + 1)}
          />
          <div className="print-only report-text">{s.text}</div>
          {sources.get(s.key) ? (
            <p className="hint no-print">
              Grundlage: {sources.get(s.key)} {sources.get(s.key) === 1 ? "Eintrag" : "Einträge"}
            </p>
          ) : null}
        </div>
      ))}
      <div className="print-only report-sign">
        <p>Ort, Datum: ______________________</p>
        <p>Unterschrift: ______________________</p>
      </div>
      <div className="row no-print">
        <button onClick={() => void save()} disabled={!dirty && !!saved}>
          Entwurf speichern
        </button>
        <button className="secondary" onClick={() => window.print()}>
          Drucken / PDF
        </button>
      </div>
      <button className="link no-print" onClick={regenerate}>
        Neu aus den Einträgen erzeugen
      </button>
    </div>
  );
}

function TemplateEditor() {
  const session = useSession();
  const current = useTemplate();
  const [tpl, setTpl] = useState<ReportTemplate>(current);
  const [msg, setMsg] = useState("");

  function update(i: number, patch: Partial<TemplateSection>) {
    setTpl((t) => ({ ...t, sections: t.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  }

  function move(i: number, by: number) {
    setTpl((t) => {
      const s = [...t.sections];
      const j = i + by;
      if (j < 0 || j >= s.length) return t;
      [s[i], s[j]] = [s[j], s[i]];
      return { ...t, sections: s };
    });
  }

  async function save() {
    await session.ledger.save("template", { ...tpl, id: REPORT_TEMPLATE_ID });
    setMsg("Vorlage gespeichert.");
  }

  return (
    <div className="stack no-print">
      <p className="hint">
        Überschriften, Reihenfolge und Einleitungstexte so einstellen, wie das Gericht den Bericht erwartet.
        Platzhalter: {"{jahr}"}, {"{name}"}, {"{vertreter}"}.
      </p>
      <label>
        Titel
        <input value={tpl.title} onChange={(e) => setTpl({ ...tpl, title: e.target.value })} />
      </label>
      {tpl.sections.map((s, i) => (
        <Section key={s.key} title={`Abschnitt ${i + 1}`}>
          <label>
            Überschrift
            <input value={s.title} onChange={(e) => update(i, { title: e.target.value })} />
          </label>
          <Select
            label="Inhalt aus"
            value={s.source}
            onChange={(v) => update(i, { source: v as TemplateSection["source"] })}
            options={SECTION_SOURCES}
          />
          <label>
            Einleitungstext
            <textarea value={s.intro} onChange={(e) => update(i, { intro: e.target.value })} rows={2} />
          </label>
          <div className="row">
            <button type="button" className="secondary" onClick={() => move(i, -1)}>
              ↑
            </button>
            <button type="button" className="secondary" onClick={() => move(i, 1)}>
              ↓
            </button>
            <button
              type="button"
              className="link danger"
              onClick={() => setTpl((t) => ({ ...t, sections: t.sections.filter((_, j) => j !== i) }))}
            >
              Entfernen
            </button>
          </div>
        </Section>
      ))}
      <button
        type="button"
        className="secondary"
        onClick={() =>
          setTpl((t) => ({
            ...t,
            sections: [...t.sections, { key: `s${Date.now()}`, title: "Neuer Abschnitt", source: "text", intro: "" }],
          }))
        }
      >
        Abschnitt hinzufügen
      </button>
      {msg && <p className="ok">{msg}</p>}
      <div className="row">
        <button onClick={() => void save()}>Vorlage speichern</button>
        <button
          className="secondary"
          onClick={() => {
            if (confirm("Vorlage auf den Standard zurücksetzen?")) setTpl(DEFAULT_TEMPLATE);
          }}
        >
          Standard
        </button>
      </div>
    </div>
  );
}

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Exports({ year }: { year: number }) {
  const state = useLedgerState();
  return (
    <Section title={`Export ${year} (CSV für Excel)`}>
      <div className="stack no-print">
        <button className="secondary" onClick={() => download(`fahrten-${year}.csv`, tripsCsv(state, year))}>
          Fahrten
        </button>
        <button className="secondary" onClick={() => download(`ausgaben-${year}.csv`, transactionsCsv(state, year))}>
          Ausgaben und Einnahmen
        </button>
        <button
          className="secondary"
          onClick={() => download(`kontakte-angelegenheiten-${year}.csv`, entriesCsv(state, year))}
        >
          Kontakte, Termine und Angelegenheiten
        </button>
      </div>
    </Section>
  );
}

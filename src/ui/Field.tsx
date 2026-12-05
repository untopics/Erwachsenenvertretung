import type { ReactNode } from "react";
import type { Account, Person } from "../core/types";

export function Select(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Record<string, string>;
  required?: boolean;
  empty?: string;
}) {
  return (
    <label>
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(e.target.value)} required={props.required}>
        {props.empty !== undefined && <option value="">{props.empty}</option>}
        {Object.entries(props.options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Check(props: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  );
}

export function Text(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  type?: string;
  inputMode?: "decimal" | "numeric" | "text";
  pattern?: string;
  autoComplete?: string;
  placeholder?: string;
}) {
  return (
    <label>
      {props.label}
      <input
        type={props.type ?? "text"}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        required={props.required}
        inputMode={props.inputMode}
        pattern={props.pattern}
        autoComplete={props.autoComplete}
        placeholder={props.placeholder}
      />
    </label>
  );
}

export function Area(props: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <label>
      {props.label}
      <textarea value={props.value} onChange={(e) => props.onChange(e.target.value)} rows={props.rows ?? 2} />
    </label>
  );
}

export function Section(props: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2>{props.title}</h2>
      {props.children}
    </section>
  );
}

export function personOptions(persons: Person[], role?: Person["role"]): Record<string, string> {
  return Object.fromEntries(persons.filter((p) => !role || p.role === role).map((p) => [p.id, p.name]));
}

/** Account label plus whose money it is, so "paid by" is always visible. */
export function accountLabel(a: Account, persons: Person[]): string {
  const names = Object.fromEntries(persons.map((p) => [p.id, p.name]));
  return `${a.label} (${a.owners.map((id) => names[id] ?? "?").join(" + ")})`;
}

export function accountOptions(accounts: Account[], persons: Person[]): Record<string, string> {
  return Object.fromEntries(accounts.filter((a) => !a.archived).map((a) => [a.id, accountLabel(a, persons)]));
}

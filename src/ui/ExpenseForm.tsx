import { useState, type FormEvent } from "react";
import { useLedgerState, useSession } from "../app/hooks";
import { parseAmount, prepareFile, today } from "../app/format";
import { useFileViewer } from "./FileViewer";
import { accountText, labelFor, previousValues } from "../core/options";
import { live } from "../core/state";
import type { Transaction } from "../core/types";
import { Area, Check, Select, Text, accountOptions } from "./Field";
import { OptionSelect, usePresets, Suggest, pick } from "./Options";

export default function ExpenseForm({
  me,
  onSaved,
  existing,
  onCancel,
}: {
  me?: string;
  onSaved: () => void;
  existing?: Transaction;
  onCancel?: () => void;
}) {
  const session = useSession();
  const state = useLedgerState();
  const persons = live(state, "person");
  const accounts = live(state, "account");
  // Default to the signed-in parent's own account.
  const myAccount = accounts.find((a) => !a.archived && me && a.owners.length === 1 && a.owners[0] === me);
  const initial = () => ({
    direction: (existing?.direction ?? "out") as string,
    date: existing?.date ?? today(),
    amount: existing ? String(existing.amount).replace(".", ",") : "",
    account: existing?.account ?? "",
    category: existing?.category ?? "medication",
    payee: existing?.payee ?? "",
    reimbursable: existing?.reimbursable ?? false,
    notes: existing?.notes ?? "",
  });
  const [f, setF] = useState(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const payees = previousValues(
    live(state, "transaction")
      .filter((t) => t.direction === f.direction)
      .map((t) => t.payee),
  );
  const set =
    <K extends keyof ReturnType<typeof initial>>(k: K) =>
    (v: ReturnType<typeof initial>[K]) =>
      setF((s) => ({ ...s, [k]: v }));
  const account = f.account || myAccount?.id || "";

  const presets = usePresets({
    form: "money",
    onApply: (v) => setF((s) => ({ ...initial(), ...pick(v, s), date: s.date })),
    current: () => {
      const { date: _date, ...rest } = f;
      return { ...rest, account };
    },
    onClear: () => setF((s) => ({ ...initial(), date: s.date })),
  });

  const openFile = useFileViewer();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const amount = parseAmount(f.amount);
    if (!(amount > 0)) return setError("Betrag bitte als Zahl größer 0 angeben, z. B. 12,50.");
    if (!account) return setError("Bitte das Konto wählen, von dem bezahlt wurde.");
    const form = e.currentTarget;
    const list = f.direction === "in" ? "income_category" : "expense_category";
    const categoryLabel =
      existing && existing.category === f.category && existing.direction === f.direction && existing.categoryLabel
        ? existing.categoryLabel
        : labelFor(state, list, f.category);
    setBusy(true);
    try {
      const receipts: string[] = [...(existing?.receipts ?? [])];
      for (const file of files) {
        const { blob, name } = await prepareFile(file);
        const id = await session.ledger.addFile(blob, name);
        if (!receipts.includes(id)) receipts.push(id);
      }
      await session.ledger.save("transaction", {
        ...existing,
        ...f,
        reimbursable: f.direction === "out" && f.reimbursable,
        payee: f.payee.trim(),
        account,
        accountLabel: accountText(state, account),
        categoryLabel,
        amount,
        direction: f.direction,
        receipts,
      });
      setF(initial());
      setFiles([]);
      form.reset();
      setError("");
      presets.clear();
      onSaved();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {!existing && presets.top}
      <Select
        label="Art"
        value={f.direction}
        onChange={(v) => setF((s) => ({ ...s, direction: v, category: v === "in" ? "reimbursement" : "medication" }))}
        options={{ out: "Ausgabe", in: "Einnahme oder Erstattung" }}
      />
      <Text label="Datum" type="date" value={f.date} onChange={set("date")} required />
      <Text label="Betrag in €" inputMode="decimal" value={f.amount} onChange={set("amount")} required placeholder="0,00" />
      <Select
        label={f.direction === "in" ? "Eingegangen auf (Konto)" : "Bezahlt von (Konto)"}
        value={account}
        onChange={set("account")}
        options={accountOptions(accounts, persons)}
        empty="Bitte wählen"
        required
      />
      <OptionSelect
        key={f.direction}
        label="Kategorie"
        list={f.direction === "in" ? "income_category" : "expense_category"}
        value={f.category}
        onChange={set("category")}
        stored={existing?.categoryLabel}
        required
      />
      <Suggest label={f.direction === "in" ? "Von" : "Empfänger"} value={f.payee} onChange={set("payee")} suggestions={payees} />
      {existing && existing.receipts.length > 0 && (
        <div className="actions">
          <span className="hint">Angehängt:</span>
          {existing.receipts.map((id, i) => (
            <button key={id} type="button" className="link" onClick={() => openFile(id, "Beleg")}>
              Beleg {existing.receipts.length > 1 ? i + 1 : ""} ansehen
            </button>
          ))}
        </div>
      )}
      <label>
        {existing?.receipts.length ? `Weiteren Beleg anhängen (${existing.receipts.length} vorhanden)` : "Beleg (Foto oder PDF)"}
        <input
          type="file"
          accept="image/*,application/pdf"
          multiple
          onChange={(e) => setFiles([...(e.target.files ?? [])])}
        />
      </label>
      {f.direction === "out" && (
        <Check label="Kann erstattet werden (z. B. ÖGK)" checked={f.reimbursable} onChange={set("reimbursable")} />
      )}
      <Area label="Notiz" value={f.notes} onChange={set("notes")} />
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy}>
        {existing ? "Änderung speichern" : f.direction === "in" ? "Einnahme speichern" : "Ausgabe speichern"}
      </button>
      {onCancel && (
        <button type="button" className="secondary" onClick={onCancel}>
          Abbrechen
        </button>
      )}
      {!existing && presets.bottom}
    </form>
  );
}

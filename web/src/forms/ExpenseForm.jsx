import { useState } from "react";
import { compressImage, pb, today, toPbDate } from "../pb.js";
import { EXPENSE_CATEGORIES } from "../labels.js";
import { Check, Select, accountOptions } from "./Field.jsx";

export default function ExpenseForm({ lookups, me, onSaved }) {
  // Default to the first account that belongs to the signed-in parent.
  const myAccount = lookups.accounts.find((a) => me && a.owner.length === 1 && a.owner[0] === me.id);
  const initial = () => ({
    date: today(),
    amount: "",
    account: myAccount?.id || "",
    category: "medication",
    payee: "",
    reimbursable: false,
    notes: "",
  });
  const [f, setF] = useState(initial);
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = new FormData();
      for (const [k, v] of Object.entries(f)) data.append(k, v);
      data.set("date", toPbDate(f.date));
      data.set("amount", String(Number(String(f.amount).replace(",", "."))));
      data.set("direction", "out");
      for (const file of files) data.append("receipt", await compressImage(file));
      await pb.collection("transactions").create(data);
      setF(initial());
      setFiles([]);
      e.target.reset();
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label>
        Datum
        <input type="date" value={f.date} onChange={(e) => set("date")(e.target.value)} required />
      </label>
      <label>
        Betrag in €
        <input inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" value={f.amount} onChange={(e) => set("amount")(e.target.value)} required />
      </label>
      <Select
        label="Bezahlt von (Konto)"
        value={f.account}
        onChange={set("account")}
        options={accountOptions(lookups.accounts, lookups.persons)}
        empty="Bitte wählen"
        required
      />
      <Select label="Kategorie" value={f.category} onChange={set("category")} options={EXPENSE_CATEGORIES} required />
      <label>
        Empfänger
        <input value={f.payee} onChange={(e) => set("payee")(e.target.value)} />
      </label>
      <label>
        Beleg (Foto oder PDF)
        <input type="file" accept="image/*,application/pdf" capture="environment" multiple onChange={(e) => setFiles([...e.target.files])} />
      </label>
      <Check label="Kann erstattet werden (z. B. ÖGK)" checked={f.reimbursable} onChange={set("reimbursable")} />
      <label>
        Notiz
        <textarea value={f.notes} onChange={(e) => set("notes")(e.target.value)} rows={2} />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy}>
        Ausgabe speichern
      </button>
    </form>
  );
}

// Small form helpers shared by the capture forms.

export function Select({ label, value, onChange, options, required, empty }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} required={required}>
        {empty !== undefined && <option value="">{empty}</option>}
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Check({ label, checked, onChange }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function personOptions(persons, role) {
  return Object.fromEntries(persons.filter((p) => !role || p.role === role).map((p) => [p.id, p.name]));
}

// Account label plus whose money it is, so "paid by" is always visible.
export function accountOptions(accounts, persons) {
  const names = Object.fromEntries(persons.map((p) => [p.id, p.name]));
  return Object.fromEntries(
    accounts.map((a) => [a.id, `${a.label} (${a.owner.map((id) => names[id] || "?").join(" + ")})`]),
  );
}

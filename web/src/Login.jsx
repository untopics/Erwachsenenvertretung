import { useState } from "react";
import { pb } from "./pb.js";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await pb.collection("users").authWithPassword(email, password);
    } catch {
      setError("Anmeldung fehlgeschlagen. E-Mail und Passwort prüfen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app login">
      <h1>Erwachsenenvertretung</h1>
      <form onSubmit={submit}>
        <label>
          E-Mail
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Passwort
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy}>
          Anmelden
        </button>
      </form>
    </div>
  );
}

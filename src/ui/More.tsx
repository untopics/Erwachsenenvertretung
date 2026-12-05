import { useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { useDeviceSetting, useLedgerState, useSession, useSyncStatus } from "../app/hooks";
import { checkPin, saveConfig } from "../app/session";
import { S3Store } from "../core/objectStore";
import { ACCOUNT_KINDS, ROLES } from "../app/labels";
import { setupCode } from "../core/setup";
import { live } from "../core/state";
import type { Account, Person } from "../core/types";
import Documents from "./Documents";
import { Check, Section, Select, Text, accountLabel, personOptions } from "./Field";

export default function More() {
  return (
    <div className="stack">
      <SyncCard />
      <WhoAmI />
      <Documents />
      <People />
      <Accounts />
      <SetupQr />
      <ReplaceKey />
    </div>
  );
}

function SyncCard() {
  const session = useSession();
  const status = useSyncStatus();
  return (
    <Section title="Synchronisation">
      <p>
        {status.running
          ? "Synchronisiere…"
          : status.lastOk
            ? `Zuletzt: ${new Date(status.lastOk).toLocaleString("de-AT")}`
            : "Noch nicht synchronisiert."}
        {status.pending > 0 && ` · ${status.pending} noch nicht hochgeladen`}
      </p>
      {status.error && <p className="error">{status.error}</p>}
      {status.newerSchema && (
        <p className="error">Ein anderes Gerät hat eine neuere App-Version. Bitte die App neu laden.</p>
      )}
      <button onClick={() => void session.syncNow()} disabled={status.running}>
        Jetzt synchronisieren
      </button>
      <p className="hint">Gerät: {session.ledger.device}</p>
    </Section>
  );
}

function WhoAmI() {
  const persons = live(useLedgerState(), "person");
  const [me, setMe] = useDeviceSetting<string>("me");
  return (
    <Section title="Wer nutzt dieses Gerät?">
      <Select
        label="Ich bin"
        value={me ?? ""}
        onChange={setMe}
        options={personOptions(persons, "representative")}
        empty="—"
      />
      <p className="hint">Wird als Vorgabe für Fahrer, Konto und Kontakte verwendet.</p>
    </Section>
  );
}

function People() {
  const session = useSession();
  const persons = live(useLedgerState(), "person");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Person["role"]>("representative");
  const [error, setError] = useState("");

  async function add(e: FormEvent) {
    e.preventDefault();
    if (role === "represented" && persons.some((p) => p.role === "represented")) {
      return setError("Es gibt schon eine vertretene Person.");
    }
    setName("");
    setError("");
    await session.ledger.save("person", { name: name.trim(), role });
  }

  return (
    <Section title="Personen">
      <ul className="plain">
        {persons.map((p) => (
          <li key={p.id}>
            {p.name} <span className="hint">· {ROLES[p.role]}</span>
          </li>
        ))}
      </ul>
      <form onSubmit={add}>
        <Text label="Name" value={name} onChange={setName} required />
        <Select label="Rolle" value={role} onChange={(v) => setRole(v as Person["role"])} options={ROLES} />
        {error && <p className="error">{error}</p>}
        <button type="submit">Person hinzufügen</button>
      </form>
    </Section>
  );
}

function Accounts() {
  const session = useSession();
  const state = useLedgerState();
  const persons = live(state, "person");
  const accounts = live(state, "account");
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<Account["kind"]>("bank");
  const [owners, setOwners] = useState<string[]>([]);
  const [error, setError] = useState("");

  const represented = new Set(persons.filter((p) => p.role === "represented").map((p) => p.id));

  async function add(e: FormEvent) {
    e.preventDefault();
    if (owners.length === 0) return setError("Bitte mindestens einen Besitzer wählen.");
    // Keep the represented person's money apart from the parents' money.
    if (owners.some((o) => represented.has(o)) && owners.length > 1) {
      return setError("Ein Konto der vertretenen Person darf keinen weiteren Besitzer haben.");
    }
    setLabel("");
    setOwners([]);
    setError("");
    await session.ledger.save("account", { label: label.trim(), kind, owners });
  }

  async function archive(a: Account) {
    await session.ledger.save("account", { ...a, archived: !a.archived });
  }

  return (
    <Section title="Konten (wessen Geld?)">
      <ul className="plain">
        {accounts.map((a) => (
          <li key={a.id} className={a.archived ? "muted" : ""}>
            {accountLabel(a, persons)} <span className="hint">· {ACCOUNT_KINDS[a.kind]}</span>{" "}
            <button className="link" onClick={() => archive(a)}>
              {a.archived ? "reaktivieren" : "archivieren"}
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add}>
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
        <button type="submit">Konto hinzufügen</button>
      </form>
    </Section>
  );
}

function SetupQr() {
  const session = useSession();
  const [pin, setPin] = useState("");
  const [qr, setQr] = useState<{ svg: string; code: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function show(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!(await checkPin(pin))) throw new Error("PIN falsch.");
      const code = await setupCode(session.ledger.config, pin);
      const svg = await QRCode.toString(code, { type: "svg", errorCorrectionLevel: "M", margin: 2 });
      setQr({ svg, code });
      setPin("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Setup-QR für weitere Geräte">
      {!qr ? (
        <form onSubmit={show}>
          <p className="hint">
            Der QR-Code enthält den Zugang zum Bucket und den Datenschlüssel, verschlüsselt mit der PIN. Ausdrucken
            und bei den Gerichtsunterlagen aufbewahren; die PIN getrennt davon.
          </p>
          <Text label="PIN" type="password" inputMode="numeric" value={pin} onChange={setPin} required autoComplete="off" />
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={busy}>
            {busy ? "Erzeuge…" : "Setup-QR anzeigen"}
          </button>
        </form>
      ) : (
        <div className="print-area">
          <h3 className="print-only">Erwachsenenvertretung – Setup-QR</h3>
          <div className="qr" dangerouslySetInnerHTML={{ __html: qr.svg }} />
          <p className="print-only">
            Neues Gerät: App öffnen → „Mit Setup-QR beitreten“ → scannen → PIN eingeben. Erstellt am{" "}
            {new Date().toLocaleDateString("de-AT")}.
          </p>
          <details className="no-print">
            <summary>Code als Text</summary>
            <code className="wrap">{qr.code}</code>
          </details>
          <div className="row no-print">
            <button onClick={() => window.print()}>Drucken</button>
            <button className="secondary" onClick={() => setQr(null)}>
              Ausblenden
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}

// After a lost device: the old access key is revoked in AWS and every
// remaining device gets the new one here (or scans the new setup QR).
function ReplaceKey() {
  const session = useSession();
  const [f, setF] = useState({ accessKeyId: "", secretAccessKey: "", pin: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v.trim() }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      if (!(await checkPin(f.pin))) throw new Error("PIN falsch.");
      const cfg = { ...session.ledger.config, accessKeyId: f.accessKeyId, secretAccessKey: f.secretAccessKey };
      await new S3Store(cfg).list("events/");
      await saveConfig(cfg, f.pin);
      location.reload();
    } catch (err) {
      setMsg(err instanceof TypeError ? "Keine Verbindung mit dem neuen Schlüssel." : err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Zugangsschlüssel ersetzen">
      <details>
        <summary>Nach Verlust eines Geräts</summary>
        <form onSubmit={submit}>
          <p className="hint">
            Alten Access Key in AWS deaktivieren, neuen anlegen und hier auf jedem verbliebenen Gerät eintragen.
            Danach einen neuen Setup-QR drucken.
          </p>
          <Text label="Neue Access Key ID" value={f.accessKeyId} onChange={set("accessKeyId")} required autoComplete="off" />
          <Text label="Neuer Secret Access Key" type="password" value={f.secretAccessKey} onChange={set("secretAccessKey")} required autoComplete="off" />
          <Text label="PIN" type="password" inputMode="numeric" value={f.pin} onChange={set("pin")} required autoComplete="off" />
          {msg && <p className="error">{msg}</p>}
          <button type="submit" disabled={busy}>
            Schlüssel ersetzen
          </button>
        </form>
      </details>
    </Section>
  );
}

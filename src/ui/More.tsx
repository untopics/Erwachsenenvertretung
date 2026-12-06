import { useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { useDeviceSetting, useLedgerState, useSession, useSyncStatus } from "../app/hooks";
import { checkPin, saveConfig } from "../app/session";
import { S3Store } from "../core/objectStore";
import { setupCode } from "../core/setup";
import { live } from "../core/state";
import Config from "./Config";
import Documents from "./Documents";
import { Section, Select, Text, personOptions } from "./Field";

type View = "docs" | "config" | "setup";

export default function More() {
  const [view, setView] = useState<View>("docs");
  const views: [View, string][] = [
    ["docs", "Dokumente"],
    ["config", "Konfig"],
    ["setup", "Setup"],
  ];
  return (
    <div className="stack">
      <div className="row no-print">
        {views.map(([k, label]) => (
          <button key={k} className={view === k ? "" : "secondary"} onClick={() => setView(k)}>
            {label}
          </button>
        ))}
      </div>
      {view === "docs" && <Documents />}
      {view === "config" && <Config />}
      {view === "setup" && (
        <>
          <SyncCard />
          <WhoAmI />
          <SetupQr />
          <ReplaceKey />
        </>
      )}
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

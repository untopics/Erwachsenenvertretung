import { useEffect, useRef, useState, type FormEvent } from "react";
import { saveConfig } from "../app/session";
import { S3Store } from "../core/objectStore";
import { newHousehold, readSetupCode, validatePin, type HouseholdConfig } from "../core/setup";
import { Text } from "./Field";

// First start: create a household (first device) or join one by setup QR.
export default function Setup({ onDone }: { onDone: (cfg: HouseholdConfig) => void }) {
  const [mode, setMode] = useState<"choose" | "create" | "join">("choose");

  return (
    <div className="app">
      <h1>Erwachsenenvertretung</h1>
      {mode === "choose" && (
        <div className="stack">
          <p>Dieses Gerät ist noch nicht eingerichtet.</p>
          <button onClick={() => setMode("join")}>Mit Setup-QR beitreten</button>
          <button className="secondary" onClick={() => setMode("create")}>
            Neuen Haushalt anlegen (nur beim ersten Gerät)
          </button>
        </div>
      )}
      {mode === "create" && <Create onDone={onDone} onBack={() => setMode("choose")} />}
      {mode === "join" && <Join onDone={onDone} onBack={() => setMode("choose")} />}
    </div>
  );
}

function Create({ onDone, onBack }: { onDone: (cfg: HouseholdConfig) => void; onBack: () => void }) {
  const [f, setF] = useState({
    bucket: "",
    region: "eu-central-1",
    accessKeyId: "",
    secretAccessKey: "",
    endpoint: "",
    pin: "",
    pin2: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v.trim() }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const pinError = validatePin(f.pin);
    if (pinError) return setError(pinError);
    if (f.pin !== f.pin2) return setError("Die PINs stimmen nicht überein.");
    setBusy(true);
    setError("");
    try {
      const s3 = {
        bucket: f.bucket,
        region: f.region,
        accessKeyId: f.accessKeyId,
        secretAccessKey: f.secretAccessKey,
        ...(f.endpoint ? { endpoint: f.endpoint } : {}),
      };
      const existing = await new S3Store(s3).list("events/");
      if (existing.length > 0) {
        throw new Error("Im Bucket liegen schon Daten. Bitte mit dem Setup-QR beitreten statt neu anzulegen.");
      }
      const cfg = newHousehold(s3);
      await saveConfig(cfg, f.pin);
      onDone(cfg);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Keine Verbindung zum Bucket. Bucket-Name, Region und CORS-Einstellung prüfen."
          : err instanceof Error
            ? err.message
            : String(err),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="hint">
        Die Zugangsdaten kommen aus der AWS-Einrichtung (siehe Anleitung im Repository). Danach erzeugt die App
        den Datenschlüssel. Die PIN schützt den Setup-QR für weitere Geräte und wird nicht gespeichert.
      </p>
      <Text label="S3-Bucket" value={f.bucket} onChange={set("bucket")} required />
      <Text label="Region" value={f.region} onChange={set("region")} required />
      <Text label="Access Key ID" value={f.accessKeyId} onChange={set("accessKeyId")} required autoComplete="off" />
      <Text label="Secret Access Key" type="password" value={f.secretAccessKey} onChange={set("secretAccessKey")} required autoComplete="off" />
      <details>
        <summary>Erweitert</summary>
        <Text label="S3-Endpunkt (nur für Tests, sonst leer)" value={f.endpoint} onChange={set("endpoint")} />
      </details>
      <Text label="PIN (mindestens 6 Ziffern)" type="password" inputMode="numeric" value={f.pin} onChange={set("pin")} required autoComplete="new-password" />
      <Text label="PIN wiederholen" type="password" inputMode="numeric" value={f.pin2} onChange={set("pin2")} required autoComplete="new-password" />
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy}>
        {busy ? "Prüfe Verbindung…" : "Haushalt anlegen"}
      </button>
      <button type="button" className="link" onClick={onBack}>
        Zurück
      </button>
    </form>
  );
}

function Join({ onDone, onBack }: { onDone: (cfg: HouseholdConfig) => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const cfg = await readSetupCode(code, pin);
      await new S3Store(cfg).list("events/");
      await saveConfig(cfg, pin);
      onDone(cfg);
    } catch (err) {
      setError(err instanceof TypeError ? "Keine Verbindung zum Bucket." : err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="hint">
        Auf einem eingerichteten Gerät unter „Mehr → Setup-QR anzeigen“ den Code öffnen oder den gedruckten Code
        verwenden.
      </p>
      {scanning ? (
        <Scanner
          onResult={(text) => {
            setCode(text);
            setScanning(false);
          }}
          onError={(msg) => {
            setError(msg);
            setScanning(false);
          }}
        />
      ) : (
        <button type="button" onClick={() => setScanning(true)}>
          QR-Code scannen
        </button>
      )}
      <label>
        Setup-Code (falls kein Scan möglich: Text einfügen)
        <textarea value={code} onChange={(e) => setCode(e.target.value.trim())} rows={3} required />
      </label>
      <Text label="PIN" type="password" inputMode="numeric" value={pin} onChange={setPin} required autoComplete="off" />
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy || !code}>
        {busy ? "Prüfe…" : "Beitreten"}
      </button>
      <button type="button" className="link" onClick={onBack}>
        Zurück
      </button>
    </form>
  );
}

function Scanner({ onResult, onError }: { onResult: (text: string) => void; onError: (msg: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onResult, onError });
  cb.current = { onResult, onError };
  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    void import("qr-scanner").then(async ({ default: QrScanner }) => {
      if (cancelled || !video.current) return;
      const scanner = new QrScanner(video.current, (r) => cb.current.onResult(r.data), {
        preferredCamera: "environment",
        highlightScanRegion: true,
      });
      stop = () => scanner.destroy();
      try {
        await scanner.start();
      } catch {
        cb.current.onError("Kamera nicht verfügbar. Bitte den Code als Text einfügen.");
      }
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);
  return <video ref={video} className="scanner" muted playsInline />;
}

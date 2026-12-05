import { useEffect, useState } from "react";
import { SessionContext, useDeviceSetting, useLedgerState, useSyncStatus } from "./app/hooks";
import { Session, loadConfig } from "./app/session";
import type { HouseholdConfig } from "./core/setup";
import { live } from "./core/state";
import EntryForm from "./ui/EntryForm";
import ExpenseForm from "./ui/ExpenseForm";
import More from "./ui/More";
import Recent from "./ui/Recent";
import Setup from "./ui/Setup";
import TripForm from "./ui/TripForm";
import UpdatePrompt from "./ui/UpdatePrompt";

const TABS = [
  { id: "trip", label: "Fahrt" },
  { id: "expense", label: "Ausgabe" },
  { id: "entry", label: "Kontakt" },
  { id: "recent", label: "Verlauf" },
  { id: "more", label: "Mehr" },
] as const;

type Tab = (typeof TABS)[number]["id"];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [error, setError] = useState("");

  async function open(cfg: HouseholdConfig) {
    setSession(await Session.start(cfg));
    setNeedsSetup(false);
  }

  useEffect(() => {
    void navigator.storage?.persist?.();
    loadConfig()
      .then((cfg) => (cfg ? open(cfg) : setNeedsSetup(true)))
      .catch((e) => setError(String(e)));
  }, []);

  if (error) return <p className="error app">{error}</p>;
  if (needsSetup) return <Setup onDone={(cfg) => void open(cfg)} />;
  if (!session) return <p className="app">Lade…</p>;
  return (
    <SessionContext.Provider value={session}>
      <Main />
      <UpdatePrompt />
    </SessionContext.Provider>
  );
}

function Main() {
  const [tab, setTab] = useState<Tab>("trip");
  const [saved, setSaved] = useState(false);
  const [me] = useDeviceSetting<string>("me");
  const state = useLedgerState();
  const status = useSyncStatus();
  const hasPeople = live(state, "person").length > 0;

  function onSaved() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="app">
      <header>
        <h1>Erwachsenenvertretung</h1>
        <span className={`sync ${status.error ? "bad" : status.pending ? "wait" : "ok"}`} title={status.error ?? ""}>
          {status.running ? "⟳" : status.error ? "offline" : status.pending ? `${status.pending} offen` : "✓"}
        </span>
      </header>
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <main>
        {saved && <p className="ok">Gespeichert.</p>}
        {!hasPeople && tab !== "more" && (
          <p className="hint">
            Noch keine Personen angelegt. Bitte unter „Mehr“ zuerst die Tochter, beide Elternteile und die Konten
            eintragen.
          </p>
        )}
        {tab === "trip" && <TripForm me={me} onSaved={onSaved} />}
        {tab === "expense" && <ExpenseForm me={me} onSaved={onSaved} />}
        {tab === "entry" && <EntryForm me={me} onSaved={onSaved} />}
        {tab === "recent" && <Recent />}
        {tab === "more" && <More />}
      </main>
    </div>
  );
}

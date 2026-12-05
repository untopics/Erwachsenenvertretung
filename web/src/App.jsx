import { useEffect, useState } from "react";
import { pb } from "./pb.js";
import Login from "./Login.jsx";
import TripForm from "./forms/TripForm.jsx";
import ExpenseForm from "./forms/ExpenseForm.jsx";
import EventForm from "./forms/EventForm.jsx";
import Recent from "./Recent.jsx";

const TABS = [
  { id: "trip", label: "Fahrt" },
  { id: "expense", label: "Ausgabe" },
  { id: "event", label: "Kontakt / Sache" },
  { id: "recent", label: "Zuletzt" },
];

export default function App() {
  const [user, setUser] = useState(pb.authStore.record);

  useEffect(() => pb.authStore.onChange((_, record) => setUser(record)), []);

  if (!user) return <Login />;
  return <Main user={user} />;
}

function Main({ user }) {
  const [tab, setTab] = useState("trip");
  const [lookups, setLookups] = useState(null);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState(0);
  const [showSaved, setShowSaved] = useState(false);

  useEffect(() => {
    Promise.all([
      pb.collection("persons").getFullList({ sort: "name" }),
      pb.collection("accounts").getFullList({ sort: "label", filter: "archived = false" }),
    ])
      .then(([persons, accounts]) => setLookups({ persons, accounts }))
      .catch((e) => setError(e.message));
  }, []);

  const me = lookups?.persons.find((p) => p.user === user.id);

  function onSaved() {
    setSavedAt(Date.now());
    setShowSaved(true);
    setTimeout(() => setShowSaved(false), 3000);
  }

  return (
    <div className="app">
      <header>
        <h1>Erwachsenenvertretung</h1>
        <button className="link" onClick={() => pb.authStore.clear()}>
          Abmelden
        </button>
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main>
        {error && <p className="error">{error}</p>}
        {showSaved && <p className="ok">Gespeichert.</p>}
        {!lookups && !error && <p>Lade…</p>}
        {lookups && lookups.persons.length === 0 && (
          <p className="hint">
            Es sind noch keine Personen angelegt. Bitte zuerst im PocketBase-Dashboard
            (/_/) die Tochter und beide Elternteile unter „persons“ und die Konten unter
            „accounts“ anlegen.
          </p>
        )}
        {lookups && tab === "trip" && <TripForm lookups={lookups} me={me} onSaved={onSaved} />}
        {lookups && tab === "expense" && <ExpenseForm lookups={lookups} me={me} onSaved={onSaved} />}
        {lookups && tab === "event" && <EventForm lookups={lookups} me={me} onSaved={onSaved} />}
        {lookups && tab === "recent" && <Recent key={savedAt} lookups={lookups} />}
      </main>
    </div>
  );
}

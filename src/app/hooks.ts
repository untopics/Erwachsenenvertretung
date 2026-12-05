import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { State } from "../core/state";
import { emptyState } from "../core/state";
import { db, type Session } from "./session";

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("No session");
  return s;
}

/** The current state, rebuilt whenever the log changes. */
export function useLedgerState(): State {
  const session = useSession();
  const [state, setState] = useState<State>(emptyState);
  useEffect(() => {
    let alive = true;
    const load = () => void session.ledger.state().then((s) => alive && setState(s));
    load();
    const off = session.ledger.subscribe(load);
    return () => {
      alive = false;
      off();
    };
  }, [session]);
  return state;
}

export function useSyncStatus() {
  const session = useSession();
  return useSyncExternalStore(
    (cb) => session.onStatus(cb),
    () => session.status,
  );
}

const settingListeners = new Map<string, Set<(v: unknown) => void>>();

/** A device-local setting (not synced), such as "who am I". Shared by all components. */
export function useDeviceSetting<T>(key: string): [T | undefined, (v: T) => void] {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    let alive = true;
    void db.getMeta<T>(key).then((v) => alive && setValue(v));
    const listener = (v: unknown) => setValue(v as T);
    let set = settingListeners.get(key);
    if (!set) settingListeners.set(key, (set = new Set()));
    set.add(listener);
    return () => {
      alive = false;
      set.delete(listener);
    };
  }, [key]);
  return [
    value,
    (v: T) => {
      void db.setMeta(key, v);
      for (const l of settingListeners.get(key) ?? []) l(v);
    },
  ];
}

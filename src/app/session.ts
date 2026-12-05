// App session: the opened ledger plus automatic sync.
//
// Sync runs on app start, shortly after each save, when the device comes
// back online, when the app returns to the foreground, and on demand.

import { LocalDb } from "../core/db";
import { Ledger, type SyncResult } from "../core/ledger";
import { S3Store } from "../core/objectStore";
import { openWithPin, sealWithPin } from "../core/crypto";
import type { HouseholdConfig } from "../core/setup";

export const db = new LocalDb();

export interface SyncStatus {
  running: boolean;
  lastOk: string | null;
  error: string | null;
  pending: number;
  newerSchema: boolean;
}

export async function loadConfig(): Promise<HouseholdConfig | undefined> {
  return db.getMeta<HouseholdConfig>("config");
}

/** Stores the configuration and a PIN check; the PIN itself is never stored. */
export async function saveConfig(config: HouseholdConfig, pin: string): Promise<void> {
  await db.setMeta("config", config);
  await db.setMeta("pinCheck", await sealWithPin("ok", pin));
}

export async function checkPin(pin: string): Promise<boolean> {
  const sealed = await db.getMeta<string>("pinCheck");
  if (!sealed) return false;
  try {
    return (await openWithPin(sealed, pin)) === "ok";
  } catch {
    return false;
  }
}

export class Session {
  status: SyncStatus = { running: false, lastOk: null, error: null, pending: 0, newerSchema: false };
  private statusListeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  private constructor(readonly ledger: Ledger) {}

  static async start(config: HouseholdConfig): Promise<Session> {
    const ledger = await Ledger.open(db, config, new S3Store(config));
    const session = new Session(ledger);
    session.status.lastOk = (await db.getMeta<string>("lastSync")) ?? null;
    ledger.subscribe(() => session.scheduleSync());
    window.addEventListener("online", () => void session.syncNow());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void session.syncNow();
    });
    void session.syncNow();
    return session;
  }

  onStatus(listener: () => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  private setStatus(patch: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...patch };
    for (const l of this.statusListeners) l();
  }

  /** Sync a moment after a change, so several quick saves go in one batch. */
  scheduleSync(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.syncNow(), 1500);
    void this.ledger.pendingCount().then((pending) => this.setStatus({ pending }));
  }

  async syncNow(): Promise<SyncResult | null> {
    if (!navigator.onLine) {
      this.setStatus({ error: "Offline. Wird synchronisiert, sobald wieder Netz da ist." });
      return null;
    }
    this.setStatus({ running: true });
    try {
      const result = await this.ledger.sync();
      this.setStatus({
        running: false,
        error: null,
        lastOk: new Date().toISOString(),
        pending: await this.ledger.pendingCount(),
        newerSchema: result.newerSchema > 0,
      });
      return result;
    } catch (e) {
      this.setStatus({
        running: false,
        error: e instanceof Error ? e.message : String(e),
        pending: await this.ledger.pendingCount(),
      });
      return null;
    }
  }
}

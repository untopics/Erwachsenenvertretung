// The ledger: local event log, encryption and sync with the object store.
//
// S3 layout (names reveal no content):
//   events/<device-id>/<sequence>   one encrypted batch of events, written once
//   files/<keyed-hash>              one encrypted receipt or document, written once

import { decrypt, encrypt, fileId, importDataKey, importNamingKey } from "./crypto";
import type { LocalDb } from "./db";
import { fromUtf8, randomId, utf8, concat } from "./encoding";
import { receive, tick, type ClockState } from "./hlc";
import type { ObjectStore } from "./objectStore";
import type { HouseholdConfig } from "./setup";
import { buildState, type State } from "./state";
import { SCHEMA_VERSION, type LogEvent, type RecordType, type StoredEvent } from "./types";

interface Batch {
  v: 1;
  device: string;
  events: LogEvent[];
}

export interface SyncResult {
  downloaded: number;
  uploaded: number;
  files: number;
  /** Batches written by a newer app version; update the app to apply them. */
  newerSchema: number;
}

export function batchKey(device: string, seq: number): string {
  return `events/${device}/${String(seq).padStart(10, "0")}`;
}

export function fileKey(id: string): string {
  return `files/${id}`;
}

export interface FileInfo {
  blob: Blob;
  mime: string;
  name: string;
}

/** Header stored in front of the file bytes: the MIME type, plus the original name as a parameter. */
export function fileHeader(mime: string, name?: string): string {
  return name ? `${mime}; name=${encodeURIComponent(name)}` : mime;
}

export function parseFileHeader(header: string): { mime: string; name?: string } {
  const i = header.indexOf("; name=");
  if (i < 0) return { mime: header };
  let name: string | undefined;
  try {
    name = decodeURIComponent(header.slice(i + 7));
  } catch {
    name = undefined;
  }
  return { mime: header.slice(0, i), name };
}

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/webp": "webp",
  "image/gif": "gif",
  "text/plain": "txt",
};

/** A name for files saved before names were kept. */
export function fallbackFileName(mime: string, base = "Datei"): string {
  const ext = EXTENSIONS[mime];
  return ext ? `${base}.${ext}` : base;
}

/** The real type from the first bytes, for the common formats; null if unknown. */
export function sniffMime(head: Uint8Array): string | null {
  const at = (offset: number, text: string) =>
    [...text].every((ch, i) => head[offset + i] === ch.charCodeAt(0));
  if (at(0, "%PDF")) return "application/pdf";
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (head[0] === 0x89 && at(1, "PNG")) return "image/png";
  if (at(0, "GIF8")) return "image/gif";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (at(4, "ftyp") && ["heic", "heix", "heim", "heis", "mif1", "msf1"].some((b) => at(8, b))) return "image/heic";
  return null;
}

/** Make sure the name ends with an extension that fits a known type, so the computer can open it. */
export function fitName(name: string, mime: string): string {
  const ext = EXTENSIONS[mime];
  if (!ext) return name;
  const current = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  if (current === ext || (ext === "jpg" && current === "jpeg") || (ext === "heic" && current === "heif")) return name;
  return `${name}.${ext}`;
}

/**
 * Settle type and name of a stored file. Older app versions could store the
 * whole header ("application/pdf; name=…") as type, or no type at all; the
 * bytes decide for the common formats.
 */
export async function describeFile(blob: Blob, storedMime: string, storedName?: string): Promise<FileInfo> {
  const parsed = parseFileHeader(storedMime || "");
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const mime = sniffMime(head) ?? (parsed.mime.trim() || "application/octet-stream");
  const name = fitName(storedName || parsed.name || fallbackFileName(mime), mime);
  const typed = blob.type === mime ? blob : blob.slice(0, blob.size, mime);
  return { blob: typed, mime, name };
}

export class Ledger {
  private stateCache: State | null = null;
  private generation = 0;
  private listeners = new Set<() => void>();
  private syncing: Promise<SyncResult> | null = null;

  private constructor(
    readonly db: LocalDb,
    readonly config: HouseholdConfig,
    readonly device: string,
    private store: ObjectStore,
    private dataKey: CryptoKey,
    private namingKey: CryptoKey,
    private now: () => number,
  ) {}

  static async open(
    db: LocalDb,
    config: HouseholdConfig,
    store: ObjectStore,
    now: () => number = Date.now,
  ): Promise<Ledger> {
    let device = await db.getMeta<string>("device");
    if (!device) {
      device = randomId(6);
      await db.setMeta("device", device);
    }
    const [dataKey, namingKey] = await Promise.all([
      importDataKey(config.dataKey),
      importNamingKey(config.dataKey),
    ]);
    return new Ledger(db, config, device, store, dataKey, namingKey, now);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(): void {
    this.generation += 1;
    this.stateCache = null;
    for (const l of this.listeners) l();
  }

  async state(): Promise<State> {
    // Rebuild until no change happened while reading, so a slow read can
    // never put an outdated state into the cache.
    while (!this.stateCache) {
      const generation = this.generation;
      const built = buildState(await this.db.events.toArray());
      if (generation === this.generation) this.stateCache = built;
      else continue;
    }
    return this.stateCache;
  }

  private async nextTs(): Promise<string> {
    const clock = (await this.db.getMeta<ClockState>("clock")) ?? { wall: 0, counter: 0 };
    const next = tick(clock, this.now(), this.device);
    await this.db.setMeta("clock", next.state);
    return next.ts;
  }

  private async append(
    type: RecordType,
    recordId: string,
    op: LogEvent["op"],
    payload: Record<string, unknown> | null,
  ): Promise<LogEvent> {
    const current = (await this.state())[type].get(recordId);
    const event: StoredEvent = {
      id: randomId(),
      device: this.device,
      ts: await this.nextTs(),
      type,
      recordId,
      op,
      payload,
      prev: current?.head.id ?? null,
      schema: SCHEMA_VERSION,
      batch: "",
    };
    await this.db.events.add(event);
    this.changed();
    return event;
  }

  /** Create (no id) or replace a record. Returns the record id. */
  async save(type: RecordType, value: { id?: string } & Record<string, unknown>): Promise<string> {
    const { id, ...payload } = value;
    const recordId = id || randomId();
    const exists = (await this.state())[type].has(recordId);
    await this.append(type, recordId, exists ? "update" : "create", payload);
    return recordId;
  }

  async remove(type: RecordType, recordId: string): Promise<void> {
    await this.append(type, recordId, "delete", null);
  }

  /** Make an older or conflicting version current again (as a new event). */
  async restore(event: LogEvent): Promise<void> {
    if (!event.payload) throw new Error("Eine Löschung kann nicht wiederhergestellt werden.");
    await this.append(event.type, event.recordId, "update", event.payload);
  }

  async addFile(blob: Blob, name?: string): Promise<string> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const id = await fileId(this.namingKey, bytes);
    const known = await this.db.files.get(id);
    if (!known) {
      await this.db.files.put({ id, blob, mime: blob.type || "application/octet-stream", name, uploaded: false });
    } else if (name && !known.name) {
      await this.db.files.update(id, { name });
    }
    return id;
  }

  /** A file from the device, or downloaded and decrypted from S3. */
  async getFile(id: string): Promise<Blob | null> {
    return (await this.getFileInfo(id))?.blob ?? null;
  }

  /** Like getFile, with MIME type and a file name for downloads. */
  async getFileInfo(id: string): Promise<FileInfo | null> {
    const local = await this.db.files.get(id);
    if (local) {
      try {
        // A stored blob can be empty or unreadable (seen with browser storage
        // bugs); then load it again from S3 if it was uploaded.
        if (local.blob.size > 0) {
          const info = await describeFile(local.blob, local.mime, local.name);
          if (info.mime !== local.mime || info.name !== local.name) {
            await this.db.files.update(id, { mime: info.mime, name: info.name });
          }
          return info;
        }
      } catch {
        // fall through to S3
      }
      if (!local.uploaded) return null;
    }
    const key = fileKey(id);
    const data = await this.store.get(key);
    if (!data) return null;
    const plain = await decrypt(this.dataKey, data, key);
    const sep = plain.indexOf(0);
    const header = parseFileHeader(fromUtf8(plain.slice(0, sep)));
    const info = await describeFile(new Blob([plain.slice(sep + 1)]), header.mime, header.name);
    // Store bytes as a fresh blob with the settled type.
    const blob = new Blob([plain.slice(sep + 1)], { type: info.mime });
    await this.db.files.put({ id, blob, mime: info.mime, name: info.name, uploaded: true });
    return { ...info, blob };
  }

  async pendingCount(): Promise<number> {
    const [events, files] = await Promise.all([
      this.db.events.where("batch").equals("").count(),
      this.db.files.filter((f) => !f.uploaded).count(),
    ]);
    return events + files;
  }

  /** Download new batches, then upload this device's pending changes. */
  sync(): Promise<SyncResult> {
    if (!this.syncing) {
      this.syncing = this.runSync().finally(() => {
        this.syncing = null;
      });
    }
    return this.syncing;
  }

  private async runSync(): Promise<SyncResult> {
    const result: SyncResult = { downloaded: 0, uploaded: 0, files: 0, newerSchema: 0 };

    // 1. Download batches not seen yet.
    const keys = await this.store.list("events/");
    const seen = new Set(await this.db.batches.toCollection().primaryKeys());
    let maxTs = "";
    for (const key of keys) {
      if (seen.has(key)) continue;
      const device = key.split("/")[1];
      const data = await this.store.get(key);
      if (!data) continue;
      const batch = JSON.parse(fromUtf8(await decrypt(this.dataKey, data, key))) as Batch;
      if (batch.device !== device || batch.events.some((e) => e.device !== device)) {
        throw new Error(`Batch ${key} passt nicht zu seinem Gerät.`);
      }
      if (batch.events.some((e) => e.schema > SCHEMA_VERSION)) {
        result.newerSchema += 1;
        continue;
      }
      await this.db.transaction("rw", this.db.events, this.db.batches, async () => {
        const ids = batch.events.map((e) => e.id);
        const existing = new Set((await this.db.events.bulkGet(ids)).filter(Boolean).map((e) => e!.id));
        await this.db.events.bulkAdd(
          batch.events.filter((e) => !existing.has(e.id)).map((e) => ({ ...e, batch: key })),
        );
        await this.db.batches.add({ key });
      });
      for (const e of batch.events) if (e.ts > maxTs) maxTs = e.ts;
      result.downloaded += 1;
    }
    if (maxTs) {
      const clock = (await this.db.getMeta<ClockState>("clock")) ?? { wall: 0, counter: 0 };
      await this.db.setMeta("clock", receive(clock, maxTs, this.now()));
    }
    if (result.downloaded) this.changed();

    // 2. Upload files first, so a batch never points to a missing file.
    const pendingFiles = await this.db.files.filter((f) => !f.uploaded).toArray();
    for (const f of pendingFiles) {
      const key = fileKey(f.id);
      const body = concat(utf8(fileHeader(f.mime, f.name)), new Uint8Array([0]), new Uint8Array(await f.blob.arrayBuffer()));
      await this.store.putIfAbsent(key, await encrypt(this.dataKey, body, key));
      await this.db.files.update(f.id, { uploaded: true });
      result.files += 1;
    }

    // 3. Upload this device's pending events as one batch.
    const pending = await this.db.events.where("batch").equals("").sortBy("ts");
    if (pending.length) {
      const batch: Batch = {
        v: 1,
        device: this.device,
        events: pending.map(({ batch: _batch, ...e }) => e),
      };
      let seq = (await this.db.getMeta<number>("seq")) ?? 0;
      for (;;) {
        const key = batchKey(this.device, seq);
        const body = await encrypt(this.dataKey, utf8(JSON.stringify(batch)), key);
        const put = await this.store.putIfAbsent(key, body);
        seq += 1;
        if (put === "created") {
          await this.db.transaction("rw", this.db.events, this.db.batches, this.db.meta, async () => {
            await this.db.events.bulkUpdate(pending.map((e) => ({ key: e.id, changes: { batch: key } })));
            await this.db.batches.put({ key });
            await this.db.setMeta("seq", seq);
          });
          result.uploaded = pending.length;
          break;
        }
        if (seq > 1_000_000) throw new Error("Keine freie Batch-Nummer gefunden.");
      }
    }

    await this.db.setMeta("lastSync", new Date(this.now()).toISOString());
    return result;
  }
}

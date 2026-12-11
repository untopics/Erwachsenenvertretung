// Local storage on the device (IndexedDB via Dexie).

import Dexie, { type Table } from "dexie";
import type { StoredEvent } from "./types";

export interface StoredFile {
  id: string; // keyed hash of the content
  blob: Blob;
  mime: string;
  /** Original file name, if known (older files have none). */
  name?: string;
  uploaded: boolean;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export class LocalDb extends Dexie {
  events!: Table<StoredEvent, string>;
  files!: Table<StoredFile, string>;
  meta!: Table<MetaRow, string>;
  batches!: Table<{ key: string }, string>;

  constructor(name = "erwachsenenvertretung") {
    super(name);
    this.version(1).stores({
      events: "id, ts, batch, [type+recordId]",
      files: "id, uploaded",
      meta: "key",
      // S3 batch keys already applied locally.
      batches: "key",
    });
  }

  async getMeta<T>(key: string): Promise<T | undefined> {
    return (await this.meta.get(key))?.value as T | undefined;
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    await this.meta.put({ key, value });
  }
}

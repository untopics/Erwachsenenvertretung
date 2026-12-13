import { describe, expect, it } from "vitest";
import { LocalDb } from "./db";
import { Ledger, describeFile, fallbackFileName, parseFileHeader, sniffMime } from "./ledger";
import { MemoryStore } from "./objectStore";
import { newHousehold } from "./setup";
import { live } from "./state";
import type { Trip } from "./types";

const cfg = newHousehold({ bucket: "b", region: "eu-central-1", accessKeyId: "AK", secretAccessKey: "SK" });
let n = 0;

async function device(store: MemoryStore, clock: { t: number }) {
  return Ledger.open(new LocalDb(`test-${n++}`), cfg, store, () => clock.t);
}

const trip = { date: "2026-03-01", driver: "p1", from: "A", to: "B", km: 10, purpose: "doctor" };

describe("Ledger sync", () => {
  it("syncs two devices through the store, encrypted and write-once", async () => {
    const store = new MemoryStore();
    const clock = { t: 1000 };
    const a = await device(store, clock);
    const b = await device(store, clock);

    const id = await a.save("trip", trip);
    expect((await a.sync()).uploaded).toBe(1);
    const keys = await store.list("");
    expect(keys).toEqual([`events/${a.device}/0000000000`]);
    expect(new TextDecoder().decode(store.objects.get(keys[0])!)).not.toContain("doctor");

    expect((await b.sync()).downloaded).toBe(1);
    expect(live(await b.state(), "trip")).toEqual([{ ...trip, id }]);

    // A second sync does nothing.
    expect(await a.sync()).toMatchObject({ downloaded: 0, uploaded: 0 });
  });

  it("resolves edits on two devices the same way everywhere and keeps both", async () => {
    const store = new MemoryStore();
    const clock = { t: 1000 };
    const a = await device(store, clock);
    const b = await device(store, clock);
    const id = await a.save("trip", trip);
    await a.sync();
    await b.sync();

    clock.t = 2000;
    await a.save("trip", { ...trip, id, km: 11 });
    clock.t = 2001;
    await b.save("trip", { ...trip, id, km: 22 });
    await a.sync();
    await b.sync();
    await a.sync();

    const ra = (await a.state()).trip.get(id)!;
    const rb = (await b.state()).trip.get(id)!;
    expect((ra.value as Trip).km).toBe(22);
    expect((rb.value as Trip).km).toBe(22);
    expect(ra.conflicts).toHaveLength(1);
    expect(ra.history).toHaveLength(3);

    await a.restore(ra.conflicts[0]);
    await a.sync();
    await b.sync();
    const after = (await b.state()).trip.get(id)!;
    expect((after.value as Trip).km).toBe(11);
    expect(after.conflicts).toHaveLength(0);
  });

  it("never overwrites an existing batch", async () => {
    const store = new MemoryStore();
    const clock = { t: 1000 };
    const a = await device(store, clock);
    await a.save("trip", trip);
    await a.sync();
    // Simulate lost local counter: next upload must not replace batch 0.
    await a.db.setMeta("seq", 0);
    await a.save("trip", trip);
    await a.sync();
    expect(await store.list("events/")).toEqual([
      `events/${a.device}/0000000000`,
      `events/${a.device}/0000000001`,
    ]);
  });

  it("uploads receipts once and other devices can read them", async () => {
    const store = new MemoryStore();
    const clock = { t: 1000 };
    const a = await device(store, clock);
    const b = await device(store, clock);
    const fid = await a.addFile(new Blob(["%PDF beleg"], { type: "application/pdf" }));
    expect(await a.addFile(new Blob(["%PDF beleg"], { type: "application/pdf" }))).toBe(fid);
    await a.save("transaction", { date: "2026-03-01", amount: 5, receipts: [fid] });
    expect((await a.sync()).files).toBe(1);
    await b.sync();
    const blob = await b.getFile(fid);
    expect(blob?.type).toBe("application/pdf");
    expect(await blob?.text()).toBe("%PDF beleg");
  });

  it("keeps the original file name across devices", async () => {
    const store = new MemoryStore();
    const clock = { t: 1000 };
    const a = await device(store, clock);
    const b = await device(store, clock);
    const fid = await a.addFile(new Blob(["PK zip"], { type: "application/zip" }), "Bescheid März.zip");
    await a.sync();
    await b.sync();
    const info = await b.getFileInfo(fid);
    expect(info?.name).toBe("Bescheid März.zip");
    expect(info?.mime).toBe("application/zip");
    expect(info?.blob.type).toBe("application/zip");
    expect(await info?.blob.text()).toBe("PK zip");
  });

  it("names files saved without a name after their type", async () => {
    expect(fallbackFileName("application/pdf")).toBe("Datei.pdf");
    expect(fallbackFileName("image/jpeg", "Beleg")).toBe("Beleg.jpg");
    expect(parseFileHeader("application/pdf")).toEqual({ mime: "application/pdf" });
  });

  it("repairs type and name stored by older app versions", async () => {
    const pdf = new Blob(["%PDF-1.4 inhalt"], { type: "application/pdf; name=ausweis%20scan.pdf" });
    // Old versions stored the whole header as the type.
    const a = await describeFile(pdf, "application/pdf; name=ausweis%20scan.pdf");
    expect(a.mime).toBe("application/pdf");
    expect(a.name).toBe("ausweis scan.pdf");
    expect(a.blob.type).toBe("application/pdf");
    // No type at all: the bytes decide, and the name gets a fitting extension.
    const b = await describeFile(new Blob(["%PDF-1.7"]), "", "Ausweis");
    expect(b.mime).toBe("application/pdf");
    expect(b.name).toBe("Ausweis.pdf");
    const c = await describeFile(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])]), "application/octet-stream");
    expect(c.mime).toBe("image/jpeg");
    expect(c.name).toBe("Datei.jpg");
    // Unknown formats keep their name and type.
    const d = await describeFile(new Blob(["PK.."], { type: "application/zip" }), "application/zip", "a.docx");
    expect(d).toMatchObject({ mime: "application/zip", name: "a.docx" });
    expect(sniffMime(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 104, 101, 105, 99]))).toBe("image/heic");
  });

  it("loads a file again from S3 when the stored copy is empty", async () => {
    const store = new MemoryStore();
    const clock = { t: 1000 };
    const a = await device(store, clock);
    const fid = await a.addFile(new Blob(["%PDF-1.4 x"], { type: "application/pdf" }), "x.pdf");
    await a.sync();
    await a.db.files.update(fid, { blob: new Blob([]) });
    const info = await a.getFileInfo(fid);
    expect(await info?.blob.text()).toBe("%PDF-1.4 x");
    expect(info?.name).toBe("x.pdf");
  });

  it("does not apply batches from a newer app version", async () => {
    const store = new MemoryStore();
    const clock = { t: 1000 };
    const a = await device(store, clock);
    const b = await device(store, clock);
    await a.save("trip", trip);
    const ev = await a.db.events.toArray();
    await a.db.events.update(ev[0].id, { schema: 99 });
    await a.sync();
    const r = await b.sync();
    expect(r.newerSchema).toBe(1);
    expect(live(await b.state(), "trip")).toEqual([]);
  });
});

describe("Ledger state cache", () => {
  it("never serves a state read before a concurrent save", async () => {
    const store = new MemoryStore();
    const a = await device(store, { t: 1000 });
    const reading = a.state(); // starts reading the log
    await a.save("person", { name: "X", role: "family" });
    await reading;
    expect(live(await a.state(), "person")).toHaveLength(1);
  });
});

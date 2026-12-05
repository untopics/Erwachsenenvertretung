import { describe, expect, it } from "vitest";
import { decrypt, encrypt, fileId, generateDataKey, importDataKey, importNamingKey } from "./crypto";
import { utf8 } from "./encoding";
import { newHousehold, readSetupCode, setupCode } from "./setup";

describe("crypto", () => {
  it("round-trips and binds the object name", async () => {
    const key = await importDataKey(generateDataKey());
    const sealed = await encrypt(key, utf8("hallo"), "events/a/1");
    expect(new TextDecoder().decode(await decrypt(key, sealed, "events/a/1"))).toBe("hallo");
    await expect(decrypt(key, sealed, "events/a/2")).rejects.toThrow();
  });

  it("names files by a keyed hash", async () => {
    const k1 = await importNamingKey(generateDataKey());
    const k2 = await importNamingKey(generateDataKey());
    const a = await fileId(k1, utf8("beleg"));
    expect(await fileId(k1, utf8("beleg"))).toBe(a);
    expect(await fileId(k2, utf8("beleg"))).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("seals the setup code with the PIN", async () => {
    const cfg = newHousehold({
      bucket: "b",
      region: "eu-central-1",
      accessKeyId: "AKIA-PLAINTEXT-MARKER",
      secretAccessKey: "SK",
    });
    const code = await setupCode(cfg, "123456", 1000);
    expect(code).not.toContain("PLAINTEXT");
    expect(atob(code.slice(4).replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - ((code.length - 4) % 4)) % 4))).not.toContain(
      "PLAINTEXT",
    );
    expect(await readSetupCode(code, "123456")).toEqual(cfg);
    await expect(readSetupCode(code, "654321")).rejects.toThrow("PIN falsch");
  });
});

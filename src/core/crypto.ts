// Encryption on the device. S3 only ever sees ciphertext.
//
// - Data: AES-GCM 256 with a random 96-bit IV. The S3 object key is bound
//   as additional data, so a batch cannot be moved to another name.
// - File names: HMAC-SHA256 of the content with a key derived from the
//   data key, so equal files share one object but the name reveals nothing.
// - Setup code: the configuration is encrypted with a key derived from the
//   PIN (PBKDF2-SHA256), so a printed QR is useless without the PIN.

import { concat, fromBase64Url, toBase64Url, toHex, utf8 } from "./encoding";

const IV_BYTES = 12;
export const PIN_ITERATIONS = 600_000;

export function generateDataKey(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function aesKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function importDataKey(dataKey: string): Promise<CryptoKey> {
  const raw = fromBase64Url(dataKey);
  if (raw.length !== 32) throw new Error("Datenschlüssel hat nicht 256 Bit.");
  return aesKey(raw);
}

export async function encrypt(
  key: CryptoKey,
  plain: Uint8Array<ArrayBuffer>,
  aad: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8(aad) }, key, plain);
  return concat(iv, new Uint8Array(ct));
}

export async function decrypt(
  key: CryptoKey,
  data: Uint8Array<ArrayBuffer>,
  aad: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = data.slice(0, IV_BYTES);
  const ct = data.slice(IV_BYTES);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: utf8(aad) }, key, ct);
  return new Uint8Array(plain);
}

/** Key for naming files, derived from the data key (HKDF). */
export async function importNamingKey(dataKey: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", fromBase64Url(dataKey), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: utf8("ev-file-names-v1") },
    base,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign"],
  );
}

export async function fileId(namingKey: CryptoKey, content: Uint8Array<ArrayBuffer>): Promise<string> {
  const mac = await crypto.subtle.sign("HMAC", namingKey, content);
  return toHex(new Uint8Array(mac));
}

async function pinKey(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", utf8(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

const SETUP_PREFIX = "EV1.";

/** Encrypts text with a PIN; result is a compact string for a QR code. */
export async function sealWithPin(text: string, pin: string, iterations = PIN_ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await pinKey(pin, salt, iterations);
  const sealed = await encrypt(key, utf8(text), SETUP_PREFIX);
  const iter = new Uint8Array(4);
  new DataView(iter.buffer).setUint32(0, iterations);
  return SETUP_PREFIX + toBase64Url(concat(iter, salt, sealed));
}

export async function openWithPin(code: string, pin: string): Promise<string> {
  const trimmed = code.trim();
  if (!trimmed.startsWith(SETUP_PREFIX)) throw new Error("Das ist kein Setup-Code dieser App.");
  const raw = fromBase64Url(trimmed.slice(SETUP_PREFIX.length));
  const iterations = new DataView(raw.buffer, raw.byteOffset, 4).getUint32(0);
  const salt = raw.slice(4, 20);
  const key = await pinKey(pin, salt, iterations);
  try {
    const plain = await decrypt(key, raw.slice(20), SETUP_PREFIX);
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error("PIN falsch oder Code beschädigt.");
  }
}

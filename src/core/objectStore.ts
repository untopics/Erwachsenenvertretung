// Object storage used for sync: AWS S3 in the app, in memory in tests.

import { AwsClient } from "aws4fetch";

export type PutResult = "created" | "exists";

export interface ObjectStore {
  /** All keys below a prefix, sorted. */
  list(prefix: string): Promise<string[]>;
  get(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  /** Write once: never replaces an existing object. */
  putIfAbsent(key: string, body: Uint8Array<ArrayBuffer>): Promise<PutResult>;
}

export interface S3Config {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Only for S3-compatible stores and local tests; path-style URLs. */
  endpoint?: string;
}

export class S3Error extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function parseListResponse(xml: string): { keys: string[]; next: string | null } {
  const keys: string[] = [];
  for (const m of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(unescapeXml(m[1]));
  const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
  const token = xml.match(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/);
  return { keys, next: truncated && token ? unescapeXml(token[1]) : null };
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

export class S3Store implements ObjectStore {
  private client: AwsClient;
  private endpoint: string;

  constructor(cfg: S3Config) {
    this.client = new AwsClient({
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      region: cfg.region,
      service: "s3",
    });
    this.endpoint = cfg.endpoint
      ? `${cfg.endpoint.replace(/\/$/, "")}/${cfg.bucket}`
      : `https://${cfg.bucket}.s3.${cfg.region}.amazonaws.com`;
  }

  private url(key: string): string {
    return `${this.endpoint}/${key.split("/").map(encodeURIComponent).join("/")}`;
  }

  async list(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let token: string | null = null;
    do {
      const params = new URLSearchParams({ "list-type": "2", prefix, "max-keys": "1000" });
      if (token) params.set("continuation-token", token);
      const res = await this.client.fetch(`${this.endpoint}/?${params}`, { cache: "no-store" });
      if (!res.ok) throw new S3Error(`S3-Liste fehlgeschlagen (${res.status})`, res.status);
      const page = parseListResponse(await res.text());
      keys.push(...page.keys);
      token = page.next;
    } while (token);
    return keys.sort();
  }

  async get(key: string): Promise<Uint8Array<ArrayBuffer> | null> {
    const res = await this.client.fetch(this.url(key), { cache: "no-store" });
    if (res.status === 404) return null;
    if (!res.ok) throw new S3Error(`S3-Download fehlgeschlagen (${res.status})`, res.status);
    return new Uint8Array(await res.arrayBuffer());
  }

  async putIfAbsent(key: string, body: Uint8Array<ArrayBuffer>): Promise<PutResult> {
    const res = await this.client.fetch(this.url(key), {
      method: "PUT",
      body,
      headers: { "If-None-Match": "*", "Content-Type": "application/octet-stream" },
    });
    // 412: the object exists. 409: a concurrent conditional write won.
    if (res.status === 412 || res.status === 409) return "exists";
    if (!res.ok) throw new S3Error(`S3-Upload fehlgeschlagen (${res.status})`, res.status);
    return "created";
  }
}

export class MemoryStore implements ObjectStore {
  readonly objects = new Map<string, Uint8Array<ArrayBuffer>>();

  async list(prefix: string): Promise<string[]> {
    return [...this.objects.keys()].filter((k) => k.startsWith(prefix)).sort();
  }

  async get(key: string): Promise<Uint8Array<ArrayBuffer> | null> {
    return this.objects.get(key) ?? null;
  }

  async putIfAbsent(key: string, body: Uint8Array<ArrayBuffer>): Promise<PutResult> {
    if (this.objects.has(key)) return "exists";
    this.objects.set(key, body.slice());
    return "created";
  }
}

// Minimal S3 stand-in for local development and browser tests.
// Supports ListObjectsV2, GET and PUT with If-None-Match: *, plus CORS.
// Does not check signatures. Never use it for real data.
//   node scripts/s3-mock.mjs [port]
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 9000);
const objects = new Map(); // "bucket/key" -> Buffer

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, HEAD",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Expose-Headers": "ETag",
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const [, bucket, ...rest] = url.pathname.split("/");
  const key = rest.map(decodeURIComponent).join("/");
  const send = (status, body = "", headers = {}) => {
    res.writeHead(status, { ...cors, ...headers });
    res.end(body);
  };
  if (req.method === "OPTIONS") return send(204);
  if (req.method === "GET" && !key && url.searchParams.get("list-type") === "2") {
    const prefix = `${bucket}/${url.searchParams.get("prefix") ?? ""}`;
    const keys = [...objects.keys()].filter((k) => k.startsWith(prefix)).sort();
    const xml = `<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated>${keys
      .map((k) => `<Contents><Key>${esc(k.slice(bucket.length + 1))}</Key></Contents>`)
      .join("")}</ListBucketResult>`;
    return send(200, xml, { "Content-Type": "application/xml" });
  }
  const id = `${bucket}/${key}`;
  if (req.method === "GET") {
    const body = objects.get(id);
    return body ? send(200, body, { "Content-Type": "application/octet-stream" }) : send(404);
  }
  if (req.method === "PUT") {
    if (req.headers["if-none-match"] !== "*") return send(403, "If-None-Match required");
    if (objects.has(id)) return send(412);
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      objects.set(id, Buffer.concat(chunks));
      send(200, "", { ETag: '"x"' });
    });
    return;
  }
  send(405);
}).listen(port, () => console.log(`S3 mock on http://127.0.0.1:${port}`));

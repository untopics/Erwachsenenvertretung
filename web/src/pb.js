import PocketBase from "pocketbase";

// Same origin in production (served from pb_public), proxied in dev.
export const pb = new PocketBase("/");
pb.autoCancellation(false);

// Today in the device's local time zone, as YYYY-MM-DD.
export function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// PocketBase stores dates as "YYYY-MM-DD HH:MM:SS.sssZ".
export function toPbDate(isoDay) {
  return `${isoDay} 00:00:00.000Z`;
}

export function formatDay(pbDate) {
  if (!pbDate) return "";
  const [y, m, d] = pbDate.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

export function formatEuro(n) {
  return new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" }).format(n);
}

// Shrink photos of receipts before upload (target about 200 KB, per plan).
export async function compressImage(file, maxSide = 1600, quality = 0.7) {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

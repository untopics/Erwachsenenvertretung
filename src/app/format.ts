// Today in the device's local time zone, as YYYY-MM-DD.
export function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDay(day: string | undefined): string {
  if (!day) return "";
  const [y, m, d] = day.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

export function formatEuro(n: number): string {
  return new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" }).format(n);
}

export function parseAmount(text: string): number {
  return Number(text.trim().replace(/\s/g, "").replace(",", "."));
}

/** Shrink photos and keep a fitting original file name for later downloads. */
export async function prepareFile(file: File): Promise<{ blob: Blob; name: string }> {
  const blob = await compressImage(file);
  let name = file.name || "Datei";
  if (blob !== file && blob.type === "image/jpeg") name = name.replace(/\.[^.]*$/, "") + ".jpg";
  return { blob, name };
}

// Shrink photos of receipts before saving (target about 200 KB, per plan).
export async function compressImage(file: File, maxSide = 1600, quality = 0.7): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob || blob.size >= file.size) return file;
  return blob;
}

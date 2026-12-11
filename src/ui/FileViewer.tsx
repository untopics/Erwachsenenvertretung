// Shows an attached receipt or document again: images and PDFs inline where the
// browser can, everything else as a download with its original name.
//
// The viewer opens at once on tap and loads the file afterwards (from the device,
// or from S3 if it was added on another device). Links for "open" and "download"
// are real <a> elements with a ready blob URL, so popup blockers and the iPhone
// home-screen app do not swallow them.

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useSession } from "../app/hooks";
import type { FileInfo } from "../core/ledger";
const PdfView = lazy(() => import("./PdfView"));

type Open = (id: string, title?: string) => void;

const ViewerContext = createContext<Open | null>(null);

export function useFileViewer(): Open {
  const open = useContext(ViewerContext);
  if (!open) throw new Error("No FileViewerProvider");
  return open;
}

export function FileViewerProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ id: string; title?: string } | null>(null);
  const open = useCallback<Open>((id, title) => setShown({ id, title }), []);
  return (
    <ViewerContext.Provider value={open}>
      {children}
      {shown && <FileViewer key={shown.id} id={shown.id} title={shown.title} onClose={() => setShown(null)} />}
    </ViewerContext.Provider>
  );
}

const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
const isAndroid = /Android/i.test(ua);
const isIos = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document);

export type PreviewKind = "image" | "pdf" | "text" | "none";

/** What the app can show inline. PDFs are drawn by pdf.js, so they work everywhere. */
export function previewKind(mime: string, name = ""): PreviewKind {
  if (mime === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (/^image\/(jpeg|png|gif|webp|bmp|svg\+xml|avif)$/.test(mime)) return "image";
  if (mime === "image/heic" || mime === "image/heif") return isIos ? "image" : "none";
  if (mime === "text/plain") return "text";
  return "none";
}

function FileViewer({ id, title, onClose }: { id: string; title?: string; onClose: () => void }) {
  const session = useSession();
  const [file, setFile] = useState<(FileInfo & { url: string }) | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let url = "";
    let cancelled = false;
    session.ledger
      .getFileInfo(id)
      .then((info) => {
        if (cancelled) return;
        if (!info) return setError("Die Datei wurde nicht gefunden. Vielleicht hat das andere Gerät noch nicht synchronisiert.");
        url = URL.createObjectURL(info.blob);
        setFile({ ...info, url });
      })
      .catch((e) =>
        setError(
          `Die Datei ist nicht auf diesem Gerät und konnte nicht geladen werden. Bitte mit Internet erneut versuchen. (${String(e)})`,
        ),
      );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, session]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const kind = file ? previewKind(file.mime, file.name) : "none";
  const shareFile = file ? new File([file.blob], file.name, { type: file.mime }) : null;
  const canShare = !!shareFile && !!navigator.canShare?.({ files: [shareFile] });
  // On phones a blob link in a new tab often opens empty (iPhone home-screen app,
  // Android Chrome), so the new tab is only offered on computers, for previewable files.
  const canOpenTab = !isIos && !isAndroid && kind !== "none";

  async function share() {
    if (!shareFile) return;
    try {
      await navigator.share({ files: [shareFile], title: file?.name });
    } catch {
      // Cancelled by the user.
    }
  }

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={title ?? "Datei"}>
      <div className="viewer-bar">
        <strong className="viewer-title">{file?.name ?? title ?? "Datei"}</strong>
        <button className="secondary" onClick={onClose}>
          Schließen
        </button>
      </div>
      <div className="viewer-body">
        {error && <p className="error">{error}</p>}
        {!file && !error && <p className="hint">Lade Datei…</p>}
        {file && kind === "image" && <img src={file.url} alt={file.name} />}
        {file && kind === "pdf" && (
          <Suspense fallback={<p className="hint">Lade PDF-Anzeige…</p>}>
            <PdfView blob={file.blob} onError={setError} />
          </Suspense>
        )}
        {file && kind === "text" && <iframe src={file.url} title={file.name} />}
        {file && kind === "none" && (
          <p className="hint">Für diesen Dateityp gibt es hier keine Vorschau. Bitte herunterladen.</p>
        )}
      </div>
      {file && (
        <div className="viewer-actions">
          {canOpenTab && (
            <a className="button" href={file.url} target="_blank" rel="noopener">
              In neuem Tab öffnen
            </a>
          )}
          <a className={canOpenTab ? "button secondary" : "button"} href={file.url} download={file.name}>
            Herunterladen
          </a>
          {canShare && (
            <button className="secondary" onClick={() => void share()}>
              Teilen / in Dateien sichern
            </button>
          )}
        </div>
      )}
    </div>
  );
}

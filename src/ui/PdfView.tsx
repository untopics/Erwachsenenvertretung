// Renders a PDF inside the app with pdf.js, page by page on canvases.
// Works the same on iPhone, Android and Windows, and offline: the library,
// its worker and its font files are part of the app.

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

const assets = `${import.meta.env.BASE_URL}pdfjs/`;

async function loadPdfjs() {
  // The legacy build also runs on older iPhones; loaded only when a PDF is opened.
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

export default function PdfView({ blob, onError }: { blob: Blob; onError: (message: string) => void }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [zoom, setZoom] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => unknown) | null = null;
    (async () => {
      const pdfjs = await loadPdfjs();
      const data = new Uint8Array(await blob.arrayBuffer());
      const task = pdfjs.getDocument({
        data,
        cMapUrl: `${assets}cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${assets}standard_fonts/`,
        iccUrl: `${assets}iccs/`,
        wasmUrl: `${assets}wasm/`,
      });
      destroy = () => task.destroy();
      const loaded = await task.promise;
      if (cancelled) void task.destroy();
      else setDoc(loaded);
    })().catch((e) => {
      if (!cancelled) onError(`Das PDF konnte nicht angezeigt werden. Bitte herunterladen. (${String(e?.message ?? e)})`);
    });
    return () => {
      cancelled = true;
      void destroy?.();
    };
  }, [blob, onError]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="pdf" ref={box}>
      {!doc && <p className="hint">Lade PDF…</p>}
      {doc && (
        <>
          <div className="pdf-zoom">
            <span className="hint">
              {doc.numPages} {doc.numPages === 1 ? "Seite" : "Seiten"}
            </span>
            <button type="button" className="secondary" onClick={() => setZoom((z) => Math.max(0.5, z / 1.25))} aria-label="Verkleinern">
              −
            </button>
            <button type="button" className="secondary" onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)} %
            </button>
            <button type="button" className="secondary" onClick={() => setZoom((z) => Math.min(5, z * 1.25))} aria-label="Vergrößern">
              +
            </button>
          </div>
          {width > 0 &&
            Array.from({ length: doc.numPages }, (_, i) => (
              <PdfPage key={i} doc={doc} number={i + 1} width={Math.floor(width * zoom)} />
            ))}
        </>
      )}
    </div>
  );
}

function PdfPage({ doc, number, width }: { doc: PDFDocumentProxy; number: number; width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(number);
      if (cancelled || !canvas.current) return;
      const base = page.getViewport({ scale: 1 });
      const cssScale = width / base.width;
      // Sharp on high-DPI screens, but keep canvases small enough for phones.
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      const maxPixels = 16_000_000;
      let scale = cssScale * ratio;
      if (base.width * base.height * scale * scale > maxPixels) scale = Math.sqrt(maxPixels / (base.width * base.height));
      const viewport = page.getViewport({ scale });
      const c = canvas.current;
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      c.style.width = `${Math.floor(base.width * cssScale)}px`;
      c.style.height = `${Math.floor(base.height * cssScale)}px`;
      task = page.render({ canvas: c, viewport });
      await task.promise;
    })().catch(() => {
      // Cancelled renders reject; a broken page just stays blank.
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, number, width]);

  return <canvas ref={canvas} className="pdf-page" aria-label={`Seite ${number}`} />;
}

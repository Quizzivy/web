import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

/*
  pdf.js, for a PDF's first page in its chip and for the PDF viewer (DG-234,
  Q2). This module is only ever imported with import(), so pdf.js loads when a
  PDF is on screen and never with the student bundle. Its worker is served
  from the build (worker-src 'self'); it reads the file from the five-minute
  R2 link (connect-src), runs no script and no eval, and draws on a canvas, so
  the file is never shown inline.
*/
GlobalWorkerOptions.workerSrc = workerUrl;

export type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy };

/**
 * openPdf starts reading a PDF from its link: the task's `promise` is the
 * document, and `destroy()` stops the reading or closes the document. `light`
 * reads only what the first page needs (the chip); otherwise the whole file
 * is fetched while the link lasts (the viewer).
 */
export function openPdf(url: string, light: boolean): PDFDocumentLoadingTask {
  return getDocument({
    url,
    enableXfa: false,
    useWasm: false,
    disableAutoFetch: light,
    disableStream: light,
  });
}

/**
 * drawPage draws `page` on `canvas` at `width` CSS pixels wide, sharp on the
 * screen's pixel ratio: `height` is its height in CSS pixels, `done` settles
 * once it is drawn, and `cancel` stops it (a canvas takes one drawing at a
 * time).
 */
export function drawPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  width: number,
): Readonly<{ height: number; done: Promise<void>; cancel: () => void }> {
  const base = page.getViewport({ scale: 1 });
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const viewport = page.getViewport({ scale: (width / base.width) * ratio });
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const task = page.render({ canvas, viewport });
  return {
    height: viewport.height / ratio,
    done: task.promise,
    cancel: () => task.cancel(),
  };
}

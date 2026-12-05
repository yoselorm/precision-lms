import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, File, Loader2 } from "lucide-react";
import ProtectedContent from "./ProtectedContent";

const RENDER_WIDTH = 1400; // px per page, enough to read comfortably

// Shows a PDF lesson inside the page, drawn as images with pdf.js, so there's
// no browser PDF toolbar with its download and print buttons. Falls back to
// an "Open document" link if the file can't be read here (e.g. the storage
// bucket doesn't allow this site to fetch it).
export default function PdfViewer({ url }) {
  const holder = useRef(null);
  const [state, setState] = useState({ status: "loading", pages: 0 });

  useEffect(() => {
    let cancelled = false;
    let doc = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const { default: workerSrc } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
        doc = await pdfjs.getDocument({ url }).promise;
        if (cancelled) return;
        const container = holder.current;
        container.replaceChildren();
        setState({ status: "ready", pages: doc.numPages });
        for (let n = 1; n <= doc.numPages && !cancelled; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: RENDER_WIDTH / base.width });
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          canvas.className = "block w-full rounded-lg bg-white shadow-sm ring-1 ring-stone-200";
          container.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
        }
      } catch {
        if (!cancelled) setState({ status: "failed", pages: 0 });
      }
    })();
    return () => {
      cancelled = true;
      doc?.destroy();
    };
  }, [url]);

  if (state.status === "failed") return <DocumentLink url={url} />;

  return (
    <ProtectedContent className="rounded-xl border border-stone-200 bg-stone-100 p-3 sm:p-4">
      {state.status === "loading" && (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-stone-400">
          <Loader2 size={16} className="animate-spin" /> Loading document...
        </p>
      )}
      <div ref={holder} className="max-h-[80vh] space-y-3 overflow-y-auto" />
      {state.status === "ready" && (
        <p className="mt-2 text-center text-[11px] text-stone-400">
          {state.pages} page{state.pages === 1 ? "" : "s"}
        </p>
      )}
    </ProtectedContent>
  );
}

export function DocumentLink({ url }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-2.5 rounded-xl border border-stone-200 bg-white p-6 text-sm font-semibold text-brand-700 hover:bg-brand-50"
    >
      <File size={20} className="shrink-0" /> Open document <ExternalLink size={14} className="ml-auto shrink-0" />
    </a>
  );
}

export const isPdfUrl = (url) => /\.pdf$/i.test(String(url).split(/[?#]/)[0]);

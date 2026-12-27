import { AlertTriangle, ArrowLeft, Printer, ShieldCheck } from "lucide-react";
import { decodeSharePayload } from "../utils/sharePayload.js";
import BriefOutput from "./BriefOutput";

export default function ShareView({ hash }) {
  const encoded = hash.replace(/^#\/share\//, "");
  const payload = decodeSharePayload(encoded);
  if (!payload) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-950">Invalid or corrupted share link</h1>
        <p className="mt-2 text-sm text-slate-600">
          This read-only brief link is malformed or too large. Ask the sender to generate a new one.
        </p>
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            window.location.hash = "";
          }}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-xs font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to BriefReady
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            window.location.hash = "";
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Open BriefReady editor
        </a>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold text-white"
        >
          <Printer className="h-3.5 w-3.5" />
          Print / Save PDF
        </button>
      </div>

      <div role="note" className="no-print mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <p>
          <strong>Older share format:</strong> This legacy <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">#/share/</code> link embeds the brief directly in the URL and cannot be revoked or expire. Create a new <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">#/s/</code> share link for privacy controls and revocation.
        </p>
      </div>

      <article className="print-only-container rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-0.5 text-xs font-bold text-teal-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Read-only shared brief
            </span>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-950">
              {payload.title || "Approved Project Brief"}
            </h1>
          </div>
          <span className="text-xs text-slate-400">BriefReady — Clarify before you build</span>
        </div>

        <div className="mt-6">
          <BriefOutput snapshot={payload} includeFields />
        </div>
      </article>
    </main>
  );
}

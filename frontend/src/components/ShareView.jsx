import LZString from "lz-string";
import { ArrowLeft, Ban, CheckCircle2, HelpCircle, Printer, ShieldCheck } from "lucide-react";

export default function ShareView({ hash }) {
  const encoded = hash.replace(/^#\/share\//, "");
  let payload = null;
  try {
    const jsonStr = LZString.decompressFromEncodedURIComponent(encoded);
    if (jsonStr) {
      const parsed = JSON.parse(jsonStr);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        payload = parsed;
      }
    }
  } catch {
    payload = null;
  }

  if (!payload) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-950">Invalid or corrupted share link</h1>
        <p className="mt-2 text-sm text-slate-600">
          This read-only brief link could not be decoded. Nothing is stored on our servers.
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

      <article className="print-only-container rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-0.5 text-xs font-bold text-teal-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Read-Only Approved Brief
            </span>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-950">
              {payload.title || "Approved Project Brief"}
            </h1>
          </div>
          <span className="text-xs text-slate-400">BriefReady — Clarify before you build</span>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {(Array.isArray(payload.fields) ? payload.fields : []).map((f, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {f.name}
                </span>
                <span className="text-[11px] font-semibold capitalize text-slate-600">
                  {f.status}
                </span>
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{f.value}</div>
              {f.edited ? (
                <div className="mt-1 text-xs text-slate-500">(edited by you)</div>
              ) : (
                f.quote && (
                  <div className="mt-1 text-xs text-slate-500">
                    (evidence: &ldquo;{f.quote}&rdquo;)
                  </div>
                )
              )}
            </div>
          ))}
        </div>

        {(Array.isArray(payload.checklist) ? payload.checklist : []).length > 0 && (
          <div className="mt-6">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Deliverables checklist
            </h2>
            <ul className="mt-2 space-y-1.5">
              {payload.checklist.map((c, idx) => (
                <li key={idx} className="flex items-center gap-2 text-sm text-slate-800">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  <span>{c.item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(Array.isArray(payload.exclusions) ? payload.exclusions : []).length > 0 && (
          <div className="mt-6">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              <Ban className="h-3.5 w-3.5" />
              Exclusions
            </h2>
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {payload.exclusions.map((e, idx) => (
                <li key={idx}>• {e.text}</li>
              ))}
            </ul>
          </div>
        )}

        {(Array.isArray(payload.questions) ? payload.questions : []).length > 0 && (
          <div className="mt-6">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              <HelpCircle className="h-3.5 w-3.5" />
              Open client questions
            </h2>
            <ol className="mt-2 space-y-2 text-sm text-slate-800">
              {payload.questions.map((q, idx) => (
                <li key={idx}>
                  <strong>[P{q.priority || idx + 1}]</strong> {q.text}
                </li>
              ))}
            </ol>
          </div>
        )}
      </article>
    </main>
  );
}

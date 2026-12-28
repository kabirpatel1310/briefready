import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Ban, CheckCircle2, Clock, Lock, MessageSquareWarning, Printer, RefreshCw, ShieldCheck } from "lucide-react";
import { getShareByToken, respondToShare } from "../api";
import { formatTimeRemaining } from "../shares/store.js";

const BLOCKED_COPY = {
  revoked: {
    Icon: Ban,
    title: "This share link has been revoked",
    body: "The sender revoked access to this brief. Ask them for a new link if you still need to review it.",
  },
  expired: {
    Icon: Clock,
    title: "This share link has expired",
    body: "The link passed its expiry time and is no longer available. Ask the sender to extend or create a new link.",
  },
  superseded: {
    Icon: RefreshCw,
    title: "This share link was replaced",
    body: "A newer version of this brief has replaced this link. Ask the sender for the latest link.",
  },
};

export default function ClientShareView({ hash }) {
  const token = hash.replace(/^#\/s\//, "").split("?")[0].trim();
  const [share, setShare] = useState(undefined);
  const [responseError, setResponseError] = useState("");
  const [reviewerName, setReviewerName] = useState("");
  const [feedbackText, setFeedbackText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const countedRef = useRef(false);

  useEffect(() => {
    let active = true;
    const shouldIncrement = !countedRef.current;
    countedRef.current = true;
    getShareByToken(token, { incrementView: shouldIncrement })
      .then((found) => {
        if (active) setShare(found);
      })
      .catch(() => {
        if (active) setShare(null);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleRespond(response) {
    if (submitting) return;
    setSubmitting(true);
    setResponseError("");
    try {
      const comments = feedbackText.trim()
        ? [{ item: "General feedback", text: feedbackText.trim() }]
        : [];
      const updated = await respondToShare(token, response, {
        name: reviewerName,
        comments,
      });
      setShare(updated);
    } catch (err) {
      setResponseError(err?.message || "Could not record your response.");
    } finally {
      setSubmitting(false);
    }
  }

  const backButton = (
    <a
      href="#/"
      onClick={(e) => {
        e.preventDefault();
        window.location.hash = "";
      }}
      className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-full bg-slate-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back to BriefReady
    </a>
  );

  if (share === undefined) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p role="status" className="text-sm text-slate-600">Loading shared brief…</p>
      </main>
    );
  }

  if (!share) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-950">Share link not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          This link is invalid or was created in a different browser. Ask the sender for a current link.
        </p>
        {backButton}
      </main>
    );
  }

  if (share.status !== "active") {
    const info = BLOCKED_COPY[share.status] ?? BLOCKED_COPY.expired;
    const Icon = info.Icon;
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-800">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-bold text-slate-950">{info.title}</h1>
        <p className="mt-2 text-sm text-slate-600">{info.body}</p>
        {backButton}
      </main>
    );
  }

  const payload = share.payload;
  const isApproved = share.version_status === "approved";

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            window.location.hash = "";
          }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Open BriefReady editor
        </a>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print / Save PDF
        </button>
      </div>

      <article className="print-only-container relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        {!isApproved && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none fixed left-1/2 top-1/2 z-0 -translate-x-1/2 -translate-y-1/2 -rotate-30 text-7xl font-black tracking-widest text-amber-700/8 sm:text-8xl"
          >
            DRAFT
          </div>
        )}

        <header className="relative z-10 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  isApproved
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-amber-300 bg-amber-50 text-amber-900"
                }`}
              >
                {isApproved ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                {isApproved ? "Approved" : "DRAFT — Not yet approved"}
              </span>
              <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                v{share.version_number}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs text-slate-600">
                <Clock className="h-3 w-3" aria-hidden="true" />
                Expires in {formatTimeRemaining(share.expires_at)}
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold text-slate-950">
              {payload?.title || "Shared Project Brief"}
            </h1>
            {share.label && <p className="mt-0.5 text-xs text-slate-600">{share.label}</p>}
          </div>
          <span className="text-xs text-slate-500">BriefReady — Read-only client view</span>
        </header>

        <div className="relative z-10 mt-6 space-y-6 break-words">
          {/* Fields — plain text JSX only */}
          {payload?.fields?.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">Brief scope</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {payload.fields.map((f, i) => (
                  <div key={`${f.name}-${i}`} className="print-break-inside-avoid rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">{f.name}</h3>
                      <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-700">
                        {f.edited ? "Edited by sender" : f.status}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-900">{f.value || "To be confirmed"}</p>
                    {f.edited ? (
                      <p className="mt-1 text-xs font-medium text-amber-900">(edited by sender; not source-confirmed)</p>
                    ) : (
                      f.quote && <p className="mt-1 text-xs text-slate-600">Evidence: “{f.quote}”</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {payload?.original_text && (
            <section>
              <h2 className="text-sm font-bold text-slate-900">Original wording</h2>
              <p className="mt-1.5 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800">
                {payload.original_text}
              </p>
            </section>
          )}

          {payload?.checklist?.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-slate-900">Confirmed deliverables checklist</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-800">
                {payload.checklist.map((c, i) => <li key={i}>{c.item}</li>)}
              </ul>
            </section>
          )}

          {payload?.manual_checklist?.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-slate-900">Edited deliverables (not source-confirmed)</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-800">
                {payload.manual_checklist.map((c, i) => <li key={i}>{c.item}</li>)}
              </ul>
            </section>
          )}

          {payload?.exclusions?.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-slate-900">Exclusions</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-800">
                {payload.exclusions.map((e, i) => (
                  <li key={i}>{e.text}{e.quote ? ` (“${e.quote}”)` : ""}</li>
                ))}
              </ul>
            </section>
          )}

          {payload?.questions?.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-slate-900">Open questions</h2>
              <ol className="mt-2 space-y-2 text-sm text-slate-800">
                {payload.questions.map((q, i) => (
                  <li key={i}>
                    <strong>P{q.priority}.</strong> {q.text}
                    {q.why && <p className="text-xs text-slate-600">{q.why}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {payload?.change_history?.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-slate-900">Change history</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {payload.change_history.map((h, i) => (
                  <li key={i}>v{h.number} · {h.trigger} · {h.status === "approved" ? "Approved" : "Draft"}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Client response bar */}
        <div className="no-print relative z-10 mt-8 space-y-3 border-t border-slate-200 pt-5">
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              aria-label="Your name (optional, self-reported)"
              placeholder="Your name (optional, unverified)"
              maxLength={80}
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0876ed] focus:outline-none"
            />
            <input
              type="text"
              aria-label="Optional feedback or requested changes"
              placeholder="Optional feedback or note for the freelancer"
              maxLength={500}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#0876ed] focus:outline-none"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Responses are recorded as a share-link reviewer action for v{share.version_number} — not identity-verified or a legal e-signature.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-slate-700">
              {share.client_response === "approved"
                ? "Response recorded: Approved this version."
                : share.client_response === "changes_requested"
                  ? "Response recorded: Changes requested."
                  : "Ready to respond to this brief?"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleRespond("changes_requested")}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-amber-400 bg-amber-50 px-4 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
              >
                <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />
                {submitting ? "Submitting…" : "Request changes"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleRespond("approved")}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {submitting ? "Submitting…" : "Approve brief"}
              </button>
            </div>
          </div>
          {responseError && <p role="alert" className="w-full text-xs font-semibold text-red-700">{responseError}</p>}
        </div>
      </article>
    </main>
  );
}

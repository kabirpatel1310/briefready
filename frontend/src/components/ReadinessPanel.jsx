import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { checkReadiness } from "../api";

const STAGE_LABELS = {
  needs_clarification: "Needs clarification",
  ready_to_discuss: "Ready to discuss",
  ready_for_internal_review: "Ready for internal review",
  approved_snapshot: "Approved snapshot",
};

const ITEM_BADGE = {
  blocked: { label: "Blocked", cls: "border-red-300 bg-red-50 text-red-900", Icon: AlertTriangle },
  pending: { label: "Pending", cls: "border-amber-300 bg-amber-50 text-amber-900", Icon: ShieldAlert },
  ready: { label: "Ready", cls: "border-emerald-300 bg-emerald-50 text-emerald-900", Icon: CheckCircle2 },
};

export default function ReadinessPanel({
  analysis,
  questions = [],
  changes = [],
  approved = false,
  blockingKeys = [],
  allowOverride = false,
  onReadinessChange,
}) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reqIdRef = useRef(0);

  const runCheck = useCallback(async () => {
    if (!analysis) return;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError("");
    try {
      const data = await checkReadiness({
        claims: analysis.claims ?? [],
        excluded: analysis.excluded ?? [],
        missing: analysis.missing ?? [],
        questions,
        changes,
        snapshot_status: approved ? "approved" : "draft",
        blocking_keys: blockingKeys,
        requirements: [...(analysis.claims ?? []), ...(analysis.excluded ?? [])],
        requirement_coverage: analysis.requirement_coverage ?? [],
        allow_override: Boolean(allowOverride),
      });
      if (reqId !== reqIdRef.current) return;
      setResult(data);
      onReadinessChange?.(data);
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setResult(null);
      setError(err?.message || "Could not check readiness right now.");
      onReadinessChange?.(null);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [analysis, questions, changes, approved, blockingKeys, allowOverride, onReadinessChange]);

  useEffect(() => {
    runCheck();
    return () => {
      reqIdRef.current += 1;
    };
  }, [runCheck]);

  if (!analysis) return null;

  return (
    <section
      aria-labelledby="readiness-heading"
      className="no-print mx-auto max-w-6xl px-4 sm:px-6"
    >
      <div className="instantly-shadow space-y-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 id="readiness-heading" className="text-lg font-extrabold tracking-tight text-[#0A0A0A]">
                Readiness check
              </h2>
              {result && (
                <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-[#191B23]">
                  {STAGE_LABELS[result.stage] ?? result.stage}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#434655]">
              Derived strictly from confirmed evidence, open questions, and unresolved conflicts — no fabricated confidence scores.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={runCheck}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#191B23] transition hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            {loading ? "Checking…" : "Refresh readiness"}
          </button>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900">
            {error}
          </div>
        )}

        {loading && !result && (
          <p role="status" className="text-xs text-[#434655]">Checking readiness against the backend…</p>
        )}

        {result && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-bold ${
                  result.can_quote
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-red-300 bg-red-50 text-red-900"
                }`}
              >
                {result.can_quote ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                {result.can_quote ? "Ready to quote" : "Not ready to quote"}
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-bold ${
                  result.can_approve
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-amber-300 bg-amber-50 text-amber-900"
                }`}
              >
                {result.can_approve ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />}
                {result.can_approve ? "Ready to approve" : "Approval blocked"}
              </span>

              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-[#434655]">
                {result.blocker_count} blocker{result.blocker_count === 1 ? "" : "s"}
              </span>
            </div>

            <p className="text-xs font-medium text-[#191B23]">{result.summary}</p>

            {result.blockers?.length > 0 ? (
              <ul className="space-y-2">
                {result.blockers.map((item) => {
                  const badge = ITEM_BADGE[item.status] ?? ITEM_BADGE.blocked;
                  const Icon = badge.Icon;
                  return (
                    <li key={item.id} className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-[#0A0A0A]">{item.title}</strong>
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                          <Icon className="h-3 w-3" aria-hidden="true" />
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-[#434655]">{item.reason}</p>
                      <p className="mt-1 font-semibold text-[#191B23]">Next: {item.next_action}</p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                No blocking issues reported.
              </p>
            )}

            {result.unknowns_note && (
              <p className="text-[11px] text-[#434655]">{result.unknowns_note}</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

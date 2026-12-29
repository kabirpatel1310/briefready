import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileCheck2, ShieldAlert, X } from "lucide-react";
import { generateDecisionReceipt } from "../api";
import { selectBeforeVersionForReceipt } from "../history/receiptHelpers.js";

export default function DecisionReceiptPanel({
  currentVersion,
  previousVersion = null,
  versions = [],
  resolutions = [],
  ledgerEvents = [],
  onReceiptGenerated,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  if (!currentVersion) return null;

  const isStale = Boolean(
    receipt &&
      (receipt.version_id && currentVersion.version_id && receipt.version_id !== currentVersion.version_id ||
        receipt.version_number !== currentVersion.number ||
        receipt.status !== currentVersion.status)
  );

  async function handleGenerate() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const hasSnapshotResolutions =
        Array.isArray(currentVersion.resolutions) && currentVersion.resolutions.length > 0;
      const effectiveResolutions = hasSnapshotResolutions
        ? []
        : Array.isArray(resolutions)
          ? resolutions
          : [];
      const effectiveBefore =
        selectBeforeVersionForReceipt(versions, currentVersion, resolutions) ?? previousVersion;
      const data = await generateDecisionReceipt({
        after: currentVersion,
        before: effectiveBefore,
        resolutions: effectiveResolutions,
        ledger_events: ledgerEvents,
      });
      if (!activeRef.current) return;
      setReceipt({
        ...data,
        version_id: currentVersion.version_id || null,
      });
      onReceiptGenerated?.(data);
    } catch (err) {
      if (!activeRef.current) return;
      setError(err?.message || "Could not generate decision receipt.");
    } finally {
      if (activeRef.current) setLoading(false);
    }
  }

  return (
    <div className="no-print mt-4 space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#0A0A0A]">Decision receipt (v{currentVersion.number})</h3>
          {isStale && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Stale — status changed
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {receipt && (
            <button
              type="button"
              onClick={() => setReceipt(null)}
              aria-label="Close decision receipt"
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-[#191B23] hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Close
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={handleGenerate}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white hover:bg-[#191B23] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            {loading ? "Generating…" : isStale ? "Regenerate" : receipt ? "Regenerate receipt" : "Generate decision receipt"}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-semibold text-red-900">
          {error}
        </p>
      )}

      {receipt && isStale && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          <span>
            This receipt was generated for <strong>v{receipt.version_number} ({receipt.status})</strong>. The current version is now <strong>v{currentVersion.number} ({currentVersion.status})</strong>. Regenerate to reflect the latest decision state.
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={handleGenerate}
            className="cursor-pointer rounded-full bg-amber-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-amber-950"
          >
            Regenerate
          </button>
        </div>
      )}

      {receipt && !isStale && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 font-bold text-[#191B23]">
              v{receipt.version_number} · {receipt.status}
            </span>
            <span className="text-[11px] text-[#434655]">
              Generated {new Date(receipt.generated_at).toLocaleString()}
            </span>
          </div>

          <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-950">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{receipt.provenance_notice}</span>
          </p>

          {receipt.receipts.length > 0 ? (
            <ul className="space-y-1.5">
              {receipt.receipts.map((item, idx) => (
                <li key={`${item.key || item.topic || "item"}-${idx}`} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[#0A0A0A] capitalize">{String(item.topic || "").replace(/_/g, " ")}</strong>
                    <span className="text-[10px] font-bold uppercase text-slate-600">{item.decision}</span>
                  </div>
                  {(item.previous_value || item.original_value) && (
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Original: <span className="line-through">{item.previous_value || item.original_value}</span>
                    </p>
                  )}
                  <p className="mt-0.5 text-[#191B23]">
                    Selected: <strong>{item.final_value}</strong>
                  </p>
                  {(item.source || item.quote) && (
                    <p className="mt-0.5 text-[11px] text-[#475569]">
                      Source: {item.source || `"${item.quote}"`}
                    </p>
                  )}
                  {item.original_quote && (
                    <p className="mt-1 text-[11px] text-slate-600">
                      Earlier evidence: &ldquo;{item.original_quote}&rdquo; ({item.original_source_message ?? "source"})
                    </p>
                  )}
                  {item.reply_quote && (
                    <p className="mt-1 text-[11px] text-slate-600">
                      Selected evidence: &ldquo;{item.reply_quote}&rdquo; ({item.reply_source_message ?? "source"})
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[#434655]">No explicit conflict resolutions recorded on this version yet. Receipt generated statelessly from current version data.</p>
          )}
        </div>
      )}
    </div>
  );
}

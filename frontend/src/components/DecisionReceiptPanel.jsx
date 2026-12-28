import { useState } from "react";
import { FileCheck2, ShieldAlert, X } from "lucide-react";
import { generateDecisionReceipt } from "../api";

export default function DecisionReceiptPanel({ currentVersion, previousVersion = null, onReceiptGenerated }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);

  if (!currentVersion) return null;

  async function handleGenerate() {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const data = await generateDecisionReceipt({
        after: currentVersion,
        before: previousVersion,
      });
      setReceipt(data);
      onReceiptGenerated?.(data);
    } catch (err) {
      setError(err?.message || "Could not generate decision receipt.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="no-print mt-4 space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#0A0A0A]">Decision receipt (v{currentVersion.number})</h3>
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
            {loading ? "Generating…" : receipt ? "Regenerate receipt" : "Generate decision receipt"}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-semibold text-red-900">
          {error}
        </p>
      )}

      {receipt && (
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
              {receipt.receipts.map((item) => (
                <li key={item.key} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[#0A0A0A] capitalize">{item.topic.replace(/_/g, " ")}</strong>
                    <span className="text-[10px] font-bold uppercase text-slate-600">{item.decision}</span>
                  </div>
                  <p className="mt-0.5 text-[#191B23]">{item.final_value}</p>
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

import { useState } from "react";
import { FileText, RefreshCw } from "lucide-react";
import { generateChangePacket } from "../api";

export default function ChangePacketPanel({ earlier, later }) {
  const [proposedCost, setProposedCost] = useState("");
  const [proposedTime, setProposedTime] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [packet, setPacket] = useState(null);

  async function handleGenerate() {
    setLoading(true);
    setError("");
    try {
      const data = await generateChangePacket({
        before: earlier,
        after: later,
        proposed_cost: proposedCost || null,
        proposed_time: proposedTime || null,
      });
      setPacket(data);
    } catch (err) {
      setError(err?.message || "Could not generate change packet.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
          <h4 className="text-sm font-bold text-[#0A0A0A]">
            Scope-change packet (v{earlier.number} → v{later.number})
          </h4>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={handleGenerate}
          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3.5 text-xs font-semibold text-white hover:bg-[#191B23] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          {loading ? "Generating…" : packet ? "Refresh packet" : "Generate change packet"}
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <input
          type="text"
          aria-label="Optional proposed cost estimate"
          placeholder="Proposed cost (leave blank for 'not estimated')"
          value={proposedCost}
          onChange={(e) => setProposedCost(e.target.value)}
          className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none"
        />
        <input
          type="text"
          aria-label="Optional proposed time estimate"
          placeholder="Proposed time (leave blank for 'not estimated')"
          value={proposedTime}
          onChange={(e) => setProposedTime(e.target.value)}
          className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-semibold text-red-900">
          {error}
        </p>
      )}

      {packet && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 font-semibold text-[#191B23]">
              Cost: {packet.proposed_cost}
            </span>
            <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 font-semibold text-[#191B23]">
              Time: {packet.proposed_time}
            </span>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-900">
              Baseline mutated: {packet.baseline_mutated ? "Yes" : "No"}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-4">
            {[
              ["Added", packet.added],
              ["Removed", packet.removed],
              ["Changed", packet.changed],
              ["Conflicting", packet.conflicting],
            ].map(([label, list]) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-white p-2">
                <p className="font-bold text-[#0A0A0A]">{label} ({list.length})</p>
                {list.length ? (
                  <ul className="mt-1 space-y-1 text-[11px] text-[#434655]">
                    {list.map((it) => (
                      <li key={`${label}-${it.key}`}>
                        <span className="font-semibold text-[#191B23]">{it.topic}</span>
                        {it.after_value ? `: ${it.after_value}` : it.before_value ? `: ${it.before_value}` : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">None</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import { AlertCircle, AlertTriangle, Info, ListOrdered, ShieldAlert } from "lucide-react";

const LEVELS = ["low", "medium", "high"];
const CHIP_META = {
  low: { label: "Low", Icon: Info, cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  medium: { label: "Medium", Icon: AlertCircle, cls: "border-amber-300 bg-amber-50 text-amber-900" },
  high: { label: "High", Icon: AlertTriangle, cls: "border-red-300 bg-red-50 text-red-900" },
};

function Chip({ level }) {
  const meta = CHIP_META[level];
  if (!meta) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
        Not assessed
      </span>
    );
  }
  const Icon = meta.Icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.cls}`}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function CriticalPath({ items }) {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  return (
    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
      <div className="flex items-center gap-2">
        <ListOrdered className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
        <h3 className="text-sm font-bold text-[#0A0A0A]">Critical path</h3>
      </div>
      {!sorted.length ? (
        <p className="mt-1.5 text-xs text-[#434655]">No blocking decisions reported.</p>
      ) : (
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs text-[#191B23]">
          {sorted.map((c, i) => (
            <li key={c.topic}>
              {i === 0 && (
                <span className="mr-1.5 rounded bg-[#0A0A0A] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  Answer first
                </span>
              )}
              <strong>{c.topic}</strong> unblocks {c.unblocks.length} item{c.unblocks.length === 1 ? "" : "s"}: {c.unblocks.join(", ")}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function RiskList({ risks }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <ShieldAlert className="h-4 w-4 text-red-700" aria-hidden="true" />
        <h3 className="text-sm font-bold text-[#0A0A0A]">Risks</h3>
      </div>
      {!risks.length ? (
        <p className="mt-2 text-xs text-[#434655]">No risks reported.</p>
      ) : (
        <ul className="mt-2.5 space-y-2.5 text-xs leading-relaxed text-[#191B23]">
          {risks.map((r) => (
            <li key={r.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Chip level={r.severity} />
                <strong className="text-[#0A0A0A]">{r.title}</strong>
              </div>
              <p className="mt-1 text-[#434655]">
                {r.why}
                {r.quotes?.length ? ` Triggered by: ${r.quotes.map((q) => `“${q}”`).join(", ")}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Each chip shows the highest level among the relationships with that effect, with its reason.
export function ScopeImpactPanel({ edges }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-bold text-[#0A0A0A]">Scope impact</h3>
      <ul className="mt-2.5 space-y-2.5 text-xs text-[#191B23]">
        {["cost", "timeline", "complexity"].map((effect) => {
          const top = edges
            .filter((e) => e.effect === effect)
            .sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level))[0];
          return (
            <li key={effect} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="capitalize text-[#0A0A0A]">{effect}</strong>
                <Chip level={top?.level} />
              </div>
              <p className="mt-1 text-[#434655]">{top?.why ?? "No information yet."}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

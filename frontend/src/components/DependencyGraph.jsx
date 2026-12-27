import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

export const STATE = {
  confirmed: "✓ Confirmed",
  unclear: "? Unclear",
  missing: "○ Missing",
  excluded: "✕ Excluded",
  implied: "↳ Implied",
};

const STATE_STYLE = {
  confirmed: { stroke: "#15803D", fill: "#F0FDF4", text: "#14532D" },
  unclear: { stroke: "#B45309", fill: "#FFFBEB", text: "#78350F" },
  missing: { stroke: "#B91C1C", fill: "#FEF2F2", text: "#7F1D1D" },
  excluded: { stroke: "#0F172A", fill: "#F1F5F9", text: "#0F172A" },
  implied: { stroke: "#475569", fill: "#FFFFFF", text: "#334155" },
};

export function evidenceText(node, nodes) {
  if (node.state === "implied") {
    const source = nodes.find((n) => n.id === node.implied_by)?.quote ?? node.implied_by;
    return `Implied by “${source}”. Not stated directly by the client.`;
  }
  return node.quote ? `“${node.quote}”` : "No quote in the request.";
}

const COLUMNS = ["decision", "feature", "consequence"];

export default function DependencyGraph({ nodes, edges }) {
  const [selectedId, setSelectedId] = useState(null);
  const panel = useRef(null);
  const opener = useRef(null);
  useEffect(() => {
    if (selectedId) panel.current?.focus();
  }, [selectedId]);

  const place = {};
  const counts = [0, 0, 0];
  for (const n of nodes) {
    const column = Math.max(0, COLUMNS.indexOf(n.kind));
    place[n.id] = { x: 10 + column * 295, y: 36 + counts[column]++ * 88 };
  }
  const height = 40 + Math.max(1, ...counts) * 88;
  const selected = nodes.find((n) => n.id === selectedId);
  const outgoing = edges.filter((e) => e.from === selectedId);
  const incoming = edges.filter((e) => e.to === selectedId);

  function open(id, element) {
    opener.current = element;
    setSelectedId(id);
  }
  function close() {
    setSelectedId(null);
    requestAnimationFrame(() => opener.current?.focus());
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <svg
          width="820"
          height={height}
          role="group"
          aria-label="Dependency graph: decisions, features, consequences"
          className="mx-auto block max-w-full"
          viewBox={`0 0 820 ${height}`}
        >
          {["Decisions", "Features", "Consequences"].map((t, i) => (
            <text key={t} x={10 + i * 295} y="18" fontSize="13" fontWeight="700" fill="#0A0A0A">
              {t}
            </text>
          ))}
          <defs>
            <marker id="dep-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill="#475569" />
            </marker>
            {nodes.map((n) => (
              <clipPath key={`clip-${n.id}`} id={`dep-clip-${n.id}`}>
                <rect x={place[n.id].x + 8} y={place[n.id].y + 4} width="194" height="52" rx="4" />
              </clipPath>
            ))}
          </defs>
          {edges.map((e, i) => {
            const a = place[e.from];
            const b = place[e.to];
            if (!a || !b) return null;
            const x1 = a.x + 210;
            const y1 = a.y + 30;
            const x2 = b.x;
            const y2 = b.y + 30;
            const mx = x1 + (x2 - x1) * 0.45;
            const my = y1 + (y2 - y1) * 0.45;
            const isHighlighted = selectedId && (e.from === selectedId || e.to === selectedId);
            return (
              <g key={i}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isHighlighted ? "#0876ed" : "#64748b"}
                  strokeWidth={isHighlighted ? 2.2 : 1.3}
                  markerEnd="url(#dep-arrow)"
                />
                <rect x={mx - 26} y={my - 9} width="52" height="16" rx="8" fill="#F8FAFC" stroke={isHighlighted ? "#0876ed" : "#cbd5e1"} strokeWidth="0.8" />
                <text x={mx} y={my + 3} textAnchor="middle" fontSize="10" fontWeight="600" fill={isHighlighted ? "#0876ed" : "#334155"}>
                  {e.relation}
                </text>
              </g>
            );
          })}
          {nodes.map((n) => {
            const st = STATE_STYLE[n.state] ?? STATE_STYLE.implied;
            const isSelected = n.id === selectedId;
            return (
              <g
                key={n.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${n.label}, ${STATE[n.state]?.slice(2) ?? n.state}`}
                className="group cursor-pointer outline-none"
                onClick={(e) => open(n.id, e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    open(n.id, e.currentTarget);
                  }
                }}
              >
                <rect
                  x={place[n.id].x}
                  y={place[n.id].y}
                  width="210"
                  height="60"
                  rx="10"
                  fill={st.fill}
                  stroke={isSelected ? "#0876ed" : st.stroke}
                  strokeWidth={isSelected ? 3 : 1.6}
                  strokeDasharray={n.state === "implied" ? "6 4" : undefined}
                  className="group-focus-visible:stroke-[#0876ed] group-focus-visible:stroke-[3.5px]"
                />
                <g clipPath={`url(#dep-clip-${n.id})`}>
                  <text x={place[n.id].x + 12} y={place[n.id].y + 25} fontSize="13" fontWeight="700" fill="#0A0A0A">
                    {n.label}
                  </text>
                  <text x={place[n.id].x + 12} y={place[n.id].y + 45} fontSize="11.5" fontWeight="600" fill={st.text}>
                    {STATE[n.state] ?? n.state}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {!selected && (
        <p className="text-center text-xs text-[#434655]">
          Click or press Enter on any node to inspect its evidence and dependencies.
        </p>
      )}

      {selected && (
        <aside
          ref={panel}
          tabIndex={-1}
          aria-label={`Details for ${selected.label}`}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
          className="rounded-xl border border-slate-300 bg-white p-4 text-sm shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-[#0A0A0A]">
              {selected.label} · <span className="font-semibold text-[#434655]">{STATE[selected.state] ?? selected.state}</span>
            </h4>
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 px-3 text-xs font-semibold text-[#191B23] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Close
            </button>
          </div>
          <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[#191B23]">
            {evidenceText(selected, nodes)}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#434655]">Why it matters</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[#191B23]">
                {[...outgoing, ...incoming].length
                  ? [...outgoing, ...incoming].map((e, i) => <li key={i}>{e.why}</li>)
                  : <li>No linked relationships yet.</li>}
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#434655]">Unblocks</p>
              <p className="mt-1 text-xs text-[#191B23]">
                {outgoing.map((e) => nodes.find((n) => n.id === e.to)?.label).filter(Boolean).join(", ") || "Nothing further."}
              </p>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

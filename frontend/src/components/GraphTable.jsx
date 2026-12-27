import { STATE, evidenceText } from "./DependencyGraph";

export default function GraphTable({ nodes, edges }) {
  const find = (id) => nodes.find((n) => n.id === id);
  const describe = (id) => {
    const n = find(id);
    if (!n) return id;
    return (
      <>
        <strong className="text-[#0A0A0A]">{n.label}</strong>
        <br />
        <span className="text-xs font-semibold text-[#434655]">{STATE[n.state] ?? n.state}</span>
        <span className="text-xs text-[#434655]"> — {evidenceText(n, nodes)}</span>
      </>
    );
  };
  const orphans = nodes.filter((n) => !edges.some((e) => e.from === n.id || e.to === n.id));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse overflow-hidden rounded-xl bg-white text-left text-sm">
        <caption className="mb-2 text-left text-xs font-bold uppercase tracking-wide text-[#434655]">
          Relationships ({edges.length})
        </caption>
        <thead className="bg-slate-100 text-xs font-bold uppercase tracking-wide text-[#191B23]">
          <tr>
            {["From", "Relation", "To", "Effect", "Why"].map((h) => (
              <th key={h} scope="col" className="border border-slate-200 px-3 py-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {edges.map((e, i) => (
            <tr key={i} className="hover:bg-slate-50">
              <td className="border border-slate-200 px-3 py-2.5 align-top">{describe(e.from)}</td>
              <td className="border border-slate-200 px-3 py-2.5 align-top">
                <span className="rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-[#191B23]">
                  {e.relation}
                </span>
              </td>
              <td className="border border-slate-200 px-3 py-2.5 align-top">{describe(e.to)}</td>
              <td className="border border-slate-200 px-3 py-2.5 align-top text-xs font-semibold capitalize text-[#191B23]">
                {e.effect}: {e.level}
              </td>
              <td className="border border-slate-200 px-3 py-2.5 align-top text-xs text-[#434655]">{e.why}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {orphans.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-[#434655]">
          {orphans.map((n) => (
            <li key={n.id}>No relationships: {describe(n.id)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

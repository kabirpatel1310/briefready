export default function WorkspaceOverview({ brief, analysis, conflicts, approved, versionNumber, readiness }) {
  const confirmed=(analysis?.claims??[]).filter(c=>c.label==="confirmed").length;
  const metrics=[["Evidence-backed",confirmed],["Open decisions",(analysis?.missing??[]).length+(analysis?.claims??[]).filter(c=>c.label==="unclear").length],["Conflicts",conflicts],["Readiness blockers",readiness?.blocker_count??"—"]];
  return <section aria-label="Project overview" className="no-print mx-auto max-w-6xl px-4 sm:px-6">
    <div className="rounded-[24px] border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-xs font-semibold text-blue-800">Project workspace · v{versionNumber}</p><h2 className="mt-1 text-xl font-extrabold text-slate-950 break-words">{brief?.title||"Project brief"}</h2></div>
        <span className="rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-slate-800">{approved?"Approved scope":"Draft scope"}</span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{metrics.map(([label,val])=><div key={label} className="min-w-0 rounded-xl border border-blue-100 bg-white/90 p-3"><dt className="text-xs font-medium text-slate-600">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums text-slate-950">{val}</dd></div>)}</dl>
      <nav aria-label="Workspace shortcuts" className="mt-4 flex flex-wrap gap-2">{[["readiness-heading","Readiness"],["review-heading","Evidence review"],["history-heading","Versions"],["dependency-heading","Dependencies"],["export-heading","Exports"]].map(([id,label])=><button key={id} type="button" onClick={()=>{const el=document.getElementById(id);if(el){el.scrollIntoView({block:"start"});el.setAttribute("tabindex","-1");el.focus({preventScroll:true});}}} className="rounded-full border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-700">{label}</button>)}</nav>
    </div>
  </section>;
}

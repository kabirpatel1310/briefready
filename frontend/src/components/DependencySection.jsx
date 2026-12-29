import { lazy, Suspense, useState } from "react";
import { AlertTriangle, GitBranch, Table2 } from "lucide-react";
import { dependencyMock } from "../mock/dependencyMock";
import { CriticalPath, RiskList, ScopeImpactPanel } from "./ImpactPanels";
import ImpactSandboxPanel from "./ImpactSandboxPanel";
import { inspectGraphIntegrity } from "../utils/graphChecks.js";

const DependencyGraph = lazy(() => import("./DependencyGraph"));
const GraphTable = lazy(() => import("./GraphTable"));

export default function DependencySection({
  projectId = null,
  revision = null,
  analysis,
  approved = false,
  currentVersionId = null,
  currentVersionNumber = 1,
  onProposalCreated,
  onAcceptProposal,
  onRejectProposal,
}) {
  const [table, setTable] = useState(false);
  const missingRestoredGraph = Boolean(analysis?.restored && !analysis?.dependency_graph);
  const mock = !analysis?.dependency_graph && !missingRestoredGraph;
  const data = mock ? dependencyMock : analysis;
  const { nodes = [], edges = [] } = data?.dependency_graph ?? { nodes: [], edges: [] };
  const integrity = inspectGraphIntegrity(nodes, edges);

  if (missingRestoredGraph) {
    return (
      <section
        aria-labelledby="dependency-heading"
        className="no-print mx-auto max-w-6xl px-4 py-4 text-sm sm:px-6"
      >
        <div className="rounded-[20px] border border-slate-200 bg-white px-5 py-4 text-xs text-[#434655] shadow-xs">
          <h2 id="dependency-heading" className="text-sm font-extrabold text-[#0A0A0A]">
            Decisions and dependencies
          </h2>
          <p className="mt-1">
            Dependency data unavailable for this older version — re-analyze to refresh.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="dependency-heading"
      className="no-print mx-auto max-w-6xl px-4 py-6 text-sm sm:px-6"
    >
      <div className="instantly-shadow space-y-5 rounded-[24px] border border-[#E2E8F0] bg-white p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                <GitBranch className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 id="dependency-heading" className="text-lg font-extrabold tracking-tight text-[#0A0A0A]">
                Decisions and dependencies
              </h2>
              {mock && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-900">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Sample data
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-[#434655] sm:text-sm">
              See which missing decisions block features and which requirements are only implied by client quotes.
            </p>
          </div>

          <button
            type="button"
            aria-pressed={table}
            onClick={() => setTable((t) => !t)}
            className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${
              table
                ? "border-[#0A0A0A] bg-[#0A0A0A] text-white"
                : "border-slate-300 bg-white text-[#191B23] hover:border-[#2563EB]/60 hover:bg-[#F8FAFC]"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            {table ? "Showing table view" : "Table view"}
          </button>
        </div>

        {mock && (
          <div role="note" className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p>
              <strong>Sample data:</strong> This dependency graph shows an illustrative Android and iOS app with login and payments. It is <strong>not</strong> extracted from your request. Live graph data requires backend support for <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">dependency_graph</code>.
            </p>
          </div>
        )}

        <CriticalPath items={data.critical_path ?? []} />

        {integrity.hasCycle && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>Circular dependency detected:</strong> {integrity.cycleNodes.join(", ")}. Dependency ordering may be incomplete until reviewed.
            </p>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 sm:p-4">
          <Suspense fallback={<p role="status" className="text-xs text-[#434655]">Loading graph…</p>}>
            {table ? <GraphTable nodes={nodes} edges={edges} /> : <DependencyGraph nodes={nodes} edges={edges} />}
          </Suspense>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <RiskList risks={data.risks ?? []} />
          <ScopeImpactPanel edges={edges} />
        </div>

        <ImpactSandboxPanel
          projectId={projectId}
          revision={revision}
          analysis={analysis}
          approved={approved}
          currentVersionId={currentVersionId}
          currentVersionNumber={currentVersionNumber}
          onProposalCreated={onProposalCreated}
          onAcceptProposal={onAcceptProposal}
          onRejectProposal={onRejectProposal}
        />
      </div>
    </section>
  );
}

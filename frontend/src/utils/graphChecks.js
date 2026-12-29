// Lightweight graph integrity checks for DependencySection.
// Never mutates or deletes nodes/edges — only reports cycles and dangling references.
export function inspectGraphIntegrity(nodes = [], edges = []) {
  const nodeIds = new Set((nodes || []).map((n) => n?.id).filter(Boolean));
  const danglingEdges = [];
  const adj = new Map();
  const seenEdge = new Set();
  let duplicateEdges = 0;

  for (const e of edges || []) {
    if (!e) continue;
    const sig = `${e.from}->${e.to}:${e.relation || ""}`;
    if (seenEdge.has(sig)) duplicateEdges += 1;
    seenEdge.add(sig);

    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) {
      danglingEdges.push(e);
      continue;
    }
    if (!adj.has(e.from)) adj.set(e.from, []);
    adj.get(e.from).push(e.to);
  }

  const state = new Map(); // 0/undefined = unvisited, 1 = visiting, 2 = visited
  const cycleNodes = new Set();

  function dfs(id) {
    state.set(id, 1);
    for (const next of adj.get(id) || []) {
      const st = state.get(next) || 0;
      if (st === 1) {
        cycleNodes.add(id);
        cycleNodes.add(next);
      } else if (st === 0) {
        dfs(next);
      }
    }
    state.set(id, 2);
  }

  for (const id of nodeIds) {
    if ((state.get(id) || 0) === 0) dfs(id);
  }

  return {
    hasCycle: cycleNodes.size > 0,
    cycleNodes: [...cycleNodes],
    danglingEdges,
    duplicateEdges,
  };
}

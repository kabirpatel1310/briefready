// Project-scoped scope-change proposal persistence in localStorage.
const KEY = "briefready.proposals.v1";

function readAll() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function writeAll(data) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function listProposals(projectId) {
  if (!projectId) return [];
  const list = readAll()[projectId];
  return Array.isArray(list) ? list : [];
}

export function saveProposals(projectId, proposals) {
  if (!projectId) return false;
  const all = readAll();
  all[projectId] = Array.isArray(proposals) ? proposals : [];
  return writeAll(all);
}

export function deleteProposalsForProject(projectId) {
  if (!projectId) return;
  const all = readAll();
  delete all[projectId];
  writeAll(all);
}

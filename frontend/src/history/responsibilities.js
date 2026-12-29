// Project-scoped lightweight responsibility tracking stored in localStorage.
// Completion is a recorded user action, not independently verified proof.
const KEY = "briefready.responsibilities.v1";

function genId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `resp-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `resp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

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

export function listResponsibilities(projectId) {
  if (!projectId) return [];
  const list = readAll()[projectId];
  return Array.isArray(list) ? list : [];
}

export function addResponsibility(projectId, { description, assigned_to = "client", due_date = "" } = {}) {
  const clean = String(description || "").trim().slice(0, 200);
  if (!projectId || !clean) return { ok: false, error: "Enter a responsibility description." };
  const allowedSides = new Set(["client", "freelancer", "shared", "unassigned"]);
  const side = allowedSides.has(assigned_to) ? assigned_to : "unassigned";
  const now = new Date().toISOString();
  const item = {
    responsibility_id: genId(),
    project_id: projectId,
    description: clean,
    assigned_to: side,
    status: "not_started",
    due_date: String(due_date || "").trim().slice(0, 32),
    created_at: now,
    updated_at: now,
  };
  const all = readAll();
  const next = [item, ...(Array.isArray(all[projectId]) ? all[projectId] : [])];
  all[projectId] = next;
  if (!writeAll(all)) return { ok: false, error: "Could not save responsibility in this browser." };
  return { ok: true, item, items: next };
}

export function updateResponsibilityStatus(projectId, responsibilityId, status) {
  const allowed = new Set(["not_started", "in_progress", "completed", "blocked"]);
  if (!projectId || !allowed.has(status)) return { ok: false };
  const all = readAll();
  const list = Array.isArray(all[projectId]) ? all[projectId] : [];
  const next = list.map((r) =>
    r.responsibility_id === responsibilityId
      ? { ...r, status, updated_at: new Date().toISOString() }
      : r
  );
  all[projectId] = next;
  if (!writeAll(all)) return { ok: false };
  return { ok: true, items: next };
}

export function deleteResponsibility(projectId, responsibilityId) {
  if (!projectId) return [];
  const all = readAll();
  const next = (Array.isArray(all[projectId]) ? all[projectId] : []).filter(
    (r) => r.responsibility_id !== responsibilityId
  );
  all[projectId] = next;
  writeAll(all);
  return next;
}

export function deleteResponsibilitiesForProject(projectId) {
  if (!projectId) return;
  const all = readAll();
  delete all[projectId];
  writeAll(all);
}

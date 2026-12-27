// Version history and projects live only in this browser's localStorage. Nothing here touches the network.
const KEY = "briefready.history.v1";
const PROJECTS_KEY = "briefready.projects.v1";
const ACTIVE_PROJECT_KEY = "briefready.activeProject.v1";
const SIDEBAR_KEY = "briefready.sidebarOpen.v1";
const MAX_CHARS = 4_000_000;

function readRawSnapshots() {
  try {
    const data = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    return Array.isArray(data)
      ? data.filter((s) => s && typeof s.version_id === "string" && Number.isInteger(s.number))
      : [];
  } catch {
    return [];
  }
}

function writeRawSnapshots(list) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

function readRawProjects() {
  try {
    const data = JSON.parse(window.localStorage.getItem(PROJECTS_KEY) || "[]");
    return Array.isArray(data)
      ? data.filter((p) => p && typeof p.project_id === "string" && typeof p.name === "string")
      : [];
  } catch {
    return [];
  }
}

function writeRawProjects(list) {
  try {
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// Ensures at least one project exists and migrates any ungrouped snapshots into "Untitled project".
function ensureProjects() {
  let projects = readRawProjects();
  const snapshots = readRawSnapshots();
  const hasUngrouped = snapshots.some((s) => !s.project_id);

  if (projects.length === 0) {
    const now = new Date().toISOString();
    const defaultProject = {
      project_id: crypto.randomUUID(),
      name: "Untitled project",
      created_at: now,
      updated_at: now,
    };
    projects = [defaultProject];
    writeRawProjects(projects);
    try {
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, defaultProject.project_id);
    } catch {
      // ignore
    }
  }

  if (hasUngrouped) {
    const targetId = projects[0].project_id;
    const migrated = snapshots.map((s) => (s.project_id ? s : { ...s, project_id: targetId }));
    writeRawSnapshots(migrated);
  }

  return projects;
}

export function listProjects() {
  const projects = ensureProjects();
  return [...projects].sort((a, b) => Date.parse(b.updated_at || b.created_at || 0) - Date.parse(a.updated_at || a.created_at || 0));
}

export function getActiveProjectId() {
  const projects = ensureProjects();
  try {
    const stored = window.localStorage.getItem(ACTIVE_PROJECT_KEY);
    if (stored && projects.some((p) => p.project_id === stored)) {
      return stored;
    }
  } catch {
    // ignore
  }
  const fallback = projects[0].project_id;
  try {
    window.localStorage.setItem(ACTIVE_PROJECT_KEY, fallback);
  } catch {
    // ignore
  }
  return fallback;
}

export function setActiveProjectId(projectId) {
  const projects = ensureProjects();
  if (!projects.some((p) => p.project_id === projectId)) return false;
  try {
    window.localStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
    return true;
  } catch {
    return false;
  }
}

export function createProject(name = "") {
  const projects = ensureProjects();
  const trimmed = String(name || "").trim().slice(0, 80);
  const finalName = trimmed || `Project ${projects.length + 1}`;
  const now = new Date().toISOString();
  const project = {
    project_id: crypto.randomUUID(),
    name: finalName,
    created_at: now,
    updated_at: now,
  };
  writeRawProjects([project, ...projects]);
  setActiveProjectId(project.project_id);
  return project;
}

export function renameProject(projectId, name) {
  const trimmed = String(name || "").trim().slice(0, 80);
  if (!trimmed) return null;
  const projects = ensureProjects();
  const idx = projects.findIndex((p) => p.project_id === projectId);
  if (idx === -1) return null;
  const updated = { ...projects[idx], name: trimmed, updated_at: new Date().toISOString() };
  projects[idx] = updated;
  writeRawProjects(projects);
  return updated;
}

export function deleteProject(projectId) {
  let projects = ensureProjects();
  const remaining = projects.filter((p) => p.project_id !== projectId);
  const remainingSnapshots = readRawSnapshots().filter((s) => s.project_id !== projectId);
  writeRawSnapshots(remainingSnapshots);

  let nextActiveId;
  if (remaining.length === 0) {
    const now = new Date().toISOString();
    const fresh = {
      project_id: crypto.randomUUID(),
      name: "Untitled project",
      created_at: now,
      updated_at: now,
    };
    writeRawProjects([fresh]);
    nextActiveId = fresh.project_id;
  } else {
    writeRawProjects(remaining);
    const currentActive = getActiveProjectId();
    nextActiveId = currentActive === projectId || !remaining.some((p) => p.project_id === currentActive)
      ? remaining[0].project_id
      : currentActive;
  }
  try {
    window.localStorage.setItem(ACTIVE_PROJECT_KEY, nextActiveId);
  } catch {
    // ignore
  }
  return nextActiveId;
}

export function getSidebarOpen() {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_KEY);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // ignore
  }
  // Collapse by default on narrow/mobile screens.
  return typeof window !== "undefined" ? window.innerWidth >= 1024 : true;
}

export function setSidebarOpen(open) {
  try {
    window.localStorage.setItem(SIDEBAR_KEY, open ? "true" : "false");
  } catch {
    // ignore
  }
}

// Oldest first, scoped to the given (or active) project.
export function listSnapshots(projectId = getActiveProjectId()) {
  return readRawSnapshots().filter((s) => s.project_id === projectId);
}

// Pass a draft's version_id to update it; leave it out to create the next version within the project.
export function saveSnapshot(snapshot, projectId = getActiveProjectId()) {
  const all = readRawSnapshots();
  const projectVersions = all.filter((s) => s.project_id === projectId);
  const others = all.filter((s) => s.project_id !== projectId);

  const index = projectVersions.findIndex((s) => s.version_id === snapshot.version_id);
  const existing = projectVersions[index];
  if (existing?.status === "approved") {
    return { ok: false, error: "An approved version is locked. Save the change as a new draft." };
  }

  const now = new Date().toISOString();
  const saved = {
    ...snapshot,
    project_id: projectId,
    version_id: existing?.version_id ?? crypto.randomUUID(),
    number: existing?.number ?? (projectVersions.at(-1)?.number ?? 0) + 1,
    created_at: existing?.created_at ?? now,
    status: snapshot.status === "approved" ? "approved" : "draft",
  };
  if (existing) projectVersions[index] = saved;
  else projectVersions.push(saved);

  const combined = [...others, ...projectVersions];
  const json = JSON.stringify(combined);
  if (json.length > MAX_CHARS) {
    return {
      ok: false,
      error: "History storage limit reached in this browser. Existing versions were kept — export or remove older projects to free space.",
    };
  }

  if (!writeRawSnapshots(combined)) {
    return {
      ok: false,
      error: "This browser could not save version history (storage may be full). Existing versions were kept.",
    };
  }

  // Touch project's updated_at
  const projects = ensureProjects();
  const pIdx = projects.findIndex((p) => p.project_id === projectId);
  if (pIdx !== -1) {
    projects[pIdx] = { ...projects[pIdx], updated_at: now };
    writeRawProjects(projects);
  }

  return { ok: true, snapshot: JSON.parse(JSON.stringify(saved)) };
}

export function clearSnapshots(projectId = getActiveProjectId()) {
  const others = readRawSnapshots().filter((s) => s.project_id !== projectId);
  return writeRawSnapshots(others);
}

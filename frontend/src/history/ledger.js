// Project-scoped Decision Ledger stored in localStorage.
// Tracks real decision events alongside existing version history without fabricating past events.
export const LEDGER_SCHEMA_VERSION = 1;
const KEY = "briefready.ledger.v1";
const MAX_CHARS = 1_000_000;

const norm = (v) => String(v ?? "").trim().toLowerCase();
const slug = (v) => norm(v).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48) || "item";

function genId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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
    const json = JSON.stringify(data);
    if (json.length > MAX_CHARS) return { ok: false, error: "Decision Ledger storage limit reached." };
    window.localStorage.setItem(KEY, json);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save Decision Ledger in this browser." };
  }
}

export function makeRequirementId(topic, quoteOrValue = "") {
  const t = slug(topic || "general");
  const q = slug(quoteOrValue || "");
  return q && q !== "item" ? `req:${t}:${q}` : `req:${t}`;
}

export function listLedgerEvents(projectId) {
  if (!projectId) return [];
  const all = readAll();
  const bucket = all[projectId];
  if (!bucket || !Array.isArray(bucket.events)) return [];
  return bucket.events;
}

export function recordLedgerEvent(projectId, event) {
  if (!projectId || !event || !event.type) return { ok: false, skipped: true };
  const all = readAll();
  const bucket = all[projectId] || { schema_version: LEDGER_SCHEMA_VERSION, events: [] };
  const events = Array.isArray(bucket.events) ? bucket.events : [];

  // Duplicate prevention: skip if an event with the same dedupe_key already exists.
  if (event.dedupe_key && events.some((e) => e.dedupe_key === event.dedupe_key)) {
    return { ok: true, duplicate: true, events };
  }

  const record = {
    event_id: genId(),
    project_id: projectId,
    requirement_id: event.requirement_id || null,
    topic: event.topic ? String(event.topic) : null,
    type: String(event.type),
    summary: String(event.summary || event.type),
    previous_value: event.previous_value != null ? String(event.previous_value).slice(0, 500) : null,
    new_value: event.new_value != null ? String(event.new_value).slice(0, 500) : null,
    quote: event.quote != null ? String(event.quote).slice(0, 500) : null,
    start: Number.isInteger(event.start) && event.start >= 0 ? event.start : null,
    end: Number.isInteger(event.end) && event.end >= 0 ? event.end : null,
    version_id: event.version_id ? String(event.version_id) : null,
    version_number: Number.isInteger(event.version_number) ? event.version_number : null,
    actor: event.actor || "local_user",
    receipt_ref: event.receipt_ref || null,
    dedupe_key: event.dedupe_key || null,
    timestamp: event.timestamp || new Date().toISOString(),
  };

  const nextEvents = [...events, record];
  all[projectId] = { schema_version: LEDGER_SCHEMA_VERSION, events: nextEvents };
  const saved = writeAll(all);
  if (!saved.ok) return { ok: false, error: saved.error };
  return { ok: true, event: record, events: nextEvents };
}

export function clearLedgerEvents(projectId) {
  if (!projectId) return true;
  const all = readAll();
  delete all[projectId];
  return writeAll(all).ok;
}

export function deleteLedgerForProject(projectId) {
  return clearLedgerEvents(projectId);
}

export function buildLedgerEntries({
  analysis = null,
  brief = null,
  questions = [],
  versions = [],
  events = [],
  readiness = null,
} = {}) {
  const claims = [...(analysis?.claims ?? []), ...(analysis?.excluded ?? [])];
  const fields = brief?.fields ?? [];
  const blockers = readiness?.blockers ?? [];
  const edges = analysis?.dependency_graph?.edges ?? [];
  const nodes = analysis?.dependency_graph?.nodes ?? [];
  const coverageByTopic = new Map(
    (Array.isArray(analysis?.requirement_coverage) ? analysis.requirement_coverage : [])
      .filter((c) => c?.topic)
      .map((c) => [norm(c.topic).replace(/\s+/g, "_"), c])
  );
  const latestVersion = versions.at(-1) ?? null;

  const byId = new Map();

  for (const c of claims) {
    const topic = norm(c.topic || "general").replace(/\s+/g, "_");
    const reqId = makeRequirementId(topic, c.quote || c.text);
    const isExcluded = norm(c.label) === "excluded";
    const isMultiItem = topic === "platform" || topic === "platforms" || topic === "features" || topic === "integrations";
    // Never overwrite an excluded or multi-item entry with the included scalar brief field value
    // (fixes Decision Ledger showing "Android" on the excluded "iOS" entry).
    const matchingField = isExcluded ? null : fields.find((f) => norm(f.name).replace(/\s+/g, "_") === topic);
    const isEdited = !isExcluded && (Boolean(matchingField?.edited) || matchingField?.status === "manual");
    const displayValue = isExcluded
      ? (c.text || c.quote || "")
      : isMultiItem
      ? (c.text || c.quote || matchingField?.value || "")
      : (matchingField?.value || c.quote || c.text || "");
    const linkedQuestions = questions.filter((q) => norm(q.topic).replace(/\s+/g, "_") === topic);
    const linkedBlockers = blockers.filter((b) => norm(b.linked_topic).replace(/\s+/g, "_") === topic);
    const linkedNodeIds = new Set(
      nodes.filter((n) => norm(n.label).includes(topic.replace(/_/g, " ")) || norm(n.id) === topic).map((n) => n.id)
    );
    const linkedEdges = edges.filter((e) => linkedNodeIds.has(e.from) || linkedNodeIds.has(e.to));
    const reqEvents = events.filter(
      (ev) => ev.requirement_id === reqId || (ev.topic && norm(ev.topic).replace(/\s+/g, "_") === topic)
    );

    byId.set(reqId, {
      requirement_id: reqId,
      topic,
      title: matchingField?.name || topic.replace(/_/g, " "),
      value: displayValue,
      classification: isEdited ? "manual" : c.label || "unclear",
      quote: isEdited ? null : (c.quote ?? null),
      start: Number.isInteger(c.start) && c.start >= 0 ? c.start : null,
      end: Number.isInteger(c.end) && c.end >= 0 ? c.end : null,
      user_edited: isEdited,
      version_number: latestVersion?.number ?? null,
      version_status: latestVersion?.status ?? "draft",
      coverage_status: coverageByTopic.get(topic)?.status ?? null,
      questions: linkedQuestions,
      blockers: linkedBlockers,
      dependencies: linkedEdges,
      events: reqEvents,
    });
  }

  // Include edited brief fields that had no matching extracted claim.
  for (const f of fields) {
    const topic = norm(f.name).replace(/\s+/g, "_");
    const already = [...byId.values()].some((e) => e.topic === topic);
    if (already) continue;
    if (!f.edited && norm(f.value) === "to be confirmed") continue;
    const reqId = makeRequirementId(topic, f.value);
    byId.set(reqId, {
      requirement_id: reqId,
      topic,
      title: f.name,
      value: f.value,
      classification: f.edited ? "manual" : f.status || "missing",
      quote: f.edited ? null : (f.quote ?? null),
      start: null,
      end: null,
      user_edited: Boolean(f.edited),
      version_number: latestVersion?.number ?? null,
      version_status: latestVersion?.status ?? "draft",
      coverage_status: coverageByTopic.get(topic)?.status ?? null,
      questions: questions.filter((q) => norm(q.topic).replace(/\s+/g, "_") === topic),
      blockers: blockers.filter((b) => norm(b.linked_topic).replace(/\s+/g, "_") === topic),
      dependencies: [],
      events: events.filter((ev) => ev.requirement_id === reqId || (ev.topic && norm(ev.topic).replace(/\s+/g, "_") === topic)),
    });
  }

  return [...byId.values()];
}

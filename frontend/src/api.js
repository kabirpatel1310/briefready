import { validAnalysis } from "./utils/analysisValidation.js";
import { buildFilteredPayload } from "./shares/store.js";
import { classifyInputIntentLocal } from "./utils/inputIntent.js";
const API_URL = String(
  import.meta.env?.VITE_API_BASE_URL || import.meta.env?.VITE_API_URL || "http://localhost:8000"
)
  .trim()
  .replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 30000;

async function apiFetch(path, options = {}) {
  const { signal: externalSignal, ...fetchOptions } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const headers = {
    Accept: "application/json",
    ...(fetchOptions.body ? { "Content-Type": "application/json" } : {}),
    ...(fetchOptions.headers || {}),
  };

  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });

    if (!res.ok) {
      let detail = "";
      try {
        const errBody = await res.json();
        if (errBody && typeof errBody.error === "string" && errBody.error.trim()) {
          detail = errBody.error.trim();
        } else if (errBody && typeof errBody.detail === "string" && errBody.detail.trim()) {
          detail = errBody.detail.trim();
        } else if (errBody && typeof errBody.message === "string" && errBody.message.trim()) {
          detail = errBody.message.trim();
        }
      } catch {
        // ignore non-JSON error body
      }

      if (res.status === 422) {
        throw new Error(detail || "Invalid request. Please check your input (1 to 5,000 characters) and retry.");
      }
      if (res.status === 429) {
        throw new Error(detail || "Rate limit reached. Please wait a moment and retry.");
      }
      if (res.status >= 500) {
        throw new Error(detail || `Server error (HTTP ${res.status}). Please try again in a moment.`);
      }
      throw new Error(detail || `Backend returned HTTP ${res.status}.`);
    }

    return await res.json();
  } catch (err) {
    if (err && err.name === "AbortError") {
      if (timedOut) {
        throw new Error("Request timed out after 30 seconds. Please check that the backend is running and retry.");
      }
      throw err;
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Unable to reach BriefReady API at ${API_URL}. Confirm the backend server is running and CORS allows this origin.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function getExamples() {
  try {
    const data = await apiFetch("/examples", { method: "GET" });
    return Array.isArray(data) && data.length > 0 ? data : null;
  } catch {
    return null;
  }
}

export async function analyze(requestText, replies = null, previous = null, signal = undefined) {
  if (typeof requestText !== "string" || !requestText.trim() || Array.from(requestText).length > 5000) {
    throw new Error("Enter a request of 1 to 5,000 characters.");
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(requestText)) {
    throw new Error("The request contains unsupported control characters. Remove them and retry.");
  }
  if (replies != null && (!Array.isArray(replies) || replies.length > 5 || replies.some(r => typeof r !== "string" || !r.trim() || Array.from(r).length > 3000))) {
    throw new Error("Add up to five nonempty replies of 3,000 characters or fewer.");
  }
  const payload = { request_text: requestText };
  if (Array.isArray(replies) && replies.length > 0) {
    payload.replies = replies;
  }
  if (previous) {
    payload.previous = previous;
  }
  const data = await apiFetch("/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
  if (!validAnalysis(data, requestText)) throw new Error("The analysis response was invalid or evidence did not match the request. Retry without losing your input.");
  return data;
}

// ---- Round 3 Shares API (server-backed /shares endpoints with private sender manage tokens). ----
const SHARE_META_KEY = "briefready.shareMeta.v1";

function readShareMeta() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SHARE_META_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((s) => s && typeof s.share_id === "string" && typeof s.manage_token === "string") : [];
  } catch {
    return [];
  }
}

function writeShareMeta(list) {
  try {
    window.localStorage.setItem(SHARE_META_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function deleteShareMetaForProject(projectId) {
  if (!projectId) return;
  const kept = readShareMeta().filter((s) => s.project_id !== projectId);
  writeShareMeta(kept);
}

function toBackendVisibility(vis = {}) {
  return {
    evidence_quotes: vis.evidence ?? vis.evidence_quotes ?? true,
    original_wording: Boolean(vis.original_wording),
    open_questions: vis.open_questions ?? true,
    exclusions: vis.exclusions ?? true,
    change_history: Boolean(vis.change_history),
    hidden_fields: Array.isArray(vis.hidden_fields) ? vis.hidden_fields : [],
  };
}

function mapReviewState(state) {
  if (state === "approved") return "approved";
  if (state === "changes" || state === "changes_requested") return "changes_requested";
  return null;
}

function parseVersionNumber(label, fallback = 1) {
  const m = String(label || "").match(/(\d+)/);
  return m ? Number.parseInt(m[1], 10) : fallback;
}

function snapshotToBackendPayload(snapshot, { original_text = "", change_history = [] } = {}) {
  return {
    brief: {
      title: snapshot?.title || "Project brief",
      fields: Array.isArray(snapshot?.fields) ? snapshot.fields : [],
      checklist: Array.isArray(snapshot?.checklist) ? snapshot.checklist : [],
      manual_checklist: Array.isArray(snapshot?.manual_checklist) ? snapshot.manual_checklist : [],
      exclusions: Array.isArray(snapshot?.exclusions) ? snapshot.exclusions : [],
      needs_clarification: [],
    },
    questions: Array.isArray(snapshot?.questions) ? snapshot.questions : [],
    messages: original_text ? [{ id: "m1", role: "client", text: String(original_text) }] : [],
    changes: Array.isArray(change_history) ? change_history : [],
    requirements: [],
  };
}

function backendSnapshotToClientPayload(data) {
  const snap = data?.snapshot || {};
  const brief = snap.brief || {};
  const messages = Array.isArray(snap.messages) ? snap.messages : [];
  return {
    title: brief.title || snap.title || "Shared Project Brief",
    version_number: parseVersionNumber(data?.version_label, 1),
    version_status: data?.status === "approved" ? "approved" : "draft",
    fields: Array.isArray(brief.fields) ? brief.fields : [],
    checklist: Array.isArray(brief.checklist) ? brief.checklist : [],
    manual_checklist: Array.isArray(brief.manual_checklist) ? brief.manual_checklist : [],
    exclusions: Array.isArray(brief.exclusions) ? brief.exclusions : [],
    questions: Array.isArray(snap.questions) ? snap.questions : [],
    original_text: messages.map((m) => m?.text || "").filter(Boolean).join("\n\n"),
    change_history: Array.isArray(snap.changes) ? snap.changes : [],
  };
}

export async function createShare({
  project_id = null,
  version_number = 1,
  version_status = "draft",
  expires_in = "7d",
  label = "",
  visibility = {},
  replaces = null,
  snapshot = null,
  original_text = "",
  change_history = [],
}) {
  // Filter client-side with the exact same helper used by ShareDialog preview
  // so hidden fields and their checklist items never reach the server or client.
  const filtered = snapshot
    ? buildFilteredPayload(snapshot, {
        visibility,
        version_number,
        version_status,
        original_text,
        change_history,
      })
    : null;
  const body = {
    snapshot: snapshotToBackendPayload(filtered ?? snapshot, {
      original_text: filtered?.original_text ?? "",
      change_history: filtered?.change_history ?? [],
    }),
    version_label: `v${version_number}`,
    status: version_status === "approved" ? "approved" : "draft",
    visibility: toBackendVisibility(visibility),
    expires_in,
    label: String(label || "").trim().slice(0, 120),
  };
  const res = await apiFetch("/shares", {
    method: "POST",
    body: JSON.stringify(body),
  });

  if (replaces) {
    const prev = readShareMeta().find((s) => s.share_id === replaces);
    if (prev?.manage_token) {
      await apiFetch(`/shares/${encodeURIComponent(replaces)}/supersede`, {
        method: "POST",
        headers: { "X-Manage-Token": prev.manage_token },
        body: JSON.stringify({ new_token: res.token }),
      }).catch(() => {});
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const url = `${origin}/#/s/${res.token}`;
  // Store only management metadata privately in sender's browser — never snapshot body or manage_token in URL.
  const meta = {
    share_id: res.share_id,
    project_id,
    token: res.token,
    manage_token: res.manage_token,
    url,
    label: body.label,
    version_number,
    version_status: body.status,
    visibility,
    created_at: new Date().toISOString(),
    expires_at: res.expires_at,
  };
  writeShareMeta([meta, ...readShareMeta()]);

  return {
    share_id: res.share_id,
    project_id,
    token: res.token,
    url,
    label: body.label,
    version_number,
    version_status: body.status,
    visibility,
    created_at: meta.created_at,
    expires_at: res.expires_at,
    status: "active",
    view_count: 0,
    client_response: null,
  };
}

export async function lookupShares(projectId = null) {
  const allMeta = readShareMeta();
  const scoped = projectId ? allMeta.filter((s) => s.project_id === projectId) : allMeta;
  if (!scoped.length) return { local: false, shares: [] };

  const manageTokens = scoped.map((s) => s.manage_token).filter(Boolean);
  const serverRows = await apiFetch("/shares/lookup", {
    method: "POST",
    body: JSON.stringify({ manage_tokens: manageTokens }),
  });
  const byId = new Map((Array.isArray(serverRows) ? serverRows : []).map((r) => [r.share_id, r]));
  const shares = scoped.map((m) => {
    const srv = byId.get(m.share_id);
    if (!srv) {
      return {
        share_id: m.share_id,
        project_id: m.project_id,
        token: m.token,
        url: m.url,
        label: m.label,
        version_number: m.version_number,
        version_status: m.version_status,
        visibility: m.visibility,
        created_at: m.created_at,
        expires_at: m.expires_at,
        status: "expired",
        view_count: 0,
        client_response: null,
      };
    }
    return {
      share_id: srv.share_id,
      project_id: m.project_id,
      token: m.token,
      url: m.url,
      label: srv.label || m.label,
      version_number: parseVersionNumber(srv.version_label, m.version_number),
      version_status: srv.status === "approved" ? "approved" : "draft",
      visibility: m.visibility,
      created_at: srv.created_at || m.created_at,
      expires_at: srv.expires_at || m.expires_at,
      status: srv.state || "active",
      view_count: srv.view_count || 0,
      client_response: mapReviewState(srv.review?.state),
      review_name: srv.review?.name || null,
      review_comments: Array.isArray(srv.review?.comments) ? srv.review.comments : [],
    };
  });
  return { local: false, shares };
}

export async function getShareByToken(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const data = await apiFetch(`/shares/${encodeURIComponent(token)}`, { method: "GET" });
    return {
      token,
      label: data.label || "",
      version_number: parseVersionNumber(data.version_label, 1),
      version_status: data.status === "approved" ? "approved" : "draft",
      expires_at: data.expires_at,
      status: data.superseded ? "superseded" : "active",
      client_response: mapReviewState(data.review?.state),
      review_name: data.review?.name || null,
      review_comments: Array.isArray(data.review?.comments) ? data.review.comments : [],
      payload: backendSnapshotToClientPayload(data),
    };
  } catch (err) {
    const msg = String(err?.message || "").toLowerCase();
    if (msg.includes("410") || msg.includes("unavailable") || msg.includes("expired") || msg.includes("revoked")) {
      return { token, status: "revoked", payload: null };
    }
    return null;
  }
}

export async function revokeShare(shareId) {
  const meta = readShareMeta().find((s) => s.share_id === shareId);
  if (!meta?.manage_token) throw new Error("Management token missing for this share.");
  return apiFetch(`/shares/${encodeURIComponent(shareId)}/revoke`, {
    method: "POST",
    headers: { "X-Manage-Token": meta.manage_token },
  });
}

export async function extendShare(shareId, expiresIn = "7d") {
  const meta = readShareMeta().find((s) => s.share_id === shareId);
  if (!meta?.manage_token) throw new Error("Management token missing for this share.");
  const res = await apiFetch(`/shares/${encodeURIComponent(shareId)}/extend`, {
    method: "POST",
    headers: { "X-Manage-Token": meta.manage_token },
    body: JSON.stringify({ expires_in: expiresIn }),
  });
  const updated = readShareMeta().map((s) => (s.share_id === shareId ? { ...s, expires_at: res.expires_at } : s));
  writeShareMeta(updated);
  return res;
}

export async function respondToShare(token, response, { name = "", comments = [] } = {}) {
  const decision = response === "approved" ? "approve" : "request_changes";
  const body = { decision };
  const cleanName = String(name || "").trim().slice(0, 80);
  if (cleanName) body.name = cleanName;
  if (Array.isArray(comments) && comments.length > 0) {
    body.comments = comments
      .filter((c) => c && String(c.item || "").trim() && String(c.text || "").trim())
      .slice(0, 10)
      .map((c) => ({
        item: String(c.item).trim().slice(0, 80),
        text: String(c.text).trim().slice(0, 500),
      }));
  }
  const res = await apiFetch(`/shares/${encodeURIComponent(token)}/review`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  const updated = await getShareByToken(token);
  return updated || { token, status: "active", client_response: mapReviewState(res?.state), payload: null };
}

export async function computeImpact(requirements, change) {
  return apiFetch("/impact", {
    method: "POST",
    body: JSON.stringify({ requirements, change }),
  });
}

// ---- Phase 1 Round 3 backend integrations ----
const TRIGGER_TO_BACKEND = {
  analyze: "initial",
  reply: "client_reply",
  edit: "manual_edit",
  initial: "initial",
  client_reply: "client_reply",
  clarification: "clarification",
  manual_edit: "manual_edit",
  restore: "restore",
};

const VALID_REQ_LABELS = new Set(["confirmed", "unclear", "missing", "excluded"]);

export function toBackendHistorySnapshot(localSnapshot) {
  const s = localSnapshot || {};
  const messages = Array.isArray(s.messages)
    ? s.messages
        .filter((m) => m && typeof m.text === "string")
        .slice(0, 50)
        .map((m, idx) => ({
          id: String(m.id || `m${idx + 1}`).slice(0, 64),
          role: String(m.role || "client").slice(0, 32),
          text: String(m.text).slice(0, 5000),
        }))
    : [];

  const fullSource = typeof s.sourceText === "string" ? s.sourceText : null;
  const sourcePoints = fullSource === null ? [] : Array.from(fullSource);
  const rawReqs = Array.isArray(s.requirements) ? s.requirements : [];
  const requirements = rawReqs
    .filter((r) => r && r.topic)
    .slice(0, 100)
    .map((r) => {
      const label = VALID_REQ_LABELS.has(r.label) ? r.label : "unclear";
      const hasValidSpan =
        fullSource !== null &&
        Number.isInteger(r.start) &&
        Number.isInteger(r.end) &&
        r.start >= 0 &&
        sourcePoints.slice(r.start, r.end).join("") === r.quote;
      return {
        key: r.key ? String(r.key).slice(0, 128) : null,
        topic: String(r.topic).slice(0, 64),
        label,
        value: String(r.value ?? r.quote ?? r.text ?? "").slice(0, 1000),
        text: String(r.text ?? r.value ?? r.quote ?? "").slice(0, 1000),
        quote: r.quote != null ? String(r.quote).slice(0, 1000) : null,
        source_message: hasValidSpan
          ? "source"
          : r.source_message
            ? String(r.source_message).slice(0, 64)
            : null,
        start: Number.isInteger(r.start) && r.start >= 0 ? r.start : null,
        end: Number.isInteger(r.end) && r.end >= 0 ? r.end : null,
        user_edited: Boolean(r.user_edited || r.edited),
      };
    });

  return {
    version_id: String(s.version_id || `v${s.number || 1}`).slice(0, 64),
    number: Number.isInteger(s.number) && s.number >= 1 ? s.number : 1,
    created_at: String(s.created_at || "").slice(0, 64),
    trigger: TRIGGER_TO_BACKEND[s.trigger] || "initial",
    status: s.status === "approved" ? "approved" : "draft",
    approved_at: s.approved_at ? String(s.approved_at).slice(0, 64) : null,
    messages: fullSource !== null ? [{ id: "source", role: "client", text: fullSource }] : messages,
    requirements,
    resolutions: Array.isArray(s.resolutions)
      ? s.resolutions.map(toBackendResolutionItem).filter(Boolean).slice(0, 100)
      : [],
    brief: s.brief && typeof s.brief === "object" ? s.brief : {},
  };
}

export async function validateInputIntent(text, { hasExistingProject = false } = {}) {
  try {
    const data = await apiFetch("/intake/validate-intent", {
      method: "POST",
      body: JSON.stringify({
        request_text: String(text ?? ""),
        has_existing_project: Boolean(hasExistingProject),
      }),
    });
    if (data && typeof data.accepted === "boolean") {
      return data;
    }
  } catch {
    // Graceful fallback to local deterministic intent classifier when endpoint is unavailable.
  }
  return classifyInputIntentLocal(text, { isFollowup: hasExistingProject });
}

export async function checkReadiness({
  claims = [],
  excluded = [],
  missing = [],
  questions = [],
  changes = [],
  snapshot_status = "draft",
  blocking_keys = [],
  requirements = [],
  requirement_coverage = [],
  allow_override = false,
} = {}) {
  const data = await apiFetch("/readiness", {
    method: "POST",
    body: JSON.stringify({
      claims,
      excluded,
      missing,
      questions,
      changes,
      snapshot_status: snapshot_status === "approved" ? "approved" : "draft",
      blocking_keys,
      requirements,
      requirement_coverage,
      allow_override: Boolean(allow_override),
    }),
  });
  if (!data || typeof data.stage !== "string" || typeof data.can_approve !== "boolean") {
    throw new Error("Readiness endpoint returned an unexpected response.");
  }
  return data;
}

export async function parseIntakeTranscript({ raw_text, filename = null } = {}) {
  if (typeof raw_text !== "string" || !raw_text.trim()) {
    throw new Error("Paste a conversation or transcript before parsing.");
  }
  if (raw_text.length > 12000) {
    throw new Error("Transcript must be 12,000 characters or fewer.");
  }
  const data = await apiFetch("/intake/parse", {
    method: "POST",
    body: JSON.stringify({ raw_text, filename: filename || null }),
  });
  if (!data || !Array.isArray(data.messages) || typeof data.combined_text !== "string") {
    throw new Error("Transcript parser returned an unexpected response.");
  }
  return data;
}

export async function previewImpactSandbox({
  claims = [],
  excluded = [],
  action = "add",
  topic,
  value,
  baseline_status = "draft",
  request_type = null,
} = {}) {
  if (!topic || !String(value || "").trim()) {
    throw new Error("Choose a topic and enter a hypothetical requirement value.");
  }
  const data = await apiFetch("/impact/sandbox", {
    method: "POST",
    body: JSON.stringify({
      claims,
      excluded,
      action,
      topic,
      value: String(value).trim().slice(0, 200),
      baseline_status: baseline_status === "approved" ? "approved" : "draft",
      request_type: request_type || null,
    }),
  });
  if (!data || data.hypothetical !== true || data.mutates_snapshot !== false) {
    throw new Error("Impact sandbox returned an unexpected response.");
  }
  return data;
}

export async function generateChangePacket({
  before,
  after,
  proposed_cost = null,
  proposed_time = null,
  reviewer_decision = "pending",
} = {}) {
  if (!before || !after) {
    throw new Error("Select two versions to generate a change packet.");
  }
  const data = await apiFetch("/history/change-packet", {
    method: "POST",
    body: JSON.stringify({
      before: toBackendHistorySnapshot(before),
      after: toBackendHistorySnapshot(after),
      proposed_cost: proposed_cost?.trim() || null,
      proposed_time: proposed_time?.trim() || null,
      reviewer_decision,
    }),
  });
  if (!data || typeof data.markdown !== "string") {
    throw new Error("Change packet endpoint returned an unexpected response.");
  }
  return data;
}

function normalizeResolutionChoice(raw) {
  const s = String(raw ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (s === "keep_old" || s === "keep_earlier" || s === "old") return "keep_old";
  if (s === "custom" || s === "edit") return "custom";
  return "use_new";
}

function toBackendResolutionItem(r) {
  if (!r || typeof r !== "object") return null;
  const key = String(r.key || r.topic || "").trim().slice(0, 128);
  if (!key) return null;
  const value = String(r.value ?? r.final_value ?? r.quote ?? "").slice(0, 1000);
  const label = VALID_REQ_LABELS.has(r.label) ? r.label : null;
  return {
    key,
    choice: normalizeResolutionChoice(r.choice ?? r.decision),
    value,
    ...(label ? { label } : {}),
    ...(r.text != null ? { text: String(r.text).slice(0, 1000) } : {}),
    ...(r.quote != null ? { quote: String(r.quote).slice(0, 1000) } : {}),
    ...(r.source_message ? { source_message: String(r.source_message).slice(0, 64) } : {}),
    ...(Number.isInteger(r.start) && r.start >= 0 ? { start: r.start } : {}),
    ...(Number.isInteger(r.end) && r.end >= 0 ? { end: r.end } : {}),
  };
}

function normalizeReceiptResolution(r) {
  if (!r || typeof r !== "object") return null;
  const key = String(r.key || r.topic || "").trim();
  if (!key) return null;
  const choice = normalizeResolutionChoice(r.choice ?? r.decision);
  return {
    key,
    topic: r.topic || key,
    decision: r.decision ? normalizeResolutionChoice(r.decision) : choice,
    final_value: r.final_value ?? r.value ?? r.quote ?? "",
    previous_value: r.previous_value ?? r.old_value ?? null,
    quote: r.quote ?? r.value ?? null,
    source_message: r.source_message ?? null,
    choice,
    value: r.value ?? r.final_value ?? r.quote ?? "",
  };
}

export async function generateDecisionReceipt({
  after,
  before = null,
  resolutions = [],
  ledger_events = [],
} = {}) {
  if (!after) {
    throw new Error("Select a version to generate a decision receipt.");
  }
  const normalizedResolutions = (Array.isArray(resolutions) ? resolutions : [])
    .map(normalizeReceiptResolution)
    .filter(Boolean)
    .slice(0, 100);
  const data = await apiFetch("/history/receipt", {
    method: "POST",
    body: JSON.stringify({
      after: toBackendHistorySnapshot(after),
      before: before ? toBackendHistorySnapshot(before) : null,
      resolutions: normalizedResolutions,
      ledger_events: Array.isArray(ledger_events) ? ledger_events.slice(0, 200) : [],
    }),
  });
  if (!data || !Array.isArray(data.receipts) || typeof data.provenance_notice !== "string") {
    throw new Error("Decision receipt endpoint returned an unexpected response.");
  }
  return data;
}

export async function extractDocumentFile(file, { signal } = {}) {
  if (!file) throw new Error("Choose a file to extract.");
  const form = new FormData();
  form.append("file", file);

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  try {
    const res = await fetch(`${API_URL}/intake/document`, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) {
      let message = "";
      let code = "";
      try {
        const errBody = await res.json();
        code = typeof errBody?.error === "string" ? errBody.error : "";
        message = typeof errBody?.message === "string" ? errBody.message : "";
      } catch {
        // non-JSON response
      }
      if (res.status === 404 || res.status === 405) {
        const err = new Error(
          "Document extraction is temporarily unavailable on this backend version. You can still upload TXT/MD via Transcript intake or paste the text directly."
        );
        err.code = "endpoint_unavailable";
        err.status = res.status;
        throw err;
      }
      const err = new Error(message || `Could not extract text from this document (HTTP ${res.status}).`);
      err.code = code || `http_${res.status}`;
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    if (!data || typeof data.extracted_text !== "string" || !data.source_id) {
      throw new Error("Document extractor returned an unexpected response.");
    }
    return data;
  } catch (err) {
    if (err?.name === "AbortError") {
      if (timedOut) {
        throw new Error("Document extraction timed out. Try a smaller file.");
      }
      const cancelled = new Error("Upload cancelled.");
      cancelled.code = "cancelled";
      throw cancelled;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onExternalAbort);
  }
}

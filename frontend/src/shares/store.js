// Client-side share store backed by localStorage (provisional until backend /shares is ready).
// Hidden fields and disabled sections are genuinely stripped from the stored payload, never just CSS-hidden.
const KEY = "briefready.shares.v1";
export const SHARE_LIFETIME_MS = {
  "1h": 36e5,
  "24h": 864e5,
  "7d": 6048e5,
  "30d": 2592e6,
};

const norm = (v) => String(v ?? "").trim().toLowerCase();
const topicOf = (name) => norm(name).replace(/\s+/g, "_");
const clone = (v) => JSON.parse(JSON.stringify(v));

function readAll() {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((s) => s && typeof s.share_id === "string" && typeof s.token === "string") : [];
  } catch {
    return [];
  }
}

function writeAll(shares) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(shares));
    return true;
  } catch {
    return false;
  }
}

export function expiryFrom(expiresIn) {
  if (!Object.hasOwn(SHARE_LIFETIME_MS, expiresIn)) {
    throw new Error("Choose an expiry of 1h, 24h, 7d or 30d.");
  }
  return new Date(Date.now() + SHARE_LIFETIME_MS[expiresIn]).toISOString();
}

export function withCurrentStatus(share) {
  const isExpired = share.status === "active" && Date.parse(share.expires_at) <= Date.now();
  return clone({
    ...share,
    status: isExpired ? "expired" : share.status,
  });
}

export function buildFilteredPayload(snapshot, {
  visibility = {},
  version_number = 1,
  version_status = "draft",
  original_text = "",
  change_history = [],
} = {}) {
  const vis = {
    evidence: true,
    original_wording: false,
    open_questions: true,
    exclusions: true,
    change_history: false,
    hidden_fields: [],
    ...visibility,
  };
  const hiddenSet = new Set((vis.hidden_fields || []).map(norm));
  const hiddenTopics = new Set((vis.hidden_fields || []).map(topicOf));

  const fields = (snapshot?.fields ?? [])
    .filter((f) => !hiddenSet.has(norm(f.name)))
    .map((f) => {
      const edited = Boolean(f.edited) || f.status === "manual";
      const out = {
        name: f.name,
        value: f.value,
        status: edited ? "manual" : f.status,
        edited,
      };
      if (vis.evidence && !edited && f.quote) {
        out.quote = f.quote;
      }
      return out;
    });

  const hideDeliverables = hiddenTopics.has("deliverable") || hiddenTopics.has("features");
  const checklist = hideDeliverables ? [] : (snapshot?.checklist ?? []).map(({ item, status }) => ({ item, status }));
  const manual_checklist = hideDeliverables ? [] : (snapshot?.manual_checklist ?? []).map(({ item, status }) => ({ item, status }));

  const payload = {
    title: snapshot?.title || "Project brief",
    version_number,
    version_status: version_status === "approved" ? "approved" : "draft",
    fields,
    checklist,
    manual_checklist,
    exclusions: vis.exclusions
      ? (snapshot?.exclusions ?? []).map((e) => {
          const out = { text: e.text };
          if (vis.evidence && e.quote) out.quote = e.quote;
          return out;
        })
      : [],
    questions: vis.open_questions
      ? (snapshot?.questions ?? []).map(({ text, why, priority }) => ({ text, why, priority }))
      : [],
    visibility: {
      evidence: Boolean(vis.evidence),
      original_wording: Boolean(vis.original_wording),
      open_questions: Boolean(vis.open_questions),
      exclusions: Boolean(vis.exclusions),
      change_history: Boolean(vis.change_history),
      hidden_fields: [...(vis.hidden_fields || [])],
    },
  };

  if (vis.original_wording && original_text) {
    payload.original_text = String(original_text);
  }
  if (vis.change_history && Array.isArray(change_history) && change_history.length > 0) {
    payload.change_history = clone(change_history);
  }
  return payload;
}

export function listShareRecords(projectId = null) {
  const all = readAll().map(withCurrentStatus);
  return projectId ? all.filter((s) => s.project_id === projectId) : all;
}

export function deleteSharesForProject(projectId) {
  if (!projectId) return;
  const kept = readAll().filter((s) => s.project_id !== projectId);
  writeAll(kept);
}

export function createShareRecord({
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
  const shares = readAll();
  const expires_at = expiryFrom(expires_in);
  const previous = replaces ? shares.find((s) => s.share_id === replaces) : null;
  if (replaces && !previous) throw new Error("Previous share not found.");
  if (previous && withCurrentStatus(previous).status !== "active") {
    throw new Error("Only an active share can be replaced.");
  }

  const token = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const payload = snapshot
    ? buildFilteredPayload(snapshot, { visibility, version_number, version_status, original_text, change_history })
    : null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const share = {
    share_id: `share-${crypto.randomUUID()}`,
    project_id,
    token,
    url: `${origin}/#/s/${token}`,
    label: String(label || "").trim().slice(0, 120),
    version_number,
    version_status: version_status === "approved" ? "approved" : "draft",
    visibility: {
      evidence: true,
      original_wording: false,
      open_questions: true,
      exclusions: true,
      change_history: false,
      hidden_fields: [],
      ...visibility,
    },
    payload,
    created_at: new Date().toISOString(),
    expires_at,
    status: "active",
    view_count: 0,
    client_response: null, // null | "approved" | "changes_requested"
  };

  if (previous) previous.status = "superseded";
  shares.unshift(share);
  if (!writeAll(shares)) {
    throw new Error("This browser could not save the share link.");
  }
  return withCurrentStatus(share);
}

export function revokeShareRecord(shareId) {
  const shares = readAll();
  const share = shares.find((s) => s.share_id === shareId);
  if (!share) throw new Error("Share not found.");
  share.status = "revoked";
  writeAll(shares);
  return withCurrentStatus(share);
}

export function extendShareRecord(shareId, expiresIn = "7d") {
  const shares = readAll();
  const share = shares.find((s) => s.share_id === shareId);
  if (!share) throw new Error("Share not found.");
  if (withCurrentStatus(share).status !== "active") {
    throw new Error("Only an active share can be extended.");
  }
  share.expires_at = expiryFrom(expiresIn);
  writeAll(shares);
  return withCurrentStatus(share);
}

export function getShareRecordByToken(token, { incrementView = false } = {}) {
  if (!token || typeof token !== "string") return null;
  const shares = readAll();
  const share = shares.find((s) => s.token === token);
  if (!share) return null;
  const current = withCurrentStatus(share);
  if (incrementView && current.status === "active") {
    share.view_count = (share.view_count || 0) + 1;
    writeAll(shares);
    return withCurrentStatus(share);
  }
  return current;
}

export function respondToShareRecord(token, response) {
  if (response !== "approved" && response !== "changes_requested") {
    throw new Error("Invalid client response.");
  }
  const shares = readAll();
  const share = shares.find((s) => s.token === token);
  if (!share) throw new Error("Share not found.");
  if (withCurrentStatus(share).status !== "active") {
    throw new Error("This share link is no longer active.");
  }
  share.client_response = response;
  writeAll(shares);
  return withCurrentStatus(share);
}

export function formatTimeRemaining(expiresAt) {
  const ms = Date.parse(expiresAt) - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return "Expired";
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h`;
  const days = Math.round(hrs / 24);
  return `${days}d`;
}

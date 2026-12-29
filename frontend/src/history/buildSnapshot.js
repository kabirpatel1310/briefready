import { saveSnapshot } from "./store.js";

// Replies are appended to the request text, so the new tail is the new message.
function toMessages(previous, text) {
  const messages = previous?.messages ?? [];
  const before = previous?.sourceText;
  if (before === text) return messages;
  if (before && text.startsWith(before)) {
    return [...messages, { id: `m${messages.length + 1}`, role: "client", text: text.slice(before.length).trim() }];
  }
  return [{ id: "m1", role: "client", text }];
}

// Analyses and replies start a new version. Edits update the draft, unless it is approved.
// Approving an unchanged draft updates that same version in place (no duplicate version).
export function buildSnapshot(
  previous,
  {
    sourceText,
    analysis,
    brief,
    approved,
    changes = undefined,
    resolutions = undefined,
    unresolvedConflicts = undefined,
    forceNew = false,
  },
  projectId = undefined
) {
  const content = JSON.stringify(brief);
  const sameText = previous?.sourceText === sourceText;
  const sameContent = sameText && previous.content === content;
  const status = approved ? "approved" : "draft";
  const analysisState = Object.fromEntries(
    Object.entries(analysis ?? {}).filter(([k]) => !["restored", "brief", "changes"].includes(k))
  );
  const nextConflicts =
    unresolvedConflicts !== undefined
      ? unresolvedConflicts
      : previous?.unresolved_conflicts ?? [];
  const nextResolutions =
    resolutions !== undefined ? resolutions : previous?.resolutions ?? [];
  const nextChanges = changes !== undefined ? changes : analysis?.changes ?? previous?.changes ?? [];
  const sameMeta =
    JSON.stringify(nextConflicts) === JSON.stringify(previous?.unresolved_conflicts ?? []) &&
    JSON.stringify(nextResolutions) === JSON.stringify(previous?.resolutions ?? []) &&
    JSON.stringify(previous?.analysisState ?? analysisState) === JSON.stringify(analysisState);
  if (!forceNew && sameContent && sameMeta && (previous.status === status || previous.status === "approved")) {
    return null;
  }

  // Content changes after approval must create a new draft, never overwrite or auto-approve.
  const effectiveStatus = previous && !sameContent && previous.status === "approved" ? "draft" : status;
  const update = Boolean(!forceNew && previous && sameText && previous.status === "draft");
  return saveSnapshot(
    {
      version_id: update ? previous.version_id : undefined,
      trigger: update ? previous.trigger : !previous ? "analyze" : sameText ? "edit" : "reply",
      status: effectiveStatus,
      approved_at: effectiveStatus === "approved" ? (previous?.approved_at || new Date().toISOString()) : null,
      sourceText,
      content,
      messages: toMessages(previous, sourceText),
      requirements: [...(analysis?.claims ?? []), ...(analysis?.excluded ?? [])],
      brief,
      analysisState,
      questions: analysis?.questions ?? previous?.questions ?? [],
      missing: analysis?.missing ?? previous?.missing ?? [],
      excluded: analysis?.excluded ?? previous?.excluded ?? [],
      requirement_coverage: analysis?.requirement_coverage ?? previous?.requirement_coverage ?? [],
      request_type: analysis?.request_type ?? previous?.request_type ?? null,
      mode: analysis?.mode ?? previous?.mode ?? null,
      changes: nextChanges,
      resolutions: nextResolutions,
      unresolved_conflicts: nextConflicts,
      dependency_graph: analysis?.dependency_graph ?? previous?.dependency_graph ?? null,
      critical_path: analysis?.critical_path ?? previous?.critical_path ?? [],
      risks: analysis?.risks ?? previous?.risks ?? [],
    },
    projectId
  );
}

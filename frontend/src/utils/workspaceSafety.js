const norm = (v) => String(v ?? "").trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const polarity = (v) => norm(v).replace(/^(?:no|without|exclude|excluding|not|do not|don't)\s+/, "").replace(/\s+(?:excluded|not required)$/, "");
// Only flag matching item phrases; different features in the same topic are allowed.
export function hasOpposingEvidence(analysis) {
  return (analysis?.claims ?? []).some(c => c.label === "confirmed" &&
    (analysis?.excluded ?? []).some(e => e.topic === c.topic &&
      polarity(c.quote) && polarity(c.quote) === polarity(e.quote)));
}
export function approvalReason({analysis, changes, readiness, historyError}) {
  if (historyError) return "Save history successfully before approving.";
  if (changes?.some(c => c.type === "contradiction" && !c.resolution)) return "Resolve conflicts in Evidence Review first.";
  if (hasOpposingEvidence(analysis)) return "Included and excluded evidence overlaps. Clarify the request and analyze again.";
  if (analysis?.legacyReviewRequired) return "This older snapshot lacks review metadata. Re-analyze before approving.";
  if (!readiness) return "Wait for a successful readiness check.";
  if (!readiness.can_approve && readiness.stage !== "ready_to_discuss") return "Resolve the core readiness blockers first.";
  return "";
}
export function restoreAnalysis(version) {
  if (version.analysisState) return {...version.analysisState, restored: true};
  const reqs = version.requirements ?? [];
  return { claims: reqs.filter(c=>c.label !== "excluded"), excluded: reqs.filter(c=>c.label === "excluded"),
    changes: [], missing: [], warnings: [], vague_terms: [], questions: version.questions ?? [],
    brief: version.brief, dependency_graph: version.dependency_graph ?? null, critical_path: version.critical_path ?? [],
    risks: version.risks ?? [], restored: true, legacyReviewRequired: true };
}
export function proposalIsStale(prop, versionId, revision) {
  return !prop.base_version_id || !versionId || prop.base_version_id !== versionId ||
    !prop.base_revision || prop.base_revision !== revision;
}

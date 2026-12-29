import { buildMarkdown } from "./briefOutput.js";
import { buildTraceabilityMatrix } from "./traceability.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function statusMeta(meta = {}) {
  const versionNumber = Number.isInteger(meta.versionNumber) ? meta.versionNumber : 1;
  const approved = Boolean(meta.approved);
  const status = approved ? "Approved" : "DRAFT";
  const visibility = meta.visibility === "client_ready" ? "client_ready" : "internal";
  const includeResponsibilities = Boolean(meta.includeResponsibilities);
  const responsibilities = includeResponsibilities && Array.isArray(meta.responsibilities)
    ? meta.responsibilities.filter((r) => r && r.description)
    : [];
  return { versionNumber, approved, status, visibility, responsibilities };
}

const normExportTopic = (v) => String(v ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
const SCALAR_TOPICS = new Set(["budget", "deadline", "pages", "hosting", "content", "style", "goal", "audience", "platforms", "online_payments", "payments", "accounts", "blog", "cms"]);

export function sanitizeExportSnapshot(snapshot, visibility) {
  const src = snapshot && typeof snapshot === "object" ? snapshot : {};
  const isClient = visibility === "client_ready";
  const fields = (src.fields || []).map((f) => ({
    name: f.name,
    value: f.value,
    status: f.status,
    edited: Boolean(f.edited),
    quote: f.edited ? null : f.quote ?? null,
  }));
  const exclusions = (src.exclusions || []).map((e) => ({
    text: e.text,
    quote: isClient ? null : e.quote ?? null,
  }));

  // Drop scalar questions already resolved as confirmed/manual or excluded, and deduplicate by resolves/topic.
  const resolvedTopics = new Set();
  for (const f of fields) {
    if (f.status === "confirmed" || f.status === "manual" || f.status === "excluded") {
      resolvedTopics.add(normExportTopic(f.name));
    }
  }
  for (const e of src.exclusions || []) {
    if (e?.topic) resolvedTopics.add(normExportTopic(e.topic));
    const txt = String(e?.text || "").toLowerCase();
    if (/blog|cms/.test(txt)) {
      resolvedTopics.add("blog");
      resolvedTopics.add("cms");
    }
    if (/payment/.test(txt)) {
      resolvedTopics.add("payments");
      resolvedTopics.add("online_payments");
    }
    if (/login|auth|account/.test(txt)) resolvedTopics.add("accounts");
  }
  const seenQuestionKeys = new Set();
  const questions = [];
  for (const q of src.questions || []) {
    const key = normExportTopic(q?.resolves || q?.topic || q?.text);
    if (q?.topic && SCALAR_TOPICS.has(normExportTopic(q.topic)) && resolvedTopics.has(normExportTopic(q.topic))) {
      continue;
    }
    if (q?.resolves && resolvedTopics.has(normExportTopic(q.resolves))) {
      continue;
    }
    if (key && seenQuestionKeys.has(key)) continue;
    if (key) seenQuestionKeys.add(key);
    questions.push({
      text: q.text,
      why: isClient ? "" : q.why ?? "",
      priority: questions.length + 1,
      ...(q.topic ? { topic: q.topic } : {}),
    });
  }

  return {
    title: src.title || "Project brief",
    fields,
    checklist: (src.checklist || []).map((c) => ({ item: c.item, status: c.status })),
    manual_checklist: (src.manual_checklist || []).map((c) => ({ item: c.item, status: c.status })),
    exclusions,
    questions,
  };
}

export function safeExportFilename(title, versionNumber, approved, ext) {
  const slug = String(title || "brief")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "brief";
  const suffix = approved ? `v${versionNumber}` : `v${versionNumber}-DRAFT`;
  return `briefready-${slug}-${suffix}.${ext}`;
}

export function buildVersionedMarkdown(snapshot, meta = {}) {
  const { versionNumber, approved, visibility, responsibilities } = statusMeta(meta);
  const safeSnapshot = sanitizeExportSnapshot(snapshot, visibility);
  const audienceLabel = visibility === "client_ready" ? "Client-ready" : "Internal";
  const header = [
    approved
      ? `> **BriefReady · v${versionNumber} · Approved · ${audienceLabel}**`
      : `> **DRAFT — v${versionNumber} — Not yet approved for build · ${audienceLabel}**`,
    "",
  ];
  const parts = [...header, buildMarkdown(safeSnapshot)];
  if (responsibilities.length) {
    parts.push("", "## Responsibilities");
    for (const r of responsibilities) {
      parts.push(`- **[${r.assigned_to || "unassigned"} · ${r.status || "pending"}]** ${r.description}`);
    }
  }
  if (visibility === "internal") {
    const matrix = buildTraceabilityMatrix({
      snapshot: safeSnapshot,
      dependencyGraph: meta.dependencyGraph || null,
      responsibilities,
      questions: safeSnapshot.questions || [],
      unresolvedConflictFields: meta.unresolvedConflictFields || [],
      approved,
      versionNumber,
    });
    if (matrix.rows.length) {
      parts.push("", "## Requirement Traceability Matrix (Internal — suggested tests not run)");
      for (const r of matrix.rows) {
        const ev = r.edited ? "User-edited (not quoted)" : r.quote ? `"${r.quote}"` : "No quote span";
        parts.push(`- **${r.id} — ${r.title}** (${r.category}, ${r.owner}) · Evidence: ${ev}`);
        parts.push(`  - Suggested acceptance criteria: ${r.acceptanceCriteria.join(" | ")}`);
        parts.push(`  - Suggested tests (not run): ${r.suggestedTests.join(" | ")}`);
      }
    }
  }
  return parts.join("\n");
}

export function buildVersionedJson(snapshot, meta = {}) {
  const { versionNumber, approved, visibility, responsibilities } = statusMeta(meta);
  const safeSnapshot = sanitizeExportSnapshot(snapshot, visibility);
  const payload = {
    generator: "BriefReady",
    version_number: versionNumber,
    status: approved ? "approved" : "draft",
    visibility,
    draft_watermark: !approved,
    exported_at: new Date().toISOString(),
    brief: safeSnapshot,
  };
  if (responsibilities.length) {
    payload.responsibilities = responsibilities.map((r) => ({
      description: r.description,
      assigned_to: r.assigned_to || "unassigned",
      status: r.status || "pending",
    }));
  }
  if (visibility === "internal") {
    const matrix = buildTraceabilityMatrix({
      snapshot: safeSnapshot,
      dependencyGraph: meta.dependencyGraph || null,
      responsibilities,
      questions: safeSnapshot.questions || [],
      unresolvedConflictFields: meta.unresolvedConflictFields || [],
      approved,
      versionNumber,
    });
    payload.traceability_matrix = matrix.rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      status: r.status,
      source_quote: r.quote,
      edited: r.edited,
      dependencies: r.dependencies,
      owner: r.owner,
      suggested_acceptance_criteria: r.acceptanceCriteria,
      suggested_tests: r.suggestedTests,
      test_status: "not_run",
    }));
    payload.delivery_readiness = matrix.metrics;
  }
  return JSON.stringify(payload, null, 2);
}

function csvCell(value) {
  let s = String(value ?? "");
  // Neutralize spreadsheet formula injection (CSV CWE-1236)
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildTasksCsv(snapshot, meta = {}) {
  const { versionNumber, approved, visibility, responsibilities } = statusMeta(meta);
  const safeSnapshot = sanitizeExportSnapshot(snapshot, visibility);
  const matrix = buildTraceabilityMatrix({
    snapshot: safeSnapshot,
    dependencyGraph: meta.dependencyGraph || null,
    responsibilities,
    questions: safeSnapshot.questions || [],
    unresolvedConflictFields: meta.unresolvedConflictFields || [],
    approved,
    versionNumber,
  });
  const header = [
    "req_id",
    "version",
    "approval_status",
    "title",
    "category",
    "source_status",
    "client_quote",
    "dependencies",
    "owner",
    "suggested_acceptance_criteria",
    "suggested_tests_not_run",
    "test_status",
  ];
  const rows = matrix.rows.map((r) => [
    r.id,
    `v${versionNumber}`,
    approved ? "approved" : "draft",
    r.title,
    r.category,
    r.edited ? "user_edited" : "confirmed",
    r.edited ? "" : r.quote || "",
    r.dependencies.join("; "),
    r.owner,
    r.acceptanceCriteria.join(" | "),
    r.suggestedTests.join(" | "),
    "not_run",
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function buildGitHubIssuesMarkdown(snapshot, meta = {}) {
  const { versionNumber, approved, visibility, responsibilities } = statusMeta(meta);
  const safeSnapshot = sanitizeExportSnapshot(snapshot, visibility);
  const matrix = buildTraceabilityMatrix({
    snapshot: safeSnapshot,
    dependencyGraph: meta.dependencyGraph || null,
    responsibilities,
    questions: safeSnapshot.questions || [],
    unresolvedConflictFields: meta.unresolvedConflictFields || [],
    approved,
    versionNumber,
  });
  const statusTag = approved ? `Approved v${versionNumber}` : `DRAFT v${versionNumber} — Not yet approved`;
  const sections = [
    `# GitHub Issues Export — ${safeSnapshot.title || "Project brief"} (${statusTag})`,
    "",
    "> Generated by BriefReady. Acceptance criteria and test scenarios are **suggestions** (status: `not_run`). Review before sprint execution.",
    "",
  ];
  for (const r of matrix.rows) {
    sections.push(
      `---`,
      `## [${r.id}] ${r.title}`,
      `- **Labels:** \`${r.categoryKey}\`, \`priority:${r.priority}\`, \`briefready-v${versionNumber}\`${approved ? "" : ", `draft`"}`,
      `- **Owner:** ${r.owner}`,
      `- **Evidence:** ${r.edited ? "_User-edited (not source-confirmed)_" : r.quote ? `> "${r.quote}"` : "_No quote span_"}`,
      r.dependencies.length ? `- **Dependencies:** ${r.dependencies.join(", ")}` : `- **Dependencies:** None detected`,
      "",
      "### Suggested Acceptance Criteria",
      ...r.acceptanceCriteria.map((c) => `- [ ] ${c}`),
      "",
      "### Suggested Test Scenarios (not run)",
      ...r.suggestedTests.map((t) => `- [ ] ${t}`),
      ""
    );
  }
  return sections.join("\n");
}

export function buildJiraJson(snapshot, meta = {}) {
  const { versionNumber, approved, visibility, responsibilities } = statusMeta(meta);
  const safeSnapshot = sanitizeExportSnapshot(snapshot, visibility);
  const matrix = buildTraceabilityMatrix({
    snapshot: safeSnapshot,
    dependencyGraph: meta.dependencyGraph || null,
    responsibilities,
    questions: safeSnapshot.questions || [],
    unresolvedConflictFields: meta.unresolvedConflictFields || [],
    approved,
    versionNumber,
  });
  const issues = matrix.rows.map((r) => ({
    external_id: r.id,
    project_title: safeSnapshot.title || "Project brief",
    issuetype: r.categoryKey === "deliverable" ? "Epic" : "Task",
    summary: `[${r.id}] ${r.title}`,
    priority: r.priority === "high" ? "High" : "Medium",
    status: approved ? "To Do" : "Draft — Needs Approval",
    assignee_role: r.owner,
    labels: [
      "briefready",
      `v${versionNumber}`,
      r.categoryKey,
      ...(approved ? ["approved"] : ["draft"]),
    ],
    description: [
      `Evidence: ${r.edited ? "User-edited (not source-confirmed)" : r.quote ? `"${r.quote}"` : "No quote span"}`,
      r.dependencies.length ? `Dependencies: ${r.dependencies.join(", ")}` : "Dependencies: None detected",
      "",
      "Suggested Acceptance Criteria (review before build):",
      ...r.acceptanceCriteria.map((c) => `- ${c}`),
      "",
      "Suggested Test Scenarios (status: not_run):",
      ...r.suggestedTests.map((t) => `- ${t}`),
    ].join("\n"),
  }));
  return JSON.stringify(
    {
      generator: "BriefReady",
      format: "jira_import_compatible",
      version_number: versionNumber,
      approval_status: approved ? "approved" : "draft",
      note: "Suggested acceptance criteria and tests are not executed.",
      issues,
    },
    null,
    2
  );
}

export function buildPrintHtml(snapshot, meta = {}) {
  return buildVersionedHtml(snapshot, meta);
}

export function buildVersionedHtml(snapshot, meta = {}) {
  const { versionNumber, approved, status, visibility, responsibilities } = statusMeta(meta);
  const safeSnapshot = sanitizeExportSnapshot(snapshot, visibility);
  const audienceLabel = visibility === "client_ready" ? "Client-ready" : "Internal";
  const watermark = approved
    ? ""
    : `<div class="watermark" aria-hidden="true">DRAFT</div>`;
  const badgeClass = approved ? "badge-approved" : "badge-draft";

  const fieldsHtml = (safeSnapshot.fields || [])
    .map((f) => {
      const edited = Boolean(f.edited) || f.status === "manual";
      const label = edited ? "User-edited (not source-confirmed)" : f.status;
      const evidence =
        !edited && f.quote
          ? `<p class="evidence">Evidence: &ldquo;${escapeHtml(f.quote)}&rdquo;</p>`
          : edited
            ? `<p class="evidence edited">(edited by you; not source-confirmed)</p>`
            : "";
      return `<div class="card">
        <div class="card-head"><strong>${escapeHtml(f.name)}</strong><span class="pill">${escapeHtml(label)}</span></div>
        <p>${escapeHtml(f.value || "To be confirmed")}</p>
        ${evidence}
      </div>`;
    })
    .join("\n");

  const listItems = (items, render) =>
    items.length ? `<ul>${items.map(render).join("")}</ul>` : `<p class="muted">None.</p>`;

  const checklistHtml = listItems(safeSnapshot.checklist || [], (c) => `<li>&#9744; ${escapeHtml(c.item)}</li>`);
  const manualHtml = (safeSnapshot.manual_checklist || []).length
    ? `<h2>User-edited deliverables (not source-confirmed)</h2>${listItems(safeSnapshot.manual_checklist, (c) => `<li>&#9744; ${escapeHtml(c.item)}</li>`)}`
    : "";
  const exclusionsHtml = listItems(
    safeSnapshot.exclusions || [],
    (e) => `<li>${escapeHtml(e.text)}${e.quote ? ` (&ldquo;${escapeHtml(e.quote)}&rdquo;)` : ""}</li>`
  );
  const questionsHtml = (safeSnapshot.questions || []).length
    ? `<ol>${safeSnapshot.questions
        .map(
          (q) =>
            `<li><strong>P${escapeHtml(q.priority)}.</strong> ${escapeHtml(q.text)}${
              q.why ? `<div class="muted">${escapeHtml(q.why)}</div>` : ""
            }</li>`
        )
        .join("")}</ol>`
    : `<p class="muted">No open questions.</p>`;
  const responsibilitiesHtml = responsibilities.length
    ? `<h2>Responsibilities</h2>${listItems(
        responsibilities,
        (r) =>
          `<li><strong>${escapeHtml(r.assigned_to || "unassigned")}</strong> (${escapeHtml(r.status || "pending")}): ${escapeHtml(r.description)}</li>`
      )}`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(safeSnapshot.title || "Project brief")} — v${versionNumber} (${escapeHtml(status)})</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 32px 16px; }
  main { position: relative; max-width: 820px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; overflow: hidden; }
  .watermark { position: fixed; top: 40%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); font-size: 96px; font-weight: 800; letter-spacing: 0.18em; color: rgba(180, 83, 9, 0.08); pointer-events: none; z-index: 0; }
  header { position: relative; z-index: 1; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px; }
  .meta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 8px; }
  .badge-approved, .badge-draft, .pill { display: inline-block; border-radius: 999px; padding: 2px 10px; font-size: 12px; font-weight: 700; }
  .badge-approved { background: #ecfdf5; color: #065f46; border: 1px solid #6ee7b7; }
  .badge-draft { background: #fffbeb; color: #92400e; border: 1px solid #fcd34d; }
  .pill { background: #f1f5f9; color: #334155; font-size: 11px; text-transform: capitalize; }
  h1 { margin: 0; font-size: 24px; }
  h2 { margin: 24px 0 8px; font-size: 16px; border-bottom: 1px solid #f1f5f9; padding-bottom: 4px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
  .card { position: relative; z-index: 1; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; background: #fff; break-inside: avoid; }
  .card-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; }
  .evidence { font-size: 12px; color: #475569; margin: 6px 0 0; }
  .evidence.edited { color: #92400e; font-weight: 600; }
  .muted { color: #64748b; font-size: 13px; }
  ul, ol { padding-left: 20px; font-size: 14px; line-height: 1.6; }
  footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; }
  @media print { body { background: #fff; padding: 0; } main { border: none; padding: 0; } }
</style>
</head>
<body>
${watermark}
<main>
  <header>
    <div class="meta">
      <span class="${badgeClass}">${approved ? "&#10003; Approved" : "&#9888; DRAFT — Not approved"}</span>
      <span class="pill">v${versionNumber}</span>
      <span class="pill">${escapeHtml(audienceLabel)}</span>
    </div>
    <h1>${escapeHtml(safeSnapshot.title || "Project brief")}</h1>
    <p class="muted">Exported from BriefReady &middot; ${escapeHtml(new Date().toLocaleString())}</p>
  </header>
  <h2>Brief Fields</h2>
  <div class="grid">${fieldsHtml}</div>
  <h2>Confirmed deliverables checklist</h2>
  ${checklistHtml}
  ${manualHtml}
  <h2>Exclusions</h2>
  ${exclusionsHtml}
  <h2>Ranked client questions</h2>
  ${questionsHtml}
  ${responsibilitiesHtml}
  <footer>BriefReady — Every confirmed claim is backed by an exact client quote.</footer>
</main>
</body>
</html>`;
}

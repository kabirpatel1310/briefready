import { buildMarkdown } from "./briefOutput.js";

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
  return { versionNumber, approved, status };
}

export function buildVersionedMarkdown(snapshot, meta = {}) {
  const { versionNumber, approved, status } = statusMeta(meta);
  const header = [
    approved
      ? `> **BriefReady · v${versionNumber} · Approved**`
      : `> **DRAFT — v${versionNumber} — Not yet approved for build**`,
    "",
  ];
  return [...header, buildMarkdown(snapshot)].join("\n");
}

export function buildVersionedJson(snapshot, meta = {}) {
  const { versionNumber, approved, status } = statusMeta(meta);
  return JSON.stringify(
    {
      generator: "BriefReady",
      version_number: versionNumber,
      status: approved ? "approved" : "draft",
      draft_watermark: !approved,
      exported_at: new Date().toISOString(),
      brief: snapshot,
    },
    null,
    2
  );
}

export function buildVersionedHtml(snapshot, meta = {}) {
  const { versionNumber, approved, status } = statusMeta(meta);
  const watermark = approved
    ? ""
    : `<div class="watermark" aria-hidden="true">DRAFT</div>`;
  const badgeClass = approved ? "badge-approved" : "badge-draft";

  const fieldsHtml = (snapshot.fields || [])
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

  const checklistHtml = listItems(snapshot.checklist || [], (c) => `<li>&#9744; ${escapeHtml(c.item)}</li>`);
  const manualHtml = (snapshot.manual_checklist || []).length
    ? `<h2>User-edited deliverables (not source-confirmed)</h2>${listItems(snapshot.manual_checklist, (c) => `<li>&#9744; ${escapeHtml(c.item)}</li>`)}`
    : "";
  const exclusionsHtml = listItems(
    snapshot.exclusions || [],
    (e) => `<li>${escapeHtml(e.text)}${e.quote ? ` (&ldquo;${escapeHtml(e.quote)}&rdquo;)` : ""}</li>`
  );
  const questionsHtml = (snapshot.questions || []).length
    ? `<ol>${snapshot.questions
        .map(
          (q) =>
            `<li><strong>P${escapeHtml(q.priority)}.</strong> ${escapeHtml(q.text)}${
              q.why ? `<div class="muted">${escapeHtml(q.why)}</div>` : ""
            }</li>`
        )
        .join("")}</ol>`
    : `<p class="muted">No open questions.</p>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(snapshot.title || "Project brief")} — v${versionNumber} (${escapeHtml(status)})</title>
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
    </div>
    <h1>${escapeHtml(snapshot.title || "Project brief")}</h1>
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
  <footer>BriefReady — Every confirmed claim is backed by an exact client quote.</footer>
</main>
</body>
</html>`;
}

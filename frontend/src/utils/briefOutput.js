// A single current brief snapshot for preview, clipboard, Markdown, PDF and sharing.
const normalize = (value) => String(value ?? "").trim().toLowerCase();
const scopeTopics = new Set(["deliverable", "features"]);
const topicOf = (field) => normalize(field.name).replace(/\s+/g, "_");
const isDecided = (field) => Boolean(field.value.trim()) && normalize(field.value) !== "to be confirmed";

export function buildEditableBrief(rawBrief, analysis) {
  const fields = rawBrief.fields.map((field) => ({
    ...field,
    originalValue: field.value,
    originalStatus: field.status,
    originalQuote: field.quote,
    edited: false,
  }));
  // Backend checklist items are exact confirmed deliverable/feature quotes, not
  // all confirmed fields (budgets, deadlines, audiences etc. are not deliverables).
  const checklist = rawBrief.checklist.flatMap((item) => {
    const topic = analysis.claims.find((claim) =>
      claim.label === "confirmed" && scopeTopics.has(claim.topic) &&
      normalize(claim.quote) === normalize(item.item)
    )?.topic;
    return topic && item.status === "confirmed" ? [{ ...item, topic }] : [];
  });
  return { ...rawBrief, fields, checklist };
}

export function withFieldEdit(field, value) {
  const edited = value !== field.originalValue;
  return {
    ...field,
    value,
    edited,
    // Keep original classification internally; never present an edited value as
    // source-confirmed, and never attach its old evidence to new wording.
    status: edited ? "manual" : field.originalStatus,
    quote: edited ? null : field.originalQuote,
  };
}

export function currentChecklist(brief) {
  const editedTopics = new Set(brief.fields.filter((f) => f.edited).map(topicOf));
  return brief.checklist.filter((item) => !editedTopics.has(item.topic));
}

export function manualChecklist(brief) {
  return brief.fields.filter((f) => f.edited && scopeTopics.has(topicOf(f)) && isDecided(f))
    .map((f) => ({ item: f.value.trim(), status: "manual" }));
}

export function outputSnapshot(brief, questions) {
  return {
    title: brief.fields.some(f => f.edited && topicOf(f) === "deliverable") ? "Project brief (user-edited scope)" : brief.title || "Project brief",
    fields: brief.fields.map(({ name, value, status, quote, edited }) => ({
      name, value, status, quote: edited ? null : quote, edited: Boolean(edited),
    })),
    checklist: currentChecklist(brief).map(({ item, status }) => ({ item, status })),
    manual_checklist: manualChecklist(brief),
    exclusions: brief.exclusions.map(({ text, quote }) => ({ text, quote })),
    questions: questions.map(({ text, why }, index) => ({ text, why, priority: index + 1 })),
  };
}

export function buildMarkdown(snapshot) {
  const lines = [`# ${snapshot.title}`, "", "## Confirmed Scope"];
  const confirmed = snapshot.fields.filter((f) => f.status === "confirmed");
  if (!confirmed.length) lines.push("- None confirmed yet.");
  for (const f of confirmed) lines.push(`- **${f.name}:** ${f.value}${f.quote ? ` (evidence: "${f.quote}")` : ""}`);
  const edited = snapshot.fields.filter((f) => f.edited);
  if (edited.length) {
    lines.push("", "## User-edited scope (not source-confirmed)");
    for (const f of edited) lines.push(`- **${f.name}:** ${f.value.trim() || "To be confirmed"} (edited by you)`);
  }
  lines.push("", "## Exclusions");
  if (!snapshot.exclusions.length) lines.push("- None stated.");
  for (const e of snapshot.exclusions) lines.push(`- ${e.text}${e.quote ? ` ("${e.quote}")` : ""}`);
  lines.push("", "## Open decisions (To be confirmed)");
  const open = snapshot.fields.filter((f) => ["missing", "unclear"].includes(f.status));
  if (!open.length) lines.push("- No unedited open fields.");
  for (const f of open) lines.push(`- **${f.name}:** ${f.value}`);
  lines.push("", "## Confirmed deliverables checklist");
  if (!snapshot.checklist.length) lines.push("- None confirmed yet.");
  for (const c of snapshot.checklist) lines.push(`- [ ] ${c.item}`);
  if (snapshot.manual_checklist.length) {
    lines.push("", "## User-edited deliverables (not source-confirmed)");
    for (const c of snapshot.manual_checklist) lines.push(`- [ ] ${c.item}`);
  }
  lines.push("", "## Ranked client questions");
  if (!snapshot.questions.length) lines.push("- No open questions.");
  for (const q of snapshot.questions) lines.push(`${q.priority}. **[P${q.priority}]** ${q.text}${q.why ? ` _(${q.why})_` : ""}`);
  return lines.join("\n");
}

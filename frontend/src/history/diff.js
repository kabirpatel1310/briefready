// Compares two saved versions entirely in the browser.
import { withFieldEdit } from "../utils/briefOutput.js";
const norm = (v) => String(v ?? "").trim().toLowerCase();
const topic = (name) => norm(name).replace(/\s+/g, "_");
const present = (f) => Boolean(norm(f?.value)) && norm(f.value) !== "to be confirmed";
const firm = (f) => f.status === "confirmed" || f.status === "manual";

function normalizePageCount(value) {
  const m = norm(value).match(/^(\d+)\s*(?:pages?|pgs?)?$/);
  return m ? m[1] : null;
}

function valuesEquivalent(key, beforeVal, afterVal) {
  const a = norm(beforeVal);
  const b = norm(afterVal);
  if (a === b) return true;
  if (key === "pages") {
    const pa = normalizePageCount(a);
    const pb = normalizePageCount(b);
    if (pa !== null && pb !== null && pa === pb) return true;
  }
  return false;
}

function isExcludedIn(snapshot, key) {
  const exclusions = snapshot?.brief?.exclusions ?? [];
  return exclusions.some((ex) => {
    const t = norm(ex?.topic ?? "");
    const txt = norm(ex?.text ?? "");
    return (t && (t === key || t.replace(/_/g, " ") === key)) || (txt && txt.includes(key));
  });
}

function item(field, messages) {
  if (!present(field)) return null;
  const edited = Boolean(field.edited) || field.status === "manual";
  const quote = edited ? null : (field.quote ?? null);
  const message = quote ? [...(messages ?? [])].reverse().find((m) => m.text.includes(quote)) : null;
  return { value: field.value, status: field.status, quote, edited, message_id: message?.id ?? null };
}

export function diffSnapshots(earlier, later) {
  const byName = (s) => new Map((s?.brief?.fields ?? []).map((f) => [norm(f.name), f]));
  const old = byName(earlier);
  const now = byName(later);
  const rows = [];
  for (const key of new Set([...old.keys(), ...now.keys()])) {
    const before = item(old.get(key), earlier.messages);
    const after = item(now.get(key), later.messages);
    if (valuesEquivalent(key, before?.value, after?.value) && (before?.status ?? null) === (after?.status ?? null)) continue;
    const reversedExclusion =
      (!before && after && isExcludedIn(earlier, key)) ||
      (before && !after && isExcludedIn(later, key));
    const change = reversedExclusion
      ? "conflict"
      : !before
        ? "added"
        : !after
          ? "removed"
          : firm(before) && firm(after)
            ? "conflict"
            : "modified";
    rows.push({ field: (now.get(key) ?? old.get(key)).name, change, before, after });
  }
  const count = (c) => rows.filter((r) => r.change === c).length;
  return {
    from: { version_id: earlier.version_id, number: earlier.number, status: earlier.status, messages: earlier.messages ?? [] },
    to: { version_id: later.version_id, number: later.number, status: later.status, messages: later.messages ?? [] },
    summary: { added: count("added"), removed: count("removed"), modified: count("modified"), conflicts: count("conflict") },
    rows,
  };
}

// picks: { [field name]: { choice: "keep_earlier" | "use_newer" | "custom", value? } }
export function resolveBrief(earlier, later, picks = {}) {
  let { fields, checklist } = later.brief;
  const earlierFields = earlier.brief?.fields ?? [];
  const earlierChecklist = earlier.brief?.checklist ?? [];
  for (const [name, pick] of Object.entries(picks)) {
    const previous = earlierFields.find((f) => f.name === name);
    if (pick?.choice === "keep_earlier" && previous) {
      fields = fields.map((f) => (f.name === name ? { ...previous } : f));
      const t = topic(name);
      checklist = [...checklist.filter((c) => c.topic !== t), ...earlierChecklist.filter((c) => c.topic === t)];
    } else if (pick?.choice === "custom" && pick.value?.trim()) {
      fields = fields.map((f) => (f.name === name ? withFieldEdit(f, pick.value.trim()) : f));
    }
  }
  return { ...later.brief, fields, checklist };
}
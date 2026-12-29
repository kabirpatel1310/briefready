// Compares two saved versions entirely in the browser.
import { withFieldEdit } from "../utils/briefOutput.js";
const norm = (v) => String(v ?? "").trim().toLowerCase();
const topic = (name) => norm(name).replace(/\s+/g, "_");
const present = (f) => Boolean(norm(f?.value)) && norm(f.value) !== "to be confirmed";
const firm = (f) => f.status === "confirmed" || f.status === "manual";

const WORD_NUMBERS = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  fourteen: "14",
  fifteen: "15",
  twenty: "20",
  thirty: "30",
};

function semanticallyEqual(a, b, field = "") {
  const clean = (v) => {
    let text = norm(v);
    // Narrow style rule: only strip filler words "style" / "theme", keeping meaningful words like "with".
    if (field === "style") {
      text = text.replace(/\b(?:style|theme)\b/g, " ");
    }
    return text
      .replace(/[-–—]+/g, " ")
      .replace(/\s+/g, " ")
      .replace(/^(?:in|within|about|around|approx\.?|approximately)\s+/i, "")
      .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|fifteen|twenty|thirty)\b/g, (w) => WORD_NUMBERS[w] || w)
      .replace(/(\d+)\s+([a-z]+)s\b/g, "$1 $2")
      .trim();
  };
  return clean(a) === clean(b);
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
  const changeList = [
    ...(Array.isArray(later?.changes) ? later.changes : []),
    ...(Array.isArray(later?.unresolved_conflicts) ? later.unresolved_conflicts : []),
  ];
  for (const key of new Set([...old.keys(), ...now.keys()])) {
    let before = item(old.get(key), earlier.messages);
    let after = item(now.get(key), later.messages);
    const conflict = changeList.find(
      (c) => c && c.type === "contradiction" && !c.resolution && topic(c.topic) === topic(key)
    );
    const toItem = (c, snap) => ({
      value: c?.value || c?.quote || "",
      quote: c?.quote ?? null,
      status: "confirmed",
      edited: false,
      message_id: [...(snap?.messages ?? [])].reverse().find((m) => c?.quote && m.text.includes(c.quote))?.id ?? null,
    });
    if (conflict) {
      before = toItem(conflict.old, earlier);
      after = toItem(conflict.new, later);
    } else if (before && !after && now.get(key)?.status === "unclear") {
      // Unresolved field downgraded to "To be confirmed" must never render as "Removed / not present".
      const matchingReqs = (later?.requirements ?? []).filter(
        (r) => topic(r?.topic) === topic(key) && String(r?.quote || r?.value || "").trim()
      );
      const laterOnly = matchingReqs.find(
        (r) => !semanticallyEqual(r.quote || r.value, before.value, key)
      );
      after = laterOnly
        ? toItem(laterOnly, later)
        : {
            value: now.get(key)?.value || "To be confirmed",
            quote: now.get(key)?.quote ?? null,
            status: "unclear",
            edited: false,
            message_id: null,
          };
    }
    if (semanticallyEqual(before?.value, after?.value, key) && (before?.status ?? null) === (after?.status ?? null)) continue;
    const previouslyExcluded = !before && after && isExcludedIn(earlier, key);
    const nowExcluded = before && !after && isExcludedIn(later, key);
    const change = previouslyExcluded || nowExcluded
      ? "conflict"
      : !before
        ? "added"
        : !after
          ? "removed"
          : conflict || (firm(before) && firm(after))
            ? "conflict"
            : "modified";
    const row = { field: (now.get(key) ?? old.get(key)).name, change, before, after };
    if (previouslyExcluded) row.note = "previously excluded";
    else if (nowExcluded) row.note = "now excluded";
    rows.push(row);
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
  let fields = [...(later.brief?.fields ?? [])];
  let checklist = [...(later.brief?.checklist ?? [])];
  let exclusions = [...(later.brief?.exclusions ?? [])];
  const earlierFields = earlier.brief?.fields ?? [];
  const earlierChecklist = earlier.brief?.checklist ?? [];
  const earlierExclusions = earlier.brief?.exclusions ?? [];

  for (const [name, pick] of Object.entries(picks)) {
    const t = topic(name);
    const keyLower = norm(name);
    const previous = earlierFields.find((f) => norm(f.name) === keyLower);
    const earlierMatchingExcl = earlierExclusions.filter((ex) => {
      const exT = norm(ex?.topic ?? "");
      const exTxt = norm(ex?.text ?? "");
      return (exT && (exT === t || exT.replace(/_/g, " ") === keyLower)) || (exTxt && exTxt.includes(keyLower));
    });

    if (pick?.choice === "keep_earlier") {
      if (previous) {
        const idx = fields.findIndex((f) => norm(f.name) === keyLower);
        if (idx >= 0) {
          fields = fields.map((f, i) => (i === idx ? { ...previous } : f));
        } else {
          // Restore a removed field that is absent from later.brief.fields
          fields = [...fields, { ...previous }];
        }
        checklist = [...checklist.filter((c) => norm(c.topic) !== t), ...earlierChecklist.filter((c) => norm(c.topic) === t)];
      } else if (earlierMatchingExcl.length > 0) {
        // Earlier version excluded this topic; remove newly added field & checklist and restore exclusion
        fields = fields.filter((f) => norm(f.name) !== keyLower);
        checklist = checklist.filter((c) => norm(c.topic) !== t);
      }

      if (earlierMatchingExcl.length > 0) {
        const existingKeys = new Set(exclusions.map((e) => norm(e?.text)));
        for (const ex of earlierMatchingExcl) {
          if (!existingKeys.has(norm(ex?.text))) {
            exclusions = [...exclusions, { ...ex }];
            existingKeys.add(norm(ex?.text));
          }
        }
      }
    } else if (pick?.choice === "use_newer") {
      // If later's brief field had "To be confirmed" from an unresolved contradiction, apply the newer conflicting value.
      const changeList = [
        ...(Array.isArray(later?.changes) ? later.changes : []),
        ...(Array.isArray(later?.unresolved_conflicts) ? later.unresolved_conflicts : []),
      ];
      const conflict = changeList.find((c) => c && c.type === "contradiction" && topic(c.topic) === t);
      const newerVal = String(pick.value || conflict?.new?.value || conflict?.new?.quote || "").trim();
      const newerQuote = conflict?.new?.quote ?? (newerVal || null);
      if (newerVal) {
        const idx = fields.findIndex((f) => norm(f.name) === keyLower);
        const updatedField = {
          ...(idx >= 0 ? fields[idx] : { name }),
          value: newerVal,
          status: "confirmed",
          quote: newerQuote,
          edited: false,
        };
        if (idx >= 0) {
          fields = fields.map((f, i) => (i === idx ? updatedField : f));
        } else {
          fields = [...fields, updatedField];
        }
      }
    } else if (pick?.choice === "custom" && pick.value?.trim()) {
      const idx = fields.findIndex((f) => norm(f.name) === keyLower);
      if (idx >= 0) {
        fields = fields.map((f, i) => (i === idx ? withFieldEdit(f, pick.value.trim()) : f));
      } else if (previous) {
        fields = [...fields, withFieldEdit(previous, pick.value.trim())];
      }
    }
  }
  return { ...later.brief, fields, checklist, exclusions };
}
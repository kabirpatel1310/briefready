const normVal = (v) => String(v ?? "").trim().toLowerCase();

function getTopicQuote(version, topic) {
  const t = normVal(topic);
  if (!version || !t) return "";
  const reqs = Array.isArray(version.requirements) ? version.requirements : [];
  const req = reqs.find((r) => normVal(r?.topic) === t && normVal(r?.label) !== "excluded");
  if (req) return normVal(req.quote || req.value || req.text);
  const fields = Array.isArray(version.brief?.fields) ? version.brief.fields : [];
  const field = fields.find((f) => normVal(f?.name).replace(/\s+/g, "_") === t);
  if (field && normVal(field.value) !== "to be confirmed") {
    return normVal(field.quote || field.value);
  }
  return "";
}

/**
 * Selects the best pre-conflict `before` snapshot for POST /history/receipt.
 * Avoids off-by-one selection (e.g. v2 already holding the new deadline) by
 * walking backward to find the most recent version with a genuinely different
 * value for any resolved topic.
 */
export function selectBeforeVersionForReceipt(versions = [], currentVersion = null, resolutions = []) {
  if (!Array.isArray(versions) || versions.length < 2 || !currentVersion) return null;
  const currentIdx = versions.findIndex(
    (v) => v && currentVersion.version_id && v.version_id === currentVersion.version_id
  );
  const prior = (currentIdx >= 0 ? versions.slice(0, currentIdx) : versions.slice(0, -1)).filter(Boolean);
  if (!prior.length) return null;

  const activeRes = [
    ...(Array.isArray(currentVersion.resolutions) ? currentVersion.resolutions : []),
    ...(Array.isArray(resolutions) ? resolutions : []),
  ];
  const topics = [...new Set(activeRes.map((r) => normVal(r?.topic || r?.key)).filter(Boolean))];
  if (topics.length > 0) {
    for (let i = prior.length - 1; i >= 0; i -= 1) {
      const candidate = prior[i];
      const differs = topics.some((t) => {
        const curQ = getTopicQuote(currentVersion, t);
        const candQ = getTopicQuote(candidate, t);
        return candQ && candQ !== curQ;
      });
      if (differs) return candidate;
    }
  }
  return prior.at(-1) ?? null;
}

import LZString from "lz-string";

const MAX_ENCODED = 120000;
const MAX_JSON = 240000;
const text = (v) => typeof v === "string" && v.length <= 20000;
const nonempty = (v) => text(v) && v.trim().length > 0;
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const list = (v, check) => Array.isArray(v) && v.length <= 200 && v.every(check);
const quote = (v) => v == null || text(v);
const status = new Set(["confirmed", "unclear", "missing", "excluded", "manual"]);

export function validSharePayload(p) {
  return object(p) && nonempty(p.title)
    && list(p.fields, (f) => object(f) && nonempty(f.name) && text(f.value) &&
      status.has(f.status) && quote(f.quote) && (f.edited == null || typeof f.edited === "boolean"))
    && list(p.checklist, (c) => object(c) && nonempty(c.item) &&
      (c.status == null || c.status === "confirmed"))
    && list(p.manual_checklist ?? [], (c) => object(c) && nonempty(c.item) && c.status === "manual")
    && list(p.exclusions, (e) => object(e) && nonempty(e.text) && quote(e.quote))
    && list(p.questions, (q) => object(q) && nonempty(q.text) && (q.why == null || text(q.why)) &&
      Number.isInteger(q.priority) && q.priority >= 1 && q.priority <= 200);
}

export function encodeSharePayload(payload) {
  if (!validSharePayload(payload)) throw new Error("This brief cannot be shared in its current format.");
  const json = JSON.stringify(payload);
  if (json.length > MAX_JSON) throw new Error("Brief too large for a share link. Download Markdown instead.");
  const encoded = LZString.compressToEncodedURIComponent(json);
  if (encoded.length > MAX_ENCODED) throw new Error("Brief too large for a share link. Download Markdown instead.");
  return encoded;
}

export function decodeSharePayload(encoded) {
  if (typeof encoded !== "string" || !encoded || encoded.length > MAX_ENCODED ||
      !/^[A-Za-z0-9+\-$]+$/.test(encoded)) return null;
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json || json.length > MAX_JSON) return null;
    const parsed = JSON.parse(json);
    if (!validSharePayload(parsed)) return null;
    // Do not present legacy manually edited values as source-backed.
    return {
      ...parsed,
      fields: parsed.fields.map((f) => f.edited ? { ...f, status: "manual", quote: null } : f),
      manual_checklist: parsed.manual_checklist ?? [],
    };
  } catch {
    return null;
  }
}

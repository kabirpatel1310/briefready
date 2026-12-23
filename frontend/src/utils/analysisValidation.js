// Reject malformed successful responses rather than crash or display ungrounded offsets.
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const string = (v) => typeof v === "string";
const list = (v, fn) => Array.isArray(v) && v.every(fn);
const labels = new Set(["confirmed", "unclear", "missing", "excluded"]);
const topics = new Set(["deliverable","goal","audience","pages","features","content","style","deadline","budget","platform","hosting","maintenance","payments","accounts","integrations","definition_of_done","exclusions"]);
const question = (q) => object(q) && string(q.id) && string(q.text) && string(q.why) && topics.has(q.topic) && Number.isInteger(q.priority);
export function validAnalysis(data, source) {
  const points = Array.from(source);
  const claim = (c, allowed) => object(c) && string(c.id) && string(c.text) && string(c.reason)
    && topics.has(c.topic) && allowed.includes(c.label) && string(c.quote) && !!c.quote.trim()
    && Number.isInteger(c.start) && Number.isInteger(c.end) && c.start >= 0
    && c.end > c.start && c.end <= points.length && points.slice(c.start, c.end).join("") === c.quote;
  const value = (v) => object(v) && string(v.value) && (v.quote == null || string(v.quote));
  const field = (f) => object(f) && string(f.name) && string(f.value) && labels.has(f.status) && (f.quote == null || string(f.quote))
    && (f.status !== "confirmed" || (string(f.quote) && data.claims.some(c => c.label === "confirmed" && c.quote === f.quote && c.topic === f.name.trim().toLowerCase().replace(/\s+/g,"_"))));
  return object(data) && ["llm","rules_only"].includes(data.mode)
    && ["website","app","design","other"].includes(data.request_type)
    && object(data.completeness) && Number.isInteger(data.completeness.stated) && Number.isInteger(data.completeness.total)
    && list(data.claims, c => claim(c, ["confirmed","unclear"]))
    && list(data.excluded, c => claim(c, ["excluded"]))
    && list(data.missing, m => object(m) && topics.has(m.topic) && string(m.reason) && ["high","medium","low"].includes(m.importance))
    && list(data.vague_terms, v => object(v) && string(v.term) && string(v.ask))
    && list(data.questions, question)
    && list(data.warnings, string)
    && list(data.changes, c => object(c) && topics.has(c.topic) && ["new_info","update","contradiction"].includes(c.type) && (c.old == null || value(c.old)) && value(c.new))
    && object(data.brief) && string(data.brief.title) && list(data.brief.fields, field)
    && list(data.brief.checklist, c => object(c) && string(c.item) && c.status === "confirmed" && data.claims.some(cl => cl.label === "confirmed" && ["deliverable","features"].includes(cl.topic) && cl.quote.trim().toLowerCase() === c.item.trim().toLowerCase()))
    && list(data.brief.exclusions, e => object(e) && string(e.text) && string(e.quote) && data.excluded.some(c => c.quote === e.quote && c.topic === e.topic))
    && list(data.brief.needs_clarification, c => object(c) && string(c.note) && topics.has(c.topic));
}

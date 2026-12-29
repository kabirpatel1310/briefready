import test from "node:test";
import assert from "node:assert/strict";
import LZString from "lz-string";
import { buildEditableBrief, withFieldEdit, outputSnapshot, buildMarkdown } from "../src/utils/briefOutput.js";
import { encodeSharePayload, decodeSharePayload, validSharePayload } from "../src/utils/sharePayload.js";
import { validAnalysis } from "../src/utils/analysisValidation.js";
import { diffSnapshots, resolveBrief } from "../src/history/diff.js";
import { listSnapshots, saveSnapshot, createProject, clearSnapshots } from "../src/history/store.js";
import { buildSnapshot } from "../src/history/buildSnapshot.js";
import {
  buildLedgerEntries,
  clearLedgerEvents,
  listLedgerEvents,
  makeRequirementId,
  recordLedgerEvent,
} from "../src/history/ledger.js";
import { buildFilteredPayload } from "../src/shares/store.js";
import {
  buildGitHubIssuesMarkdown,
  buildJiraJson,
  buildPrintHtml,
  buildTasksCsv,
  buildVersionedHtml,
  buildVersionedJson,
  buildVersionedMarkdown,
  safeExportFilename,
  sanitizeExportSnapshot,
} from "../src/utils/exportFormats.js";
import { buildTraceabilityMatrix } from "../src/utils/traceability.js";
import {
  PROJECT_TEMPLATES,
  buildTemplatePromptSnippet,
  filterTemplateGroupsByCoverage,
  getProjectTemplate,
  inferTemplatePromptTopic,
  toggleSelectedPrompt,
} from "../src/data/projectTemplates.js";
import {
  buildCombinedText,
  buildOpenTopicQuestions,
  canonicalQuestionSignature,
  shouldApplyAnswersOnSkip,
} from "../src/utils/clarifications.js";
import {
  classifyInputIntentLocal,
  isRejectedIntentResponse,
} from "../src/utils/inputIntent.js";
import {
  approvalReason,
  hasOpposingEvidence,
  proposalIsStale,
  restoreAnalysis,
} from "../src/utils/workspaceSafety.js";
import { inspectGraphIntegrity } from "../src/utils/graphChecks.js";
import {
  addResponsibility,
  deleteResponsibility,
  listResponsibilities,
  updateResponsibilityStatus,
} from "../src/history/responsibilities.js";
import { listProposals, saveProposals } from "../src/history/proposals.js";
import { deleteShareMetaForProject, toBackendHistorySnapshot } from "../src/api.js";
import { selectBeforeVersionForReceipt } from "../src/history/receiptHelpers.js";
import { readFileSync } from "node:fs";
const source = "Site for our bakery. Budget ₹20,000. No online payments.";
const analysis = {
  claims: [
    { topic:"deliverable",label:"confirmed",quote:"Site" },
    { topic:"deliverable",label:"confirmed",quote:"Logo" },
    { topic:"features",label:"confirmed",quote:"Contact form" },
    { topic:"budget",label:"confirmed",quote:"₹20,000" },
    { topic:"features",label:"unclear",quote:"Blog" },
  ],
  brief: {
    title:"Website project brief",
    fields:[
      { name:"Deliverable",value:"Site; Logo",status:"confirmed",quote:"Site" },
      { name:"Features",value:"Contact form",status:"confirmed",quote:"Contact form" },
      { name:"Budget",value:"₹20,000",status:"confirmed",quote:"₹20,000" },
      { name:"Payments",value:"To be confirmed",status:"excluded",quote:null },
      { name:"Goal",value:"To be confirmed",status:"missing",quote:null },
    ],
    checklist:[
      { item:"Site",status:"confirmed" },{ item:"Logo",status:"confirmed" },
      { item:"Contact form",status:"confirmed" },{ item:"₹20,000",status:"confirmed" },
      { item:"Blog",status:"confirmed" },{ item:"Unrelated",status:"confirmed" },
    ],
    exclusions:[{ text:"No online payments",quote:"No online payments" }],
    needs_clarification:[],
  },
};
const questions=[{ text:"What is the goal?", why:"Clarifies scope" }];
const snapshot = (brief=buildEditableBrief(analysis.brief,analysis))=>outputSnapshot(brief,questions);
test("confirmed checklist only contains evidence-backed deliverable and feature entries",()=>{
  assert.deepEqual(snapshot().checklist.map(c=>c.item),["Site","Logo","Contact form"]);
});
test("scope edit removes every stale checklist item from the edited topic and keeps unrelated scope",()=>{
  const brief=buildEditableBrief(analysis.brief,analysis);
  brief.fields[0]=withFieldEdit(brief.fields[0],"Site");
  const result=snapshot(brief);
  assert.deepEqual(result.checklist.map(c=>c.item),["Contact form"]);
  assert.deepEqual(result.manual_checklist,[{item:"Site",status:"manual"}]);
  assert.equal(result.fields[0].quote,null);
  assert.equal(result.fields[0].status,"manual");
  assert.doesNotMatch(buildMarkdown(result),/\bLogo\b/);
});
test("user-edited budget does not become a deliverable",()=>{
  const brief=buildEditableBrief(analysis.brief,analysis);
  brief.fields[2]=withFieldEdit(brief.fields[2],"₹30,000");
  assert.equal(snapshot(brief).manual_checklist.length,0);
  assert(!buildMarkdown(snapshot(brief)).includes("₹20,000"));
});
test("restoring original field restores evidence and checklist",()=>{
  const brief=buildEditableBrief(analysis.brief,analysis);
  brief.fields[0]=withFieldEdit(withFieldEdit(brief.fields[0],"Site"),"Site; Logo");
  assert.deepEqual(snapshot(brief),snapshot());
});
test("blank or undecided manual scope is not exported as a deliverable",()=>{
  const brief=buildEditableBrief(analysis.brief,analysis);
  brief.fields[0]=withFieldEdit(brief.fields[0],"To be confirmed");
  assert.equal(snapshot(brief).manual_checklist.length,0);
  assert.deepEqual(snapshot(brief).checklist.map(c=>c.item),["Contact form"]);
});
test("share round trip exactly preserves current snapshot",()=>{
  assert.deepEqual(decodeSharePayload(encodeSharePayload(snapshot())),snapshot());
});
test("edited share omits original value and quote",()=>{
  const brief=buildEditableBrief(analysis.brief,analysis);
  brief.fields[0]=withFieldEdit(brief.fields[0],"Native iOS app");
  const decoded=decodeSharePayload(encodeSharePayload(snapshot(brief)));
  assert.equal(decoded.fields[0].value,"Native iOS app");
  assert.equal(decoded.fields[0].quote,null);
  assert(!("originalValue" in decoded.fields[0]));
});
test("malformed decoded nested arrays rejected",()=>{
  for(const bad of [{...snapshot(),fields:[null]},{...snapshot(),checklist:[{item:{bad:true}}]},{...snapshot(),questions:"wrong"},{...snapshot(),exclusions:[null]}]){
    assert.equal(decodeSharePayload(LZString.compressToEncodedURIComponent(JSON.stringify(bad))),null);
  }
});
test("invalid and oversized share hashes rejected",()=>{
  assert.equal(decodeSharePayload("bad"),null);
  assert.equal(decodeSharePayload("a".repeat(120001)),null);
  assert.equal(decodeSharePayload("!@#"),null);
});
test("legacy edited fields no longer display old confirmation or quote",()=>{
  const p=snapshot();p.fields[0].edited=true;
  const out=decodeSharePayload(LZString.compressToEncodedURIComponent(JSON.stringify(p)));
  assert.equal(out.fields[0].status,"manual");
  assert.equal(out.fields[0].quote,null);
});
test("schema validates exact Unicode code-point offsets and rejects shifted quote",()=>{
  const f=JSON.parse(readFileSync(new URL("../src/mock/exampleResponse.json",import.meta.url),"utf8")).responses["Build a modern website quickly."];
  // The legacy fixture may omit optional contract fields; use the canonical response shape.
  const src="😀 Build a modern website quickly.";
  f.claims=f.claims.map(c=>({...c,start:c.start+2,end:c.end+2}));
  f.excluded??=[]; f.changes??=[]; f.warnings??=[]; f.vague_terms??=[];
  f.brief.needs_clarification??=[]; f.brief.exclusions??=[];
  f.brief.checklist=f.brief.checklist.map(c=>({...c,status:"confirmed"}));
  assert.equal(validAnalysis(f,src),true);
  f.claims[0].start++;
  assert.equal(validAnalysis(f,src),false);
});
test("malformed success cannot crash editor",()=>{
  assert.equal(validAnalysis(null,source),false);
  assert.equal(validAnalysis({claims:[]},source),false);
});
test("share generation refuses incomplete payload",()=>assert.throws(()=>encodeSharePayload({title:"x"})));

test("real diffSnapshots compares saved snapshots and flags conflicts, additions, removals",()=>{
  const v1 = {
    version_id: "v1", number: 1, status: "draft",
    messages: [{ id: "m1", role: "client", text: "Need a website. Budget ₹20,000. Monthly maintenance." }],
    brief: {
      fields: [
        { name: "Budget", value: "₹20,000", status: "confirmed", quote: "Budget ₹20,000" },
        { name: "Maintenance", value: "Monthly", status: "confirmed", quote: "Monthly maintenance" },
      ],
      checklist: [], exclusions: [],
    },
  };
  const v2 = {
    version_id: "v2", number: 2, status: "draft",
    messages: [
      ...v1.messages,
      { id: "m2", role: "client", text: "Actually budget ₹35,000 and add contact form." },
    ],
    brief: {
      fields: [
        { name: "Budget", value: "₹35,000", status: "confirmed", quote: "budget ₹35,000" },
        { name: "Features", value: "Contact form", status: "confirmed", quote: "contact form" },
      ],
      checklist: [], exclusions: [],
    },
  };
  const d = diffSnapshots(v1, v2);
  assert.equal(d.summary.conflicts, 1);
  assert.equal(d.summary.added, 1);
  assert.equal(d.summary.removed, 1);
  const resolved = resolveBrief(v1, v2, { Budget: { choice: "keep_earlier" } });
  assert.equal(resolved.fields.find((f) => f.name === "Budget").value, "₹20,000");
  const custom = resolveBrief(v1, v2, { Budget: { choice: "custom", value: "₹28,000" } });
  const cf = custom.fields.find((f) => f.name === "Budget");
  assert.equal(cf.value, "₹28,000");
  assert.equal(cf.status, "manual");
  assert.equal(cf.quote, null);
});

test("buildFilteredPayload strips hidden fields and respects privacy toggles",()=>{
  const snap = snapshot();
  const filtered = buildFilteredPayload(snap, {
    version_number: 2,
    version_status: "approved",
    original_text: "Secret raw client text",
    visibility: {
      evidence: false,
      original_wording: false,
      open_questions: false,
      exclusions: false,
      change_history: false,
      hidden_fields: ["Budget"],
    },
  });
  assert.equal(filtered.fields.some((f) => f.name === "Budget"), false);
  assert.equal(JSON.stringify(filtered).includes("₹20,000"), false);
  assert.equal(filtered.fields.every((f) => !("quote" in f)), true);
  assert.equal(filtered.questions.length, 0);
  assert.equal(filtered.exclusions.length, 0);
  assert.equal("original_text" in filtered, false);
});

test("versioned exports stamp version, status, DRAFT watermark, and escape HTML",()=>{
  const snap = snapshot();
  snap.fields[0] = withFieldEdit(snap.fields[0], "<script>alert(1)</script>");
  const md = buildVersionedMarkdown(snap, { versionNumber: 3, approved: false });
  assert.match(md, /DRAFT — v3/);
  const json = JSON.parse(buildVersionedJson(snap, { versionNumber: 3, approved: true }));
  assert.equal(json.version_number, 3);
  assert.equal(json.status, "approved");
  assert.equal(json.draft_watermark, false);
  const html = buildVersionedHtml(snap, { versionNumber: 3, approved: false });
  assert.match(html, />DRAFT</);
  assert.equal(html.includes("<script>alert(1)</script>"), false);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test("history retains more than 5 versions and can compare v1 with v7",()=>{
  const data = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    },
  };
  const project = createProject("Retention Test");
  for (let i = 1; i <= 7; i++) {
    const res = saveSnapshot(
      {
        trigger: i === 1 ? "analyze" : "reply",
        status: "approved",
        sourceText: `Budget ₹${i}0,000`,
        content: JSON.stringify({ i }),
        messages: [{ id: "m1", role: "client", text: `Budget ₹${i}0,000` }],
        requirements: [],
        brief: {
          title: "Brief",
          fields: [{ name: "Budget", value: `₹${i}0,000`, status: "confirmed", quote: `Budget ₹${i}0,000` }],
          checklist: [],
          exclusions: [],
        },
      },
      project.project_id
    );
    assert.equal(res.ok, true);
  }
  const versions = listSnapshots(project.project_id);
  assert.equal(versions.length, 7);
  assert.equal(versions[0].number, 1);
  assert.equal(versions[6].number, 7);
  const diff = diffSnapshots(versions[0], versions[6]);
  assert.equal(diff.summary.conflicts, 1);
  assert.equal(diff.rows[0].before.value, "₹10,000");
  assert.equal(diff.rows[0].after.value, "₹70,000");
  clearSnapshots(project.project_id);
});

test("approving unchanged draft updates in place; editing after approval creates new draft",()=>{
  const data = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    },
  };
  const project = createProject("Approval In-Place Test");
  const brief1 = {
    title: "Brief",
    fields: [{ name: "Budget", value: "₹20,000", status: "confirmed", quote: "₹20,000" }],
    checklist: [],
    exclusions: [],
  };
  const v1Draft = buildSnapshot(null, { sourceText: "Budget ₹20,000", analysis, brief: brief1, approved: false }, project.project_id);
  assert.equal(v1Draft.ok, true);
  assert.equal(v1Draft.snapshot.number, 1);
  assert.equal(v1Draft.snapshot.status, "draft");

  // Approve unchanged draft -> MUST update v1 in place, NOT create v2
  const v1Approved = buildSnapshot(v1Draft.snapshot, { sourceText: "Budget ₹20,000", analysis, brief: brief1, approved: true }, project.project_id);
  assert.equal(v1Approved.ok, true);
  assert.equal(v1Approved.snapshot.number, 1);
  assert.equal(v1Approved.snapshot.status, "approved");
  assert.equal(listSnapshots(project.project_id).length, 1);

  // Edit approved version -> MUST leave v1 approved immutable and create v2 draft
  const brief2 = {
    ...brief1,
    fields: [{ name: "Budget", value: "₹35,000", status: "manual", quote: null, edited: true }],
  };
  const v2Draft = buildSnapshot(v1Approved.snapshot, { sourceText: "Budget ₹20,000", analysis, brief: brief2, approved: true }, project.project_id);
  assert.equal(v2Draft.ok, true);
  assert.equal(v2Draft.snapshot.number, 2);
  assert.equal(v2Draft.snapshot.status, "draft");
  const all = listSnapshots(project.project_id);
  assert.equal(all.length, 2);
  assert.equal(all[0].status, "approved");
  assert.equal(all[0].brief.fields[0].value, "₹20,000");
  assert.equal(all[1].status, "draft");
  assert.equal(all[1].brief.fields[0].value, "₹35,000");
  clearSnapshots(project.project_id);
});

test("diffSnapshots treats 3-page and 3 pages as equivalent and flags reversed exclusions as conflict",()=>{
  const v1 = {
    version_id: "v1", number: 1, status: "draft",
    messages: [{ id: "m1", role: "client", text: "3-page site. No payments." }],
    brief: {
      fields: [{ name: "Pages", value: "3-page", status: "confirmed", quote: "3-page" }],
      checklist: [],
      exclusions: [{ topic: "payments", text: "No payments", quote: "No payments" }],
    },
  };
  const v2 = {
    version_id: "v2", number: 2, status: "draft",
    messages: [{ id: "m1", role: "client", text: "3 pages site. Add payments." }],
    brief: {
      fields: [
        { name: "Pages", value: "3 pages", status: "confirmed", quote: "3 pages" },
        { name: "Payments", value: "Stripe", status: "confirmed", quote: "payments" },
      ],
      checklist: [],
      exclusions: [],
    },
  };
  const d = diffSnapshots(v1, v2);
  assert.equal(d.rows.some((r) => r.field === "Pages"), false);
  const payRow = d.rows.find((r) => r.field === "Payments");
  assert.equal(payRow.change, "conflict");
  assert.equal(payRow.note, "previously excluded");
});

test("Decision Ledger records deduplicated, project-isolated events and links blockers/evidence",()=>{
  const data = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    },
  };
  assert.deepEqual(listLedgerEvents("legacy-proj"), []);
  const r1 = recordLedgerEvent("proj-a", {
    type: "version_approved",
    summary: "Approved v1",
    topic: "budget",
    version_number: 1,
    dedupe_key: "approve:v1",
  });
  assert.equal(r1.ok, true);
  const rDup = recordLedgerEvent("proj-a", {
    type: "version_approved",
    summary: "Approved v1",
    dedupe_key: "approve:v1",
  });
  assert.equal(rDup.duplicate, true);
  assert.equal(listLedgerEvents("proj-a").length, 1);
  assert.equal(listLedgerEvents("proj-b").length, 0);

  const idA = makeRequirementId("budget", "₹20,000");
  assert.equal(idA, makeRequirementId("Budget", "₹20,000"));

  const entries = buildLedgerEntries({
    analysis: {
      claims: [{ topic: "budget", label: "confirmed", quote: "₹20,000", start: 10, end: 17 }],
      excluded: [],
    },
    brief: {
      fields: [{ name: "Budget", value: "₹20,000", status: "confirmed", quote: "₹20,000", edited: false }],
    },
    questions: [{ topic: "budget", text: "Is GST included?" }],
    versions: [{ number: 1, status: "approved" }],
    events: listLedgerEvents("proj-a"),
    readiness: { blockers: [{ id: "b1", linked_topic: "budget", title: "Confirm GST", next_action: "Ask client" }] },
  });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].requirement_id, idA);
  assert.equal(entries[0].questions.length, 1);
  assert.equal(entries[0].blockers.length, 1);
  assert.equal(entries[0].events.length, 1);
  clearLedgerEvents("proj-a");
});

test("inspectGraphIntegrity detects cycles, dangling edges, and duplicates without mutating inputs",()=>{
  const nodes = [{ id: "a" }, { id: "b" }];
  const edges = [
    { from: "a", to: "b", relation: "blocks" },
    { from: "b", to: "a", relation: "blocks" },
    { from: "a", to: "b", relation: "blocks" },
    { from: "a", to: "missing", relation: "requires" },
  ];
  const res = inspectGraphIntegrity(nodes, edges);
  assert.equal(res.hasCycle, true);
  assert.deepEqual(res.cycleNodes.sort(), ["a", "b"]);
  assert.equal(res.duplicateEdges, 1);
  assert.equal(res.danglingEdges.length, 1);
});

test("responsibilities and proposals stay isolated per project",()=>{
  const data = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    },
  };
  const added = addResponsibility("p1", { description: "Provide logo", assigned_to: "client", due_date: "2027-01-10" });
  assert.equal(added.ok, true);
  assert.equal(listResponsibilities("p1").length, 1);
  assert.equal(listResponsibilities("p2").length, 0);
  const updated = updateResponsibilityStatus("p1", added.item.responsibility_id, "completed");
  assert.equal(updated.ok, true);
  assert.equal(listResponsibilities("p1")[0].status, "completed");
  deleteResponsibility("p1", added.item.responsibility_id);
  assert.equal(listResponsibilities("p1").length, 0);

  assert.equal(saveProposals("p1", [{ proposal_id: "prop-1", status: "proposed" }]), true);
  assert.equal(listProposals("p1").length, 1);
  assert.equal(listProposals("p2").length, 0);
});

test("deleteShareMetaForProject removes only deleted project tokens and preserves others",()=>{
  const data = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    },
  };
  data.set(
    "briefready.shareMeta.v1",
    JSON.stringify([
      { share_id: "s1", project_id: "p1", manage_token: "tok-1" },
      { share_id: "s2", project_id: "p2", manage_token: "tok-2" },
    ])
  );
  deleteShareMetaForProject("p1");
  const remaining = JSON.parse(data.get("briefready.shareMeta.v1"));
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].share_id, "s2");
});

test("phase 7: all 7 project-type templates exist and insert optional prompts only", () => {
  const expectedIds = [
    "website",
    "ecommerce",
    "mobile_app",
    "saas",
    "ai_app",
    "automation",
    "general",
  ];
  assert.equal(PROJECT_TEMPLATES.length, 7);
  for (const id of expectedIds) {
    const tpl = getProjectTemplate(id);
    assert.ok(tpl, `missing template ${id}`);
    assert.ok(tpl.groups.length >= 1, `template ${id} must have prompt groups`);
    for (const g of tpl.groups) {
      assert.ok(g.prompts.length >= 1);
      for (const p of g.prompts) {
        const snippet = buildTemplatePromptSnippet(tpl, p);
        assert.match(snippet, /\[Question to confirm/);
      }
    }
  }
});

test("phase 7: exports respect client_ready vs internal visibility, responsibilities, escaping, and safe filenames", () => {
  const snap = {
    title: "Bakery <Site> & App",
    fields: [
      { name: "Deliverable", value: "3-page site", status: "confirmed", quote: "3-page site", edited: false },
    ],
    checklist: [{ item: "3-page site", status: "confirmed" }],
    manual_checklist: [],
    exclusions: [{ text: "No blog", quote: "internal quote about blog" }],
    questions: [{ text: "Launch date?", why: "Internal risk rationale", priority: 1 }],
    manage_token: "SHOULD_NEVER_EXPORT",
  };
  const responsibilities = [
    { description: "Send logo files", assigned_to: "client", status: "pending" },
  ];

  const clientJson = JSON.parse(
    buildVersionedJson(snap, {
      versionNumber: 2,
      approved: true,
      visibility: "client_ready",
      includeResponsibilities: true,
      responsibilities,
    })
  );
  assert.equal(clientJson.visibility, "client_ready");
  assert.equal(clientJson.brief.exclusions[0].quote, null);
  assert.equal(clientJson.brief.questions[0].why, "");
  assert.equal(clientJson.brief.manage_token, undefined);
  assert.equal(clientJson.responsibilities.length, 1);

  const internalMd = buildVersionedMarkdown(snap, {
    versionNumber: 2,
    approved: false,
    visibility: "internal",
    includeResponsibilities: false,
    responsibilities,
  });
  assert.match(internalMd, /Internal/);
  assert.match(internalMd, /Internal risk rationale/);
  assert.doesNotMatch(internalMd, /## Responsibilities/);
  assert.doesNotMatch(internalMd, /SHOULD_NEVER_EXPORT/);

  const html = buildVersionedHtml(snap, {
    versionNumber: 2,
    approved: false,
    visibility: "client_ready",
    includeResponsibilities: true,
    responsibilities,
  });
  assert.match(html, /Bakery &lt;Site&gt; &amp; App/);
  assert.match(html, /Client-ready/);
  assert.match(html, /Send logo files/);
  assert.doesNotMatch(html, /SHOULD_NEVER_EXPORT/);

  assert.equal(
    safeExportFilename("Bakery <Site> & App", 3, false, "md"),
    "briefready-bakery-site-app-v3-DRAFT.md"
  );
  assert.equal(
    safeExportFilename("Bakery Site", 3, true, "html"),
    "briefready-bakery-site-v3.html"
  );
});

test("phase 8: canonicalQuestionSignature deduplicates paraphrases and buildOpenTopicQuestions suppresses covered/excluded", () => {
  assert.equal(
    canonicalQuestionSignature({ topic: "blog", text: "Do you need a blog?" }),
    canonicalQuestionSignature({ topic: "cms", text: "Should we include a CMS?" })
  );
  assert.equal(
    canonicalQuestionSignature({ topic: "features", text: "Is a CMS or blog needed?" }),
    "topic:blog_cms"
  );

  const res = buildOpenTopicQuestions({
    missing: [
      { topic: "budget", importance: "high" },
      { topic: "deadline", importance: "high" },
      { topic: "blog", importance: "low" },
    ],
    claims: [{ topic: "payments", label: "unclear", quote: "maybe payments" }],
    questions: [
      { id: "q1", topic: "blog", text: "Need a blog?", priority: 1 },
      { id: "q2", topic: "cms", text: "Need a CMS?", priority: 2 },
      { id: "q3", topic: "budget", text: "What is the budget?", priority: 3 },
    ],
    requirement_coverage: [
      { topic: "blog", status: "excluded", suppress_question: true },
      { topic: "budget", status: "covered", suppress_question: true },
      { topic: "deadline", status: "partially_covered", suppress_question: false, targeted_question: "Which exact launch date?" },
    ],
  });
  const topics = res.questions.map((q) => q.topic);
  assert.ok(!topics.includes("blog"), "excluded blog must be suppressed");
  assert.ok(!topics.includes("budget"), "covered budget must be suppressed");
  assert.ok(topics.includes("deadline"), "partially_covered deadline must stay");
  assert.equal(res.questions.find((q) => q.topic === "deadline").text, "Which exact launch date?");
});

test("phase 8: filterTemplateGroupsByCoverage hides covered/excluded/asked prompts and infers topics", () => {
  assert.equal(inferTemplatePromptTopic("Is a CMS or blog needed, or are pages static?"), "blog");
  assert.equal(inferTemplatePromptTopic("Are online payments included at launch?"), "online_payments");
  assert.equal(inferTemplatePromptTopic("Which platforms are required at launch: Android, iOS, or both?"), "platforms");
  const website = getProjectTemplate("website");
  const filtered = filterTemplateGroupsByCoverage(
    website,
    { requirement_coverage: [{ topic: "blog", status: "excluded", suppress_question: true }] },
    [{ topic: "deadline" }]
  );
  const allPrompts = filtered.flatMap((g) => g.prompts);
  assert.ok(!allPrompts.some((p) => /CMS or blog/i.test(p)));
  assert.ok(!allPrompts.some((p) => /launch date/i.test(p)));
  assert.ok(allPrompts.length > 0);
});

test("phase 8: classifyInputIntentLocal rejects non-project inputs and accepts valid briefs", () => {
  const math = classifyInputIntentLocal("3 + 3");
  assert.equal(math.accepted, false);
  assert.equal(math.computed_answer, "6");

  assert.equal(classifyInputIntentLocal("Hello").accepted, false);
  assert.equal(classifyInputIntentLocal("Tell me a joke").accepted, false);
  assert.equal(classifyInputIntentLocal("Write me a poem about rain").accepted, false);
  assert.equal(classifyInputIntentLocal("asdfghjkl").accepted, false);
  assert.equal(classifyInputIntentLocal("😀🔥🎉").accepted, false);
  assert.equal(classifyInputIntentLocal("3 + 3", { isFollowup: true }).accepted, false);
  assert.equal(classifyInputIntentLocal("No blog", { isFollowup: true }).accepted, true);
  assert.equal(classifyInputIntentLocal("Build a 3-page website for a bakery with login.").accepted, true);
  assert.equal(isRejectedIntentResponse({ intent: { accepted: false } }), true);
  assert.equal(isRejectedIntentResponse({ intent: { accepted: true } }), false);
});

test("phase 8: diffSnapshots treats blue/blue style and 3 weeks/in three weeks as equivalent (Q17)", () => {
  const mk = (id, num, fields) => ({
    version_id: id,
    number: num,
    status: "draft",
    messages: [],
    brief: { fields, checklist: [], exclusions: [] },
  });
  const d1 = diffSnapshots(
    mk("v1", 1, [
      { name: "Style", value: "blue", status: "confirmed", quote: "blue", edited: false },
      { name: "Deadline", value: "3 weeks", status: "confirmed", quote: "3 weeks", edited: false },
      { name: "Pages", value: "3-page", status: "confirmed", quote: "3-page", edited: false },
      { name: "Budget", value: "₹20,000", status: "confirmed", quote: "₹20,000", edited: false },
    ]),
    mk("v2", 2, [
      { name: "Style", value: "blue style", status: "confirmed", quote: "blue style", edited: false },
      { name: "Deadline", value: "in three weeks", status: "confirmed", quote: "in three weeks", edited: false },
      { name: "Pages", value: "3 pages", status: "confirmed", quote: "3 pages", edited: false },
      { name: "Budget", value: "₹50,000", status: "confirmed", quote: "₹50,000", edited: false },
    ])
  );
  assert.equal(d1.rows.length, 1, `expected only Budget conflict, got ${d1.rows.map((r) => r.field)}`);
  assert.equal(d1.rows[0].field, "Budget");
  assert.equal(d1.rows[0].change, "conflict");
});

test("phase 8: resolveBrief keep_earlier restores removed fields, checklist, and exclusions (Q18)", () => {
  const earlier = {
    brief: {
      fields: [{ name: "Features", value: "Search bar", status: "confirmed", quote: "Search bar", edited: false }],
      checklist: [{ item: "Search bar", topic: "features", status: "confirmed" }],
      exclusions: [{ topic: "payments", text: "No online payments", quote: "No online payments" }],
    },
  };
  const later = {
    brief: {
      fields: [{ name: "Payments", value: "Stripe", status: "confirmed", quote: "Stripe", edited: false }],
      checklist: [{ item: "Stripe", topic: "payments", status: "confirmed" }],
      exclusions: [],
    },
  };
  const resolved = resolveBrief(earlier, later, {
    Features: { choice: "keep_earlier" },
    Payments: { choice: "keep_earlier" },
  });
  assert.ok(resolved.fields.some((f) => f.name === "Features" && f.value === "Search bar"));
  assert.ok(resolved.checklist.some((c) => c.item === "Search bar"));
  assert.ok(resolved.exclusions.some((e) => /No online payments/i.test(e.text)));
  assert.ok(!resolved.fields.some((f) => f.name === "Payments"));
});

test("phase 8: sanitizeExportSnapshot drops confirmed/excluded scalar questions and deduplicates", () => {
  const out = sanitizeExportSnapshot(
    {
      title: "Demo",
      fields: [{ name: "Budget", value: "₹30,000", status: "confirmed", quote: "₹30,000", edited: false }],
      checklist: [],
      manual_checklist: [],
      exclusions: [{ topic: "blog", text: "No blog", quote: "No blog" }],
      questions: [
        { topic: "budget", text: "What is your budget?", priority: 1 },
        { topic: "blog", text: "Include a blog?", priority: 2 },
        { topic: "deadline", resolves: "deadline", text: "When to launch?", priority: 3 },
        { topic: "deadline", resolves: "deadline", text: "Target launch date?", priority: 4 },
      ],
    },
    "client_ready"
  );
  assert.equal(out.questions.length, 1);
  assert.equal(out.questions[0].topic, "deadline");
});

test("harsh merge: narrow style normalization keeps 'with red accent' distinct from 'red accent'", () => {
  const make = (name, value) => ({
    version_id: value,
    number: 1,
    status: "draft",
    brief: { fields: [{ name, value, status: "confirmed" }], exclusions: [], checklist: [] },
    messages: [],
  });
  assert.equal(diffSnapshots(make("Style", "blue"), make("Style", "blue style")).rows.length, 0);
  assert.equal(diffSnapshots(make("Style", "minimal"), make("Style", "minimal theme")).rows.length, 0);
  assert.equal(
    diffSnapshots(make("Style", "blue with red accent"), make("Style", "blue red accent")).summary.conflicts,
    1,
    "narrow style rule must not strip meaningful words like 'with'"
  );
  assert.equal(diffSnapshots(make("Deadline", "3 weeks"), make("Deadline", "in three weeks")).rows.length, 0);
  assert.equal(diffSnapshots(make("Deadline", "3 weeks"), make("Deadline", "4 weeks")).summary.conflicts, 1);
});

test("harsh merge: proposalIsStale matches both version id and content revision", () => {
  const p = { base_version_id: "v1", base_revision: "old" };
  assert.equal(proposalIsStale(p, "v1", "old"), false);
  assert.equal(proposalIsStale(p, "v1", "new"), true);
  assert.equal(proposalIsStale(p, "v2", "old"), true);
  assert.equal(proposalIsStale({}, null, ""), true);
});

test("harsh merge: workspaceSafety detects opposing evidence, blocks approval, and restores legacy safely", () => {
  const opposing = {
    claims: [{ topic: "payments", label: "confirmed", quote: "online payments" }],
    excluded: [{ topic: "payments", quote: "No online payments" }],
  };
  assert.equal(hasOpposingEvidence(opposing), true);
  assert.match(approvalReason({ analysis: opposing, changes: [], readiness: { can_approve: true } }), /overlaps/i);
  assert.match(approvalReason({ analysis: {}, changes: [], readiness: null, historyError: "disk full" }), /history/i);
  assert.match(approvalReason({ analysis: { legacyReviewRequired: true }, changes: [], readiness: { can_approve: true } }), /older snapshot/i);
  const restored = restoreAnalysis({
    requirements: [{ topic: "payments", label: "excluded", quote: "No online payments" }],
    brief: { fields: [] },
    questions: [],
  });
  assert.equal(restored.legacyReviewRequired, true);
  assert.equal(restored.excluded.length, 1);
  assert.equal(restored.claims.length, 0);
});

test("harsh merge: keep_earlier restores removed field, checklist item, and earlier exclusion", () => {
  const f = { name: "Features", value: "Contact form", status: "confirmed" };
  const early = {
    brief: {
      fields: [f],
      checklist: [{ topic: "features", item: "Contact form", status: "confirmed" }],
      exclusions: [{ topic: "payments", text: "Online payments excluded" }],
    },
  };
  const late = {
    brief: {
      fields: [{ name: "Payments", value: "Online payments", status: "confirmed" }],
      checklist: [],
      exclusions: [],
    },
  };
  const fixed = resolveBrief(early, late, {
    Features: { choice: "keep_earlier" },
    Payments: { choice: "keep_earlier" },
  });
  assert.equal(fixed.fields[0].name, "Features");
  assert.equal(fixed.checklist.length, 1);
  assert.equal(fixed.exclusions.length, 1);
});

test("r3-final-01 & r3-final-02: timeline surfaces unresolved conflict, use_newer updates brief, and snapshot resolutions normalize", () => {
  const earlier = {
    version_id: "v1",
    number: 1,
    status: "approved",
    messages: [{ id: "m1", text: "Build a 3-page website. Deadline 15 January 2027." }],
    brief: { fields: [{ name: "Deadline", value: "15 January 2027", status: "confirmed", quote: "15 January 2027" }], checklist: [], exclusions: [] },
  };
  const later = {
    version_id: "v2",
    number: 2,
    status: "draft",
    messages: [{ id: "m1", text: "Build a 3-page website. Deadline 15 January 2027.\n\nUpdate: deadline 1 February 2027" }],
    changes: [
      {
        topic: "deadline",
        type: "contradiction",
        old: { value: "15 January 2027", quote: "15 January 2027" },
        new: { value: "1 February 2027", quote: "1 February 2027" },
        resolution: null,
      },
    ],
    resolutions: [{ topic: "deadline", quote: "1 February 2027", choice: "Use new" }],
    brief: { fields: [{ name: "Deadline", value: "To be confirmed", status: "unclear", quote: null }], checklist: [], exclusions: [] },
  };

  const diff = diffSnapshots(earlier, later);
  assert.equal(diff.summary.conflicts, 1);
  assert.equal(diff.summary.removed, 0);
  const deadlineRow = diff.rows.find((r) => r.field === "Deadline");
  assert.equal(deadlineRow.change, "conflict");
  assert.equal(deadlineRow.after.value, "1 February 2027");

  const resolvedBrief = resolveBrief(earlier, later, { Deadline: { choice: "use_newer" } });
  const dField = resolvedBrief.fields.find((f) => f.name === "Deadline");
  assert.equal(dField.status, "confirmed");
  assert.equal(dField.value, "1 February 2027");

  const backendSnap = toBackendHistorySnapshot(later);
  assert.equal(backendSnap.resolutions.length, 1);
  assert.equal(backendSnap.resolutions[0].key, "deadline");
  assert.equal(backendSnap.resolutions[0].choice, "use_new");
  assert.equal(backendSnap.resolutions[0].value, "1 February 2027");
});

test("task 1 (Q05): buildPrintHtml matches buildVersionedHtml for client-ready vs internal and responsibilities", () => {
  const snap = {
    title: "Bakery Site",
    fields: [{ name: "Deliverable", value: "3-page site", status: "confirmed", quote: "3-page site", edited: false }],
    checklist: [{ item: "3-page site", status: "confirmed" }],
    manual_checklist: [],
    exclusions: [{ text: "No blog", quote: "raw internal exclusion quote" }],
    questions: [{ topic: "deadline", text: "Launch date?", why: "Internal scheduling rationale", priority: 1 }],
  };
  const responsibilities = [{ description: "Provide brand logo", assigned_to: "client", status: "pending" }];

  const clientMeta = { versionNumber: 2, approved: true, visibility: "client_ready", includeResponsibilities: false, responsibilities };
  const clientPrint = buildPrintHtml(snap, clientMeta);
  const clientDownload = buildVersionedHtml(snap, clientMeta);
  assert.equal(clientPrint, clientDownload);
  assert.match(clientPrint, /Client-ready/);
  assert.doesNotMatch(clientPrint, /Internal scheduling rationale/);
  assert.doesNotMatch(clientPrint, /raw internal exclusion quote/);
  assert.doesNotMatch(clientPrint, /Provide brand logo/);

  const internalMeta = { versionNumber: 2, approved: true, visibility: "internal", includeResponsibilities: true, responsibilities };
  const internalPrint = buildPrintHtml(snap, internalMeta);
  const internalDownload = buildVersionedHtml(snap, internalMeta);
  assert.equal(internalPrint, internalDownload);
  assert.match(internalPrint, /Internal/);
  assert.match(internalPrint, /Internal scheduling rationale/);
  assert.match(internalPrint, /raw internal exclusion quote/);
  assert.match(internalPrint, /Provide brand logo/);

  // Ensure ExportBar uses buildPrintHtml via iframe instead of direct window.print()
  const exportBarSrc = readFileSync(new URL("../src/components/ExportBar.jsx", import.meta.url), "utf8");
  assert.match(exportBarSrc, /buildPrintHtml\(snapshot,\s*meta\)/);
  assert.match(exportBarSrc, /iframe\.srcdoc\s*=\s*html/);
  assert.doesNotMatch(exportBarSrc, /window\.print\(\)/);
});

test("task 2 (Q06): discovery checklist selection never alters request text and preserves coverage filtering", () => {
  const prompt = "Is a CMS or blog needed, or are pages static?";
  let selected = [];
  selected = toggleSelectedPrompt(selected, prompt);
  assert.deepEqual(selected, [prompt]);
  selected = toggleSelectedPrompt(selected, prompt);
  assert.deepEqual(selected, []);

  // Coverage filter still hides excluded/asked prompts
  const website = getProjectTemplate("website");
  const filtered = filterTemplateGroupsByCoverage(
    website,
    { requirement_coverage: [{ topic: "blog", status: "excluded", suppress_question: true }] },
    [{ topic: "deadline" }]
  );
  const remaining = filtered.flatMap((g) => g.prompts);
  assert.ok(!remaining.some((p) => /CMS or blog/i.test(p)));
  assert.ok(!remaining.some((p) => /launch date/i.test(p)));

  // Static check: TemplatePickerPanel toggles local state and never inserts clicked prompts into request composer
  const pickerSrc = readFileSync(new URL("../src/components/TemplatePickerPanel.jsx", import.meta.url), "utf8");
  assert.match(pickerSrc, /Discovery checklist \(\{selectedPrompts\.length\}\) — not submitted to analyzer/);
  assert.match(pickerSrc, /Clear selected questions/);
  assert.match(pickerSrc, /aria-pressed=\{isChecked\}/);
  assert.match(pickerSrc, /Selected · /);
  assert.doesNotMatch(pickerSrc, /handleInsertPrompt/);
});

test("Q03: answering clarification questions and clicking Skip remaining preserves answers instead of discarding them", () => {
  const qs = [
    { id: "q-budget", topic: "budget", priority: 1, text: "What is your budget?" },
    { id: "q-goal", topic: "goal", priority: 2, text: "What is the goal?" },
    { id: "q-hosting", topic: "hosting", priority: 3, text: "Where will this be hosted?" },
    { id: "q-dod", topic: "definition_of_done", priority: 4, text: "Definition of done?" },
  ];

  // No real answers (empty or skip option) -> skip without extra network request
  assert.equal(shouldApplyAnswersOnSkip(qs, {}), false);
  assert.equal(shouldApplyAnswersOnSkip(qs, { "q-budget": ["Not decided"] }), false);

  // Real answer on Budget -> must apply answers on skip
  const answers = { "q-budget": ["Under ₹25,000"] };
  assert.equal(shouldApplyAnswersOnSkip(qs, answers), true);
  const combined = buildCombinedText(
    "Build a 3-page bakery website with a contact form. No online payments. Launch on 15 January 2027.",
    qs,
    answers
  );
  assert.match(combined, /Clarification - budget: Under ₹25,000/);

  // Multiple answers (Budget, Goal, Hosting, Definition of Done) all preserved in combined text
  const multiCombined = buildCombinedText(
    "Build a 3-page bakery website.",
    qs,
    {
      "q-budget": ["Under ₹25,000"],
      "q-goal": ["Show information or portfolio", "Collect enquiries or bookings"],
      "q-hosting": ["Client hosts it"],
      "q-dod": ["Working site live"],
    }
  );
  assert.match(multiCombined, /Clarification - budget: Under ₹25,000/);
  assert.match(multiCombined, /Clarification - goal: Show information or portfolio; Collect enquiries or bookings/);
  assert.match(multiCombined, /Clarification - hosting: Client hosts it/);
  assert.match(multiCombined, /Clarification - definition_of_done: Working site live/);

  // Ensure App.jsx routes answered skips through handleUpdateAnalysis()
  const appSrc = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(appSrc, /if \(shouldApplyAnswersOnSkip\(initialQuestions, questionAnswers\)\)\s*\{\s*void handleUpdateAnalysis\(\);/);
});

test("Q10: toBackendHistorySnapshot normalizes resolutions to backend ResolutionItem schema (key + enum choice)", () => {
  const snap = toBackendHistorySnapshot({
    version_id: "v3",
    number: 3,
    trigger: "reply",
    status: "approved",
    sourceText: "Build a 3-page website. Deadline 15 January 2027. Deadline 1 February 2027.",
    requirements: [],
    resolutions: [
      { topic: "deadline", quote: "1 February 2027", choice: "Use new" },
      { topic: "budget", quote: "₹20,000", choice: "Keep old" },
      { topic: "features", quote: "Custom search", choice: "Edit" },
    ],
    brief: { fields: [] },
  });
  assert.equal(snap.resolutions.length, 3);
  assert.deepEqual(
    snap.resolutions.map(({ key, choice, value, quote }) => ({ key, choice, value, quote })),
    [
      { key: "deadline", choice: "use_new", value: "1 February 2027", quote: "1 February 2027" },
      { key: "budget", choice: "keep_old", value: "₹20,000", quote: "₹20,000" },
      { key: "features", choice: "custom", value: "Custom search", quote: "Custom search" },
    ]
  );
});

test("R3-RESIDUAL-01: selectBeforeVersionForReceipt picks the pre-conflict version (v1) instead of intermediate v2", () => {
  const v1 = {
    version_id: "v1",
    number: 1,
    status: "approved",
    requirements: [{ topic: "deadline", label: "confirmed", quote: "15 January 2027", value: "15 January 2027" }],
    brief: { fields: [{ name: "Deadline", value: "15 January 2027", status: "confirmed", quote: "15 January 2027" }] },
  };
  const v2 = {
    version_id: "v2",
    number: 2,
    status: "draft",
    requirements: [{ topic: "deadline", label: "confirmed", quote: "1 February 2027", value: "1 February 2027" }],
    brief: { fields: [{ name: "Deadline", value: "1 February 2027", status: "confirmed", quote: "1 February 2027" }] },
  };
  const v3 = {
    version_id: "v3",
    number: 3,
    status: "approved",
    requirements: [{ topic: "deadline", label: "confirmed", quote: "1 February 2027", value: "1 February 2027" }],
    resolutions: [{ key: "deadline", topic: "deadline", choice: "use_new", value: "1 February 2027", quote: "1 February 2027" }],
    brief: { fields: [{ name: "Deadline", value: "1 February 2027", status: "confirmed", quote: "1 February 2027" }] },
  };

  const chosen = selectBeforeVersionForReceipt([v1, v2, v3], v3, v3.resolutions);
  assert.equal(chosen?.version_id, "v1", "must pick v1 (15 January 2027), not v2 (already 1 February 2027)");
});

test("P1 traceability matrix & PM exports keep exact evidence, never claim tests ran, and neutralize CSV formulas", () => {
  const snap = {
    title: "Clinic Portal",
    fields: [
      { name: "Deliverable", value: "Website", status: "confirmed", quote: "3-page clinic website", edited: false },
      { name: "Features", value: "=HYPERLINK('evil') Contact form", status: "manual", quote: "old quote", edited: true },
    ],
    checklist: [{ item: "Contact form", status: "confirmed", quote: "contact form" }],
    manual_checklist: [],
    exclusions: [{ text: "No online payments", quote: "no online payments" }],
    questions: [{ topic: "budget", text: "What is your budget?", why: "Internal cost check", priority: 1 }],
  };
  const graph = {
    nodes: [
      { id: "contact_form", label: "Contact form", topic: "features" },
      { id: "email_delivery", label: "Email delivery", topic: "integrations" },
    ],
    edges: [{ source: "email_delivery", target: "contact_form", kind: "requires" }],
  };
  const responsibilities = [{ description: "Contact form copy", assigned_to: "client", status: "pending" }];

  const matrix = buildTraceabilityMatrix({
    snapshot: snap,
    dependencyGraph: graph,
    responsibilities,
    questions: snap.questions,
    unresolvedConflictFields: ["Deadline"],
    approved: false,
    versionNumber: 2,
  });

  assert.ok(matrix.rows.length >= 2);
  assert.match(matrix.rows[0].id, /^REQ-[A-Z0-9]{1,4}-[A-Z0-9]{5}$/);
  assert.equal(matrix.rows[0].quote, "3-page clinic website");
  assert.equal(matrix.rows[0].testStatus, "not_run");
  assert.equal(matrix.rows[1].edited, true);
  assert.equal(matrix.rows[1].quote, null, "edited requirement must never expose old quote");
  assert.equal(matrix.metrics.openConflicts, 1);
  assert.equal(matrix.metrics.unresolvedQuestions, 1);
  assert.equal(matrix.metrics.approvalStatus, "Draft");

  // IDs must stay 100% stable under reorder, addition, and removal
  const reorderedSnap = {
    ...snap,
    fields: [
      { name: "Budget", value: "₹20,000", status: "confirmed", quote: "₹20,000", edited: false },
      ...snap.fields.slice().reverse(),
    ],
  };
  const reorderedMatrix = buildTraceabilityMatrix({ snapshot: reorderedSnap, dependencyGraph: graph });
  const idByTitle1 = new Map(matrix.rows.map((r) => [r.title, r.id]));
  const idByTitle2 = new Map(reorderedMatrix.rows.map((r) => [r.title, r.id]));
  for (const [title, id] of idByTitle1.entries()) {
    assert.equal(idByTitle2.get(title), id, `ID drifted for ${title}`);
  }

  // CSV neutralizes formula injection and marks tests not_run
  const csv = buildTasksCsv(snap, { versionNumber: 2, approved: false, visibility: "internal", dependencyGraph: graph, responsibilities });
  assert.ok(csv.includes(matrix.rows[0].id));
  assert.match(csv, /"not_run"/);
  assert.doesNotMatch(csv, /"old quote"/);
  assert.ok(!csv.includes('"=HYPERLINK'), "formula cell must not start unescaped with =");

  // GitHub Issues and Jira exports retain REQ IDs and honest not_run status
  const gh = buildGitHubIssuesMarkdown(snap, { versionNumber: 2, approved: false, visibility: "internal", dependencyGraph: graph, responsibilities });
  assert.ok(gh.includes(`[${matrix.rows[0].id}]`));
  assert.match(gh, /DRAFT v2/);
  assert.match(gh, /not run/i);

  const jira = JSON.parse(buildJiraJson(snap, { versionNumber: 2, approved: true, visibility: "internal", dependencyGraph: graph, responsibilities }));
  assert.equal(jira.format, "jira_import_compatible");
  assert.equal(jira.approval_status, "approved");
  assert.equal(jira.issues[0].external_id, matrix.rows[0].id);

  // Internal vs Client-ready isolation on JSON/Markdown exports
  const clientJson = JSON.parse(buildVersionedJson(snap, { versionNumber: 2, approved: true, visibility: "client_ready" }));
  assert.equal(clientJson.traceability_matrix, undefined);
  const internalJson = JSON.parse(buildVersionedJson(snap, { versionNumber: 2, approved: true, visibility: "internal", dependencyGraph: graph }));
  assert.ok(Array.isArray(internalJson.traceability_matrix));
  assert.ok(internalJson.traceability_matrix.length >= 2);
});

test("Phase 2 & 3 static contract checks: VoiceInputControl & DocumentUploadControl wire cleanly into InputPanel", () => {
  const inputSrc = readFileSync(new URL("../src/components/InputPanel.jsx", import.meta.url), "utf8");
  assert.match(inputSrc, /<VoiceInputControl/);
  assert.match(inputSrc, /<DocumentUploadControl/);

  const voiceSrc = readFileSync(new URL("../src/components/VoiceInputControl.jsx", import.meta.url), "utf8");
  assert.match(voiceSrc, /SpeechRecognition/);
  assert.match(voiceSrc, /webkitSpeechRecognition/);
  assert.match(voiceSrc, /not guaranteed offline/i);
  assert.match(voiceSrc, /Confirm replace existing text\?/);

  const docSrc = readFileSync(new URL("../src/components/DocumentUploadControl.jsx", import.meta.url), "utf8");
  assert.match(docSrc, /extractDocumentFile/);
  assert.match(docSrc, /\.pdf,\.docx,\.txt,\.md,\.markdown,\.csv/);
  assert.match(docSrc, /not stored permanently/i);

  const apiSrc = readFileSync(new URL("../src/api.js", import.meta.url), "utf8");
  assert.match(apiSrc, /\/intake\/document/);
  assert.match(apiSrc, /endpoint_unavailable/);
});

test("context-aware clarification defense-in-depth: confirmed/excluded scalar topics never re-asked even without coverage row", () => {
  const result = buildOpenTopicQuestions({
    claims: [
      { topic: "deliverable", label: "confirmed", quote: "website" },
      { topic: "deadline", label: "confirmed", quote: "within one week" },
      { topic: "budget", label: "confirmed", quote: "₹25,000" },
    ],
    excluded: [{ topic: "payments", quote: "No online payments" }],
    missing: [
      { topic: "deadline", importance: "high" },
      { topic: "budget", importance: "high" },
      { topic: "goal", importance: "high" },
    ],
    questions: [
      { id: "q-dl", topic: "deadline", priority: 1, text: "What is your deadline?" },
      { id: "q-b", topic: "budget", priority: 2, text: "What is your budget?" },
      { id: "q-g", topic: "goal", priority: 3, text: "What is your goal?" },
    ],
    requirement_coverage: [],
  });
  const topics = result.questions.map((q) => q.topic);
  assert.ok(!topics.includes("deadline"), "confirmed deadline must never be re-asked");
  assert.ok(!topics.includes("budget"), "confirmed budget must never be re-asked");
  assert.ok(!topics.includes("payments"), "excluded payments must never be re-asked");
  assert.ok(topics.includes("goal"), "genuinely missing goal must still be asked");
});

test("Decision Ledger keeps distinct values for confirmed and excluded items on same category (platform, features, integrations)", () => {
  const entries = buildLedgerEntries({
    analysis: {
      claims: [
        { topic: "platform", label: "confirmed", text: "Platform: Android", quote: "Android", start: 0, end: 7 },
        { topic: "features", label: "confirmed", text: "Feature requested: contact form", quote: "contact form", start: 10, end: 22 },
        { topic: "integrations", label: "confirmed", text: "Integration: Google Maps", quote: "Google Maps", start: 30, end: 41 },
      ],
      excluded: [
        { topic: "platform", label: "excluded", text: "Platform: iOS", quote: "iOS abhi nahi chahiye", start: 21, end: 42 },
        { topic: "features", label: "excluded", text: "blog excluded", quote: "no blog", start: 45, end: 52 },
        { topic: "integrations", label: "excluded", text: "Integration with Salesforce excluded", quote: "no Salesforce", start: 55, end: 68 },
      ],
    },
    brief: {
      fields: [
        { name: "Platform", value: "Android (edited)", status: "manual", edited: true, quote: null },
        { name: "Features", value: "contact form", status: "confirmed", quote: "contact form" },
        { name: "Integrations", value: "Google Maps", status: "confirmed", quote: "Google Maps" },
      ],
    },
  });

  const platConf = entries.find((e) => e.topic === "platform" && e.classification === "manual");
  const platExcl = entries.find((e) => e.topic === "platform" && e.classification === "excluded");
  assert.ok(platConf, "confirmed/edited Android platform entry must exist");
  assert.ok(platExcl, "excluded iOS platform entry must stay excluded even if Platform field was edited");
  assert.equal(platExcl.value, "Platform: iOS");
  assert.equal(platExcl.quote, "iOS abhi nahi chahiye");
  assert.ok(!/android/i.test(platExcl.value), "excluded iOS entry must never display Android");

  const featConf = entries.find((e) => e.topic === "features" && e.classification === "confirmed");
  const featExcl = entries.find((e) => e.topic === "features" && e.classification === "excluded");
  assert.match(featConf.value, /contact form/i);
  assert.match(featExcl.value, /blog excluded/i);

  const intConf = entries.find((e) => e.topic === "integrations" && e.classification === "confirmed");
  const intExcl = entries.find((e) => e.topic === "integrations" && e.classification === "excluded");
  assert.match(intConf.value, /google maps/i);
  assert.match(intExcl.value, /salesforce/i);
});

test("OBS-01 & R3-RESIDUAL-03: DocumentUploadControl warns before exceeding composer limit and FAQ matches localStorage persistence", () => {
  const docSrc = readFileSync(new URL("../src/components/DocumentUploadControl.jsx", import.meta.url), "utf8");
  assert.match(docSrc, /maxComposerChars/);
  assert.match(docSrc, /Remaining for append/);
  assert.match(docSrc, /Nothing will be truncated/);

  const faqSrc = readFileSync(new URL("../src/components/FooterAndFaq.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(faqSrc, /does not save requests to browser storage/i);
  assert.match(faqSrc, /localStorage/i);
  assert.match(faqSrc, /not encrypted cloud storage/i);
  assert.match(faqSrc, /zero-retention guarantee/i);
});

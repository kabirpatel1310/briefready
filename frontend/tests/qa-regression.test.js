import test from "node:test";
import assert from "node:assert/strict";
import LZString from "lz-string";
import { buildEditableBrief, withFieldEdit, outputSnapshot, buildMarkdown } from "../src/utils/briefOutput.js";
import { encodeSharePayload, decodeSharePayload, validSharePayload } from "../src/utils/sharePayload.js";
import { validAnalysis } from "../src/utils/analysisValidation.js";
import { diffSnapshots, resolveBrief } from "../src/history/diff.js";
import { listSnapshots, saveSnapshot, createProject, clearSnapshots } from "../src/history/store.js";
import { buildSnapshot } from "../src/history/buildSnapshot.js";
import { buildFilteredPayload } from "../src/shares/store.js";
import { buildVersionedHtml, buildVersionedJson, buildVersionedMarkdown } from "../src/utils/exportFormats.js";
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

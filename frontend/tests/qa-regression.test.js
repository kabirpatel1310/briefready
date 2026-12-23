import test from "node:test";
import assert from "node:assert/strict";
import LZString from "lz-string";
import { buildEditableBrief, withFieldEdit, outputSnapshot, buildMarkdown } from "../src/utils/briefOutput.js";
import { encodeSharePayload, decodeSharePayload, validSharePayload } from "../src/utils/sharePayload.js";
import { validAnalysis } from "../src/utils/analysisValidation.js";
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

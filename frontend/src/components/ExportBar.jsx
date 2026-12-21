import { useState } from "react";
import LZString from "lz-string";
import { Check, ClipboardCopy, Download, Link2, Printer, ShieldAlert } from "lucide-react";

function buildMarkdown(brief, questions) {
  const lines = [`# ${brief.title || "Project brief"}`, ""];

  lines.push("## Confirmed Scope");
  const confirmedFields = (brief.fields || []).filter((f) => f.status === "confirmed");
  if (confirmedFields.length === 0) {
    lines.push("- None confirmed yet.");
  } else {
    for (const f of confirmedFields) {
      lines.push(`- **${f.name}:** ${f.value}${f.quote ? ` (evidence: "${f.quote}")` : ""}`);
    }
  }

  lines.push("", "## Exclusions");
  if ((brief.exclusions || []).length === 0) {
    lines.push("- None stated.");
  } else {
    for (const ex of brief.exclusions) {
      lines.push(`- ${ex.text}${ex.quote ? ` ("${ex.quote}")` : ""}`);
    }
  }

  lines.push("", "## Open Decisions (To be confirmed)");
  const openFields = (brief.fields || []).filter((f) => f.status !== "confirmed");
  if (openFields.length === 0) {
    lines.push("- All required fields confirmed.");
  } else {
    for (const f of openFields) {
      lines.push(`- **${f.name}:** ${f.value}`);
    }
  }

  lines.push("", "## Deliverables Checklist");
  if ((brief.checklist || []).length === 0) {
    lines.push("- None confirmed yet.");
  } else {
    for (const c of brief.checklist) {
      lines.push(`- [${c.checked ?? true ? "x" : " "}] ${c.item}`);
    }
  }

  lines.push("", "## Ranked Client Questions");
  if (questions.length === 0) {
    lines.push("- No open questions.");
  } else {
    questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. **[P${idx + 1}]** ${q.text} _(${q.why})_`);
    });
  }

  return lines.join("\n");
}

export default function ExportBar({ brief, questions, approved }) {
  const [copiedMd, setCopiedMd] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const markdown = buildMarkdown(brief, questions);

  async function handleCopyMd() {
    if (!approved) return;
    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // ignore
    }
  }

  function handleDownloadMd() {
    if (!approved) return;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "briefready-brief.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleGenerateShareLink() {
    if (!approved) return;
    const payload = {
      title: brief.title,
      fields: brief.fields,
      checklist: brief.checklist,
      exclusions: brief.exclusions,
      needs_clarification: brief.needs_clarification,
      questions: questions.map((q, idx) => ({
        id: q.id,
        priority: idx + 1,
        topic: q.topic,
        text: q.text,
        why: q.why,
      })),
    };
    const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(payload));
    const link = `${window.location.origin}/#/share/${compressed}`;
    setShareUrl(link);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <section
      aria-labelledby="export-heading"
      className={`no-print animate-fade-slide-up rounded-2xl border p-5 sm:p-7 ${
        approved
          ? "border-blue-200 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-[0_14px_40px_rgba(37,99,235,0.25)]"
          : "border-slate-200 bg-slate-100/90 text-slate-700"
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span
            className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
              approved ? "bg-white/15 text-blue-50" : "bg-amber-100 text-amber-900"
            }`}
          >
            {approved ? "Export & Share" : "DRAFT - approve brief to enable export"}
          </span>
          <h2 id="export-heading" tabIndex={-1} className="mt-2 text-xl font-bold tracking-tight focus:outline-none sm:text-2xl">
            {approved
              ? "Brief approved. Ready to export or share."
              : "Export stays locked until the brief is approved."}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!approved}
            onClick={handleCopyMd}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-sm transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-white"
          >
            {copiedMd ? <Check className="h-3.5 w-3.5 text-teal-600" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
            <span>{copiedMd ? "Copied .md" : "Copy Markdown"}</span>
          </button>

          <button
            type="button"
            disabled={!approved}
            onClick={handleDownloadMd}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 ${
              approved
                ? "bg-white/15 text-white backdrop-blur-xs hover:bg-white/25 focus-visible:outline-white"
                : "border border-slate-300 bg-white text-slate-700 focus-visible:outline-blue-600"
            }`}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download .md</span>
          </button>

          <button
            type="button"
            disabled={!approved}
            onClick={() => approved && window.print()}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 ${
              approved
                ? "bg-white/15 text-white backdrop-blur-xs hover:bg-white/25 focus-visible:outline-white"
                : "border border-slate-300 bg-white text-slate-700 focus-visible:outline-blue-600"
            }`}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>

          <button
            type="button"
            disabled={!approved}
            onClick={handleGenerateShareLink}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-white"
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copiedLink ? "Link copied!" : "Create share link"}</span>
          </button>
        </div>
      </div>

      {shareUrl && approved && (
        <div className="mt-4 rounded-xl border border-white/20 bg-slate-950/35 p-3.5 text-xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Read-only share link"
              onFocus={(e) => e.target.select()}
              className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-xs text-white"
            />
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-center font-semibold text-slate-900 hover:bg-blue-50"
            >
              Open share view
            </a>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-blue-100">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              The brief is inside the link. Anyone with the link can read it. Nothing is stored on
              our server.
            </span>
          </p>
        </div>
      )}
    </section>
  );
}

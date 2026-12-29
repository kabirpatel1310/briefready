import { useEffect, useState } from "react";
import {
  Check,
  ClipboardCopy,
  Download,
  FileCode2,
  FileJson,
  Link2,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { lookupShares } from "../api";
import {
  buildGitHubIssuesMarkdown,
  buildJiraJson,
  buildPrintHtml,
  buildTasksCsv,
  buildVersionedHtml,
  buildVersionedJson,
  buildVersionedMarkdown,
  safeExportFilename,
} from "../utils/exportFormats.js";
import { encodeSharePayload } from "../utils/sharePayload.js";
import ShareDialog from "./ShareDialog";
import ShareManager from "./ShareManager";

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ExportBar({
  projectId = null,
  snapshot,
  approved,
  versionNumber = 1,
  versions = [],
  originalText = "",
  responsibilities = [],
  dependencyGraph = null,
  unresolvedConflictFields = [],
  visibility: controlledVisibility,
  onVisibilityChange,
  includeResponsibilities: controlledIncludeResp,
  onIncludeResponsibilitiesChange,
}) {
  const [copiedMd, setCopiedMd] = useState(false);
  const [legacyShareUrl, setLegacyShareUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [exportError, setExportError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [replacesShare, setReplacesShare] = useState(null);
  const [shares, setShares] = useState([]);
  const [localVisibility, setLocalVisibility] = useState("client_ready");
  const [localIncludeResp, setLocalIncludeResp] = useState(true);
  const [showPmExports, setShowPmExports] = useState(false);

  const visibility = controlledVisibility ?? localVisibility;
  const setVisibility = onVisibilityChange ?? setLocalVisibility;
  const includeResponsibilities = controlledIncludeResp ?? localIncludeResp;
  const setIncludeResponsibilities = onIncludeResponsibilitiesChange ?? setLocalIncludeResp;

  const hasResponsibilities = Array.isArray(responsibilities) && responsibilities.length > 0;
  const meta = {
    versionNumber,
    approved,
    visibility,
    includeResponsibilities: hasResponsibilities && includeResponsibilities,
    responsibilities,
    dependencyGraph,
    unresolvedConflictFields,
  };
  const markdown = buildVersionedMarkdown(snapshot, meta);

  // Clear any previously generated legacy share link whenever the brief/questions change or approval is reset
  useEffect(() => {
    setLegacyShareUrl("");
    setCopiedLink(false);
    setCopiedMd(false);
    setExportError("");
  }, [markdown, approved]);

  async function refreshShares() {
    try {
      const res = await lookupShares(projectId);
      setShares(res.shares ?? []);
    } catch {
      // ignore localStorage read issues
    }
  }

  useEffect(() => {
    refreshShares();
  }, [projectId]);

  async function handleCopyMd() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      setExportError("Clipboard unavailable. Use Download .md instead.");
    }
  }

  function handleDownloadMd() {
    downloadFile(
      markdown,
      safeExportFilename(snapshot?.title, versionNumber, approved, "md"),
      "text/markdown;charset=utf-8"
    );
  }

  function handleDownloadHtml() {
    const html = buildVersionedHtml(snapshot, meta);
    downloadFile(
      html,
      safeExportFilename(snapshot?.title, versionNumber, approved, "html"),
      "text/html;charset=utf-8"
    );
  }

  function handleDownloadJson() {
    const json = buildVersionedJson(snapshot, meta);
    downloadFile(
      json,
      safeExportFilename(snapshot?.title, versionNumber, approved, "json"),
      "application/json;charset=utf-8"
    );
  }

  function handleDownloadCsv() {
    const csv = buildTasksCsv(snapshot, meta);
    downloadFile(
      csv,
      safeExportFilename(snapshot?.title, versionNumber, approved, "csv"),
      "text/csv;charset=utf-8"
    );
  }

  function handleDownloadGitHubIssues() {
    const md = buildGitHubIssuesMarkdown(snapshot, meta);
    downloadFile(
      md,
      safeExportFilename(`${snapshot?.title || "brief"}-github-issues`, versionNumber, approved, "md"),
      "text/markdown;charset=utf-8"
    );
  }

  function handleDownloadJiraJson() {
    const json = buildJiraJson(snapshot, meta);
    downloadFile(
      json,
      safeExportFilename(`${snapshot?.title || "brief"}-jira`, versionNumber, approved, "json"),
      "application/json;charset=utf-8"
    );
  }

  function handlePrint() {
    setExportError("");
    const html = buildPrintHtml(snapshot, meta);
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.setAttribute("sandbox", "allow-modals allow-same-origin");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";

    const cleanup = () => {
      try {
        iframe.remove();
      } catch {
        // ignore if already removed
      }
    };

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) {
          throw new Error("Print frame unavailable.");
        }
        win.addEventListener?.("afterprint", cleanup, { once: true });
        win.focus();
        win.print();
        setTimeout(cleanup, 1500);
      } catch {
        cleanup();
        setExportError("Could not open print preview. Use Download HTML instead.");
      }
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  }

  async function handleGenerateLegacyLink() {
    if (!approved) return;
    let compressed;
    try {
      compressed = encodeSharePayload(snapshot);
    } catch (err) {
      setExportError(err.message);
      return;
    }
    const link = `${window.location.origin}/#/share/${compressed}`;
    setLegacyShareUrl(link);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setExportError("Legacy link created. Select and copy the URL manually.");
    }
  }

  function openNewShareDialog() {
    setReplacesShare(null);
    setDialogOpen(true);
  }

  function openReplaceDialog(share) {
    setReplacesShare(share);
    setDialogOpen(true);
  }

  return (
    <section
      aria-labelledby="export-heading"
      className="mesh-panel no-print animate-fade-slide-up relative overflow-hidden rounded-[24px] p-6 text-white shadow-[0_16px_42px_rgba(10,58,82,0.22)] sm:p-8"
    >
      <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-lg">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-semibold ${
                approved
                  ? "border border-emerald-200/40 bg-emerald-500/20 text-white backdrop-blur-xs"
                  : "border border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]"
              }`}
            >
              {approved ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
              {approved ? `Approved · v${versionNumber}` : `DRAFT · v${versionNumber}`}
            </span>
          </div>
          <h2
            id="export-heading"
            tabIndex={-1}
            className="mt-3 text-2xl font-extrabold leading-tight tracking-tight text-white focus:outline-none sm:text-3xl"
          >
            {approved
              ? "Brief approved. Export or share privately."
              : "Export draft with watermark, or approve to finalize."}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-white/90">
            {approved
              ? "Every export is stamped with its version and Approved status. Create a revocable #/s/ link to control exactly what the client sees."
              : "Draft exports include a visible DRAFT watermark and version stamp. Approve the brief to unlock legacy URL sharing."}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <div
              className="inline-flex rounded-full border border-white/25 bg-white/10 p-0.5 backdrop-blur-xs"
              role="group"
              aria-label="Export audience mode"
            >
              <button
                type="button"
                aria-pressed={visibility === "client_ready"}
                onClick={() => setVisibility("client_ready")}
                className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  visibility === "client_ready" ? "bg-white text-[#0F172A]" : "text-white/90 hover:text-white"
                }`}
              >
                Client-ready
              </button>
              <button
                type="button"
                aria-pressed={visibility === "internal"}
                onClick={() => setVisibility("internal")}
                className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  visibility === "internal" ? "bg-white text-[#0F172A]" : "text-white/90 hover:text-white"
                }`}
              >
                Internal
              </button>
            </div>

            {hasResponsibilities && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white">
                <input
                  type="checkbox"
                  checked={includeResponsibilities}
                  onChange={(e) => setIncludeResponsibilities(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#0876ed]"
                />
                Include responsibilities ({responsibilities.length})
              </label>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:max-w-lg lg:justify-end">
          <button
            type="button"
            onClick={openNewShareDialog}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#0B0D12] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#191B23] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Link2 className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
            <span>Share privately</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Printer className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>PDF / Print</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <FileCode2 className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>HTML</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Download className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>Markdown</span>
          </button>

          <button
            type="button"
            onClick={handleCopyMd}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {copiedMd ? (
              <Check className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            ) : (
              <ClipboardCopy className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            )}
            <span>{copiedMd ? "Copied .md" : "Copy .md"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <FileJson className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            disabled={!approved}
            onClick={handleGenerateLegacyLink}
            title="Creates an older URL-embedded link that cannot be revoked"
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-white/35 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copiedLink ? "Legacy link copied!" : "Legacy link"}</span>
          </button>

          <button
            type="button"
            aria-expanded={showPmExports}
            onClick={() => setShowPmExports((v) => !v)}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-white/35 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showPmExports ? "Hide PM exports" : "PM exports"}</span>
          </button>
        </div>
      </div>

      {showPmExports && (
        <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-white/20 bg-[#0B0D12]/30 p-3.5 text-xs backdrop-blur-sm">
          <div className="text-white/90">
            <strong className="font-semibold text-white">Task &amp; PM exports:</strong> Every task keeps its{" "}
            <code className="font-mono">REQ-xxx</code> ID, evidence quote, and suggested criteria/tests (not executed).
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF]"
            >
              <Download className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
              CSV Tasks
            </button>
            <button
              type="button"
              onClick={handleDownloadGitHubIssues}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF]"
            >
              <FileCode2 className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
              GitHub Issues (.md)
            </button>
            <button
              type="button"
              onClick={handleDownloadJiraJson}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF]"
            >
              <FileJson className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
              Jira Import (.json)
            </button>
          </div>
        </div>
      )}

      {exportError && (
        <p role="status" className="relative z-10 mt-3 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold text-white">
          {exportError}
        </p>
      )}

      {legacyShareUrl && approved && (
        <div className="relative z-10 mt-5 rounded-[16px] border border-white/20 bg-[#0B0D12]/35 p-4 text-xs backdrop-blur-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              readOnly
              value={legacyShareUrl}
              aria-label="Read-only legacy share link"
              onFocus={(e) => e.target.select()}
              className="w-full rounded-[10px] border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white"
            />
            <a
              href={legacyShareUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 rounded-full bg-white px-4 py-2 text-center font-semibold text-[#191B23] hover:bg-[#EFF6FF]"
            >
              Open legacy view
            </a>
          </div>
          <p className="mt-2.5 flex items-center gap-1.5 text-white/90">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Legacy link format: the brief is embedded in the URL and cannot be revoked. Prefer &ldquo;Share privately&rdquo; above.
            </span>
          </p>
        </div>
      )}

      <div className="relative z-10">
        <ShareManager shares={shares} onRefresh={refreshShares} onReplace={openReplaceDialog} />
      </div>

      <ShareDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setReplacesShare(null);
        }}
        projectId={projectId}
        snapshot={snapshot}
        versionNumber={versionNumber}
        approved={approved}
        versions={versions}
        originalText={originalText}
        replacesShare={replacesShare}
        onCreated={refreshShares}
      />
    </section>
  );
}

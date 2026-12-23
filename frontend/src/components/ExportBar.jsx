import { useEffect, useState } from "react";
import { buildMarkdown } from "../utils/briefOutput.js";
import { encodeSharePayload } from "../utils/sharePayload.js";
import { Check, ClipboardCopy, Download, Link2, Printer, ShieldAlert } from "lucide-react";

export default function ExportBar({ snapshot, approved }) {
  const [copiedMd, setCopiedMd] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const [exportError, setExportError] = useState("");
  const markdown = buildMarkdown(snapshot);

  // Clear any previously generated share link whenever the brief/questions change or approval is reset
  useEffect(() => {
    setShareUrl("");
    setCopiedLink(false);
    setCopiedMd(false);
    setExportError("");
  }, [markdown, approved]);

  async function handleCopyMd() {
    if (!approved) return;
    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      setExportError("Clipboard unavailable. Download Markdown or select and copy the share URL.");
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
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleGenerateShareLink() {
    if (!approved) return;
    let compressed;
    try {
      compressed = encodeSharePayload(snapshot);
    } catch (err) {
      setExportError(err.message);
      return;
    }
    const link = `${window.location.origin}/#/share/${compressed}`;
    setShareUrl(link);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setExportError("Share link created. Select and copy the URL manually.");
    }
  }

  return (
    <section
      aria-labelledby="export-heading"
      className="mesh-panel no-print animate-fade-slide-up relative overflow-hidden rounded-[24px] p-6 text-white shadow-[0_16px_42px_rgba(10,58,82,0.22)] sm:p-8"
    >
      <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-lg">
          <span
            className={`inline-flex rounded-full px-3 py-0.5 text-xs font-semibold ${
              approved
                ? "border border-white/30 bg-white/15 text-white backdrop-blur-xs"
                : "border border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]"
            }`}
          >
            {approved ? "Export & Share" : "DRAFT - approve brief to enable export"}
          </span>
          <h2
            id="export-heading"
            tabIndex={-1}
            className="mt-3 text-2xl font-extrabold leading-tight tracking-tight text-white focus:outline-none sm:text-3xl"
          >
            {approved
              ? "Brief approved. Ready to export or share."
              : "Export stays locked until the brief is approved."}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 lg:max-w-md lg:justify-start">
          <button
            type="button"
            disabled={!approved}
            onClick={handleCopyMd}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] disabled:cursor-not-allowed disabled:bg-white/80 disabled:text-[#475063] disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {copiedMd ? (
              <Check className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            ) : (
              <ClipboardCopy className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            )}
            <span>{copiedMd ? "Copied .md" : "Copy Markdown"}</span>
          </button>

          <button
            type="button"
            disabled={!approved}
            onClick={handleDownloadMd}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] disabled:cursor-not-allowed disabled:bg-white/80 disabled:text-[#475063] disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Download className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>Download .md</span>
          </button>

          <button
            type="button"
            disabled={!approved}
            onClick={() => approved && window.print()}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#191B23] shadow-sm transition hover:bg-[#EFF6FF] disabled:cursor-not-allowed disabled:bg-white/80 disabled:text-[#475063] disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Printer className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>

          <button
            type="button"
            disabled={!approved}
            onClick={handleGenerateShareLink}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full bg-[#0B0D12] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#191B23] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Link2 className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
            <span>{copiedLink ? "Link copied!" : "Create share link"}</span>
          </button>
        </div>
      </div>

      {exportError && <p role="status" className="mt-3 text-sm">{exportError}</p>}
      {shareUrl && approved && (
        <div className="relative z-10 mt-5 rounded-[16px] border border-white/20 bg-[#0B0D12]/35 p-4 text-xs backdrop-blur-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Read-only share link"
              onFocus={(e) => e.target.select()}
              className="w-full rounded-[10px] border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white"
            />
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 rounded-full bg-white px-4 py-2 text-center font-semibold text-[#191B23] hover:bg-[#EFF6FF]"
            >
              Open share view
            </a>
          </div>
          <p className="mt-2.5 flex items-center gap-1.5 text-white/90">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              The brief is embedded in the URL. Anyone with the link can read it; it is not private or access-controlled.
            </span>
          </p>
        </div>
      )}
    </section>
  );
}

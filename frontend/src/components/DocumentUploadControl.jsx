import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, FileText, Loader2, RotateCcw, Trash2, Upload, X } from "lucide-react";
import { extractDocumentFile } from "../api";

const ACCEPTED_ATTR = ".pdf,.docx,.txt,.md,.markdown,.csv";
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentUploadControl({
  onApplyText,
  hasExistingText = false,
  currentCharCount = 0,
  maxComposerChars = 5000,
  resetKey = null,
}) {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [lastFailedFile, setLastFailedFile] = useState(null);
  const [confirmReplaceId, setConfirmReplaceId] = useState(null);

  const fileInputRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    abortRef.current?.abort();
    setAttachments([]);
    setErrorMsg("");
    setLastFailedFile(null);
    setConfirmReplaceId(null);
  }, [resetKey]);

  async function processFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setErrorMsg("");
    setLastFailedFile(null);

    for (const file of files) {
      if (file.size === 0) {
        setErrorMsg(`"${file.name}" is empty (0 bytes).`);
        continue;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setErrorMsg(`"${file.name}" exceeds the 5 MB limit.`);
        continue;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setUploading(true);

      try {
        const data = await extractDocumentFile(file, { signal: controller.signal });
        setAttachments((prev) => {
          if (prev.some((a) => a.source_id === data.source_id)) {
            return prev; // avoid duplicate insertion
          }
          return [
            ...prev,
            {
              ...data,
              edited_text: data.extracted_text,
              was_edited: false,
            },
          ];
        });
      } catch (err) {
        if (err?.code !== "cancelled") {
          setErrorMsg(err?.message || `Could not extract "${file.name}".`);
          setLastFailedFile(file);
        }
      } finally {
        setUploading(false);
        abortRef.current = null;
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    processFiles(e.dataTransfer?.files);
  }

  function handleCancelUpload() {
    abortRef.current?.abort();
    setUploading(false);
  }

  function handleEditAttachment(sourceId, newText) {
    setAttachments((prev) =>
      prev.map((a) =>
        a.source_id === sourceId
          ? { ...a, edited_text: newText, was_edited: newText !== a.extracted_text }
          : a
      )
    );
  }

  function handleRemoveAttachment(sourceId) {
    setAttachments((prev) => prev.filter((a) => a.source_id !== sourceId));
    if (confirmReplaceId === sourceId) setConfirmReplaceId(null);
  }

  function formatWithSourceHeader(att) {
    const label = att.was_edited
      ? `[Document: ${att.filename} (edited preview)]`
      : `[Document: ${att.filename}]`;
    return `${label}\n${att.edited_text.trim()}`;
  }

  function handleInsert(att, mode) {
    if (!att.edited_text.trim()) return;
    if (mode === "replace" && hasExistingText && confirmReplaceId !== att.source_id) {
      setConfirmReplaceId(att.source_id);
      return;
    }
    onApplyText?.(formatWithSourceHeader(att), mode);
    setConfirmReplaceId(null);
    setOpen(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Upload document"
        className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#4580f7] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
      >
        <Upload className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
        <span>Upload document{attachments.length ? ` (${attachments.length})` : ""}</span>
      </button>
    );
  }

  return (
    <div
      role="region"
      aria-label="Upload client requirement documents"
      className="mt-3 rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
          <strong className="text-[#0F172A]">Upload document (PDF, DOCX, TXT, MD, CSV)</strong>
        </div>
        <button
          type="button"
          aria-label="Close document upload"
          onClick={() => setOpen(false)}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#475569] hover:bg-slate-200"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-1 text-[11px] text-[#475569]">
        Max 5 MB per file · Up to 12,000 extracted characters (never silently truncated). Files are parsed in memory and{" "}
        <strong>not stored permanently</strong>.
      </p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`mt-2.5 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-4 text-center transition ${
          dragging ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#CBD5E1] bg-white"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_ATTR}
          onChange={(e) => processFiles(e.target.files)}
          className="sr-only"
          id="doc-upload-input"
        />
        {uploading ? (
          <div className="flex flex-wrap items-center justify-center gap-2 text-[#1D4ED8]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span className="font-semibold">Extracting text…</span>
            <button
              type="button"
              onClick={handleCancelUpload}
              className="ml-2 cursor-pointer rounded-full border border-[#CBD5E1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <p className="text-xs text-[#334155]">
              Drag and drop a document here, or{" "}
              <label
                htmlFor="doc-upload-input"
                className="cursor-pointer font-semibold text-[#2563EB] underline underline-offset-2"
              >
                choose files
              </label>
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Text-based PDFs preserve page markers. Scanned/image-only PDFs are rejected clearly.
            </p>
          </>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-900"
        >
          <span className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </span>
          {lastFailedFile && (
            <button
              type="button"
              onClick={() => processFiles([lastFailedFile])}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-rose-900 border border-rose-300"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Retry
            </button>
          )}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="mt-3 space-y-2.5">
          {attachments.map((att) => (
            <div key={att.source_id} className="rounded-xl border border-[#E2E8F0] bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[#0F172A]">
                    {att.filename}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {att.file_type.toUpperCase()} · {formatBytes(att.size_bytes)}
                    {att.page_count ? ` · ${att.page_count} page(s)` : ""} · {att.char_count.toLocaleString()} chars
                    {att.was_edited ? " · edited preview" : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAttachment(att.source_id)}
                  aria-label={`Remove ${att.filename}`}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Remove
                </button>
              </div>

              {att.warnings?.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-amber-800">
                  {att.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}

              <label
                htmlFor={`doc-preview-${att.source_id}`}
                className="mt-2 mb-1 block text-[11px] font-semibold text-[#475569]"
              >
                Editable extracted text preview
              </label>
              {(() => {
                const insertedText = formatWithSourceHeader(att);
                const insertedLen = Array.from(insertedText).length;
                const sepLen = hasExistingText ? 2 : 0; // "\n\n"
                const remainingAppend = Math.max(0, maxComposerChars - currentCharCount - sepLen);
                const projectedAppend = currentCharCount + sepLen + insertedLen;
                const appendOver = projectedAppend > maxComposerChars;
                const replaceOver = insertedLen > maxComposerChars;
                return (
                  <div className="mb-1.5 space-y-1">
                    <p className="text-[11px] text-[#475569]">
                      With header: <strong>{insertedLen.toLocaleString()} chars</strong> · Composer:{" "}
                      <strong>{currentCharCount.toLocaleString()} / {maxComposerChars.toLocaleString()}</strong> · Remaining for append:{" "}
                      <strong>{remainingAppend.toLocaleString()} chars</strong>
                    </p>
                    {(appendOver || replaceOver) && (
                      <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-950">
                        {replaceOver
                          ? `Exceeds the ${maxComposerChars.toLocaleString()}-char analysis limit by ${(insertedLen - maxComposerChars).toLocaleString()} chars. Nothing will be truncated — edit/trim this preview or split the document into sections before analyzing.`
                          : `Appending would reach ${projectedAppend.toLocaleString()} / ${maxComposerChars.toLocaleString()} chars (over by ${(projectedAppend - maxComposerChars).toLocaleString()}). Trim the preview, use Replace, or split the document before analyzing.`}
                      </p>
                    )}
                  </div>
                );
              })()}
              <textarea
                id={`doc-preview-${att.source_id}`}
                rows={4}
                value={att.edited_text}
                onChange={(e) => handleEditAttachment(att.source_id, e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-2 text-[11px] leading-relaxed text-[#0F172A] focus:border-[#4580f7] focus:bg-white focus:outline-none"
              />

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleInsert(att, "append")}
                  className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-full bg-[#0F172A] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Append to request
                </button>
                <button
                  type="button"
                  onClick={() => handleInsert(att, "replace")}
                  className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                    confirmReplaceId === att.source_id
                      ? "border-amber-500 bg-amber-100 text-amber-950"
                      : "border-[#CBD5E1] bg-white text-[#334155] hover:bg-slate-100"
                  }`}
                >
                  {confirmReplaceId === att.source_id ? "Confirm replace existing text?" : "Replace request"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ClipboardCopy, ExternalLink, Eye, EyeOff, Lock, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { createShare } from "../api";
import { buildFilteredPayload } from "../shares/store.js";
import { outputSnapshot } from "../utils/briefOutput.js";

const EXPIRY_OPTIONS = [
  ["1h", "1 hour"],
  ["24h", "24 hours"],
  ["7d", "7 days"],
  ["30d", "30 days"],
];

export default function ShareDialog({
  open,
  onClose,
  projectId = null,
  snapshot,
  versionNumber = 1,
  approved = false,
  versions = [],
  originalText = "",
  replacesShare = null,
  onCreated,
}) {
  const [selectedVersionId, setSelectedVersionId] = useState("current");
  const [visibility, setVisibility] = useState({
    evidence: true,
    original_wording: false,
    open_questions: true,
    exclusions: true,
    change_history: false,
    hidden_fields: [],
  });
  const [expiresIn, setExpiresIn] = useState("7d");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [createdShare, setCreatedShare] = useState(null);
  const [copied, setCopied] = useState(false);

  const headingRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setSelectedVersionId("current");
    setVisibility({
      evidence: true,
      original_wording: false,
      open_questions: true,
      exclusions: true,
      change_history: false,
      hidden_fields: [],
    });
    setExpiresIn("7d");
    setLabel(replacesShare?.label || "");
    setError("");
    setCreatedShare(null);
    setCopied(false);
    requestAnimationFrame(() => headingRef.current?.focus());
  }, [open, replacesShare]);

  const activeSource = useMemo(() => {
    if (selectedVersionId !== "current") {
      const found = versions.find((v) => v.version_id === selectedVersionId);
      if (found) {
        return {
          snapshot: outputSnapshot(found.brief, snapshot?.questions ?? []),
          versionNumber: found.number,
          versionStatus: found.status === "approved" ? "approved" : "draft",
          originalText: found.sourceText || originalText,
        };
      }
    }
    return {
      snapshot,
      versionNumber,
      versionStatus: approved ? "approved" : "draft",
      originalText,
    };
  }, [selectedVersionId, versions, snapshot, versionNumber, approved, originalText]);

  const changeHistory = useMemo(
    () =>
      versions.map((v) => ({
        number: v.number,
        trigger: v.trigger,
        status: v.status,
        created_at: v.created_at,
      })),
    [versions]
  );

  const previewPayload = useMemo(
    () =>
      buildFilteredPayload(activeSource.snapshot, {
        visibility,
        version_number: activeSource.versionNumber,
        version_status: activeSource.versionStatus,
        original_text: activeSource.originalText,
        change_history: changeHistory,
      }),
    [activeSource, visibility, changeHistory]
  );

  if (!open) return null;

  function toggleSection(key) {
    setVisibility((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleField(fieldName) {
    setVisibility((prev) => {
      const has = prev.hidden_fields.includes(fieldName);
      return {
        ...prev,
        hidden_fields: has
          ? prev.hidden_fields.filter((n) => n !== fieldName)
          : [...prev.hidden_fields, fieldName],
      };
    });
  }

  async function handleCreate() {
    setBusy(true);
    setError("");
    try {
      const share = await createShare({
        project_id: projectId,
        version_number: activeSource.versionNumber,
        version_status: activeSource.versionStatus,
        expires_in: expiresIn,
        label,
        visibility,
        replaces: replacesShare?.share_id ?? null,
        snapshot: activeSource.snapshot,
        original_text: activeSource.originalText,
        change_history: changeHistory,
      });
      setCreatedShare(share);
      onCreated?.(share);
    } catch (err) {
      setError(err?.message || "Could not create share link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!createdShare) return;
    try {
      await navigator.clipboard.writeText(createdShare.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard unavailable. Select and copy the URL manually.");
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-dialog-title"
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[24px] border border-slate-200 bg-white text-[#0A0A0A] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="share-dialog-title"
              ref={headingRef}
              tabIndex={-1}
              className="text-lg font-extrabold tracking-tight text-[#0A0A0A] focus:outline-none"
            >
              {replacesShare ? `Replace share link (v${replacesShare.version_number})` : "Create privacy-controlled share link"}
            </h2>
            <p className="mt-0.5 text-xs text-[#434655]">
              Hidden fields and unchecked sections are removed from the shared payload — not just hidden visually.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-slate-300 text-[#191B23] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {createdShare ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Share link created for v{createdShare.version_number} ({createdShare.version_status === "approved" ? "Approved" : "Draft"}).</span>
              </div>

              <div>
                <label htmlFor="created-share-url" className="block text-xs font-bold uppercase tracking-wide text-[#434655]">
                  Client share link
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="created-share-url"
                    type="text"
                    readOnly
                    value={createdShare.url}
                    onFocus={(e) => e.target.select()}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white hover:bg-[#191B23] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copied ? "Copied!" : "Copy link"}
                  </button>
                  <a
                    href={createdShare.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 text-xs font-semibold text-[#191B23] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Open
                  </a>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-[#434655] space-y-1">
                <p><strong>Expires:</strong> {new Date(createdShare.expires_at).toLocaleString()}</p>
                {createdShare.label && <p><strong>Label:</strong> {createdShare.label}</p>}
                <p className="flex items-start gap-1.5 pt-1 text-amber-900">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>The redacted brief is stored on the server until expiry or until you revoke it in Share Manager. Anyone with the bearer link can view it; reviewers are not identity-verified. Only your private management token is kept in this browser.</span>
                </p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[42px] cursor-pointer items-center rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#191B23]"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Controls */}
              <div className="space-y-4">
                <div>
                  <label htmlFor="share-version-select" className="block text-xs font-bold uppercase tracking-wide text-[#434655]">
                    Version to share
                  </label>
                  <select
                    id="share-version-select"
                    value={selectedVersionId}
                    onChange={(e) => setSelectedVersionId(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
                  >
                    <option value="current">
                      Current: v{versionNumber} · {approved ? "Approved" : "Draft"}
                    </option>
                    {versions.map((v) => (
                      <option key={v.version_id} value={v.version_id}>
                        v{v.number} · {v.status === "approved" ? "Approved" : "Draft"} ({v.trigger})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="share-expiry" className="block text-xs font-bold uppercase tracking-wide text-[#434655]">
                      Link expiry
                    </label>
                    <select
                      id="share-expiry"
                      value={expiresIn}
                      onChange={(e) => setExpiresIn(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
                    >
                      {EXPIRY_OPTIONS.map(([val, text]) => (
                        <option key={val} value={val}>{text}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="share-label" className="block text-xs font-bold uppercase tracking-wide text-[#434655]">
                      Optional label
                    </label>
                    <input
                      id="share-label"
                      type="text"
                      placeholder="e.g. For Acme review"
                      maxLength={120}
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
                    />
                  </div>
                </div>

                <fieldset className="rounded-xl border border-slate-200 p-3.5">
                  <legend className="px-1 text-xs font-bold uppercase tracking-wide text-[#434655]">
                    Sections to include
                  </legend>
                  <div className="space-y-1">
                    {[
                      ["evidence", "Evidence quotes from client text"],
                      ["original_wording", "Original client wording (off by default)"],
                      ["open_questions", "Open questions"],
                      ["exclusions", "Exclusions"],
                      ["change_history", "Change history"],
                    ].map(([key, text]) => (
                      <label key={key} className="flex min-h-[38px] cursor-pointer items-center gap-2.5 text-xs font-medium text-[#191B23]">
                        <input
                          type="checkbox"
                          checked={visibility[key]}
                          onChange={() => toggleSection(key)}
                          className="h-4 w-4 accent-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                        />
                        {text}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="rounded-xl border border-slate-200 p-3.5">
                  <legend className="px-1 text-xs font-bold uppercase tracking-wide text-[#434655]">
                    Hide individual fields
                  </legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {(activeSource.snapshot?.fields ?? []).map((f) => {
                      const isHidden = visibility.hidden_fields.includes(f.name);
                      return (
                        <button
                          key={f.name}
                          type="button"
                          aria-pressed={isHidden}
                          onClick={() => toggleField(f.name)}
                          className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${
                            isHidden
                              ? "border-red-300 bg-red-50 text-red-900 line-through"
                              : "border-slate-300 bg-white text-[#191B23] hover:bg-slate-50"
                          }`}
                        >
                          {isHidden ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                          {f.name}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[11px] text-[#434655]">
                    Click a field to exclude it completely from the client link.
                  </p>
                </fieldset>
              </div>

              {/* Live preview */}
              <div className="flex flex-col rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#434655]">
                    Live client preview
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      previewPayload.version_status === "approved"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : "border-amber-300 bg-amber-50 text-amber-900"
                    }`}
                  >
                    {previewPayload.version_status === "approved" ? (
                      <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                    )}
                    v{previewPayload.version_number} · {previewPayload.version_status === "approved" ? "Approved" : "Draft"}
                  </span>
                </div>

                <div className="mt-3 max-h-[360px] space-y-3 overflow-y-auto pr-1 text-xs">
                  <h3 className="text-sm font-bold text-[#0A0A0A]">{previewPayload.title}</h3>

                  {previewPayload.fields.length ? (
                    <div className="space-y-2">
                      {previewPayload.fields.map((f, i) => (
                        <div key={`${f.name}-${i}`} className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[#0A0A0A]">{f.name}</strong>
                            <span className="text-[10px] font-semibold uppercase text-slate-500">
                              {f.edited ? "Edited by you" : f.status}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[#191B23]">{f.value || "To be confirmed"}</p>
                          {f.quote && <p className="mt-1 text-[11px] text-[#434655]">Evidence: “{f.quote}”</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[#434655]">All fields are hidden.</p>
                  )}

                  {previewPayload.original_text && (
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <strong className="text-[#0A0A0A]">Original wording</strong>
                      <p className="mt-1 whitespace-pre-wrap text-[#434655]">{previewPayload.original_text}</p>
                    </div>
                  )}

                  {visibility.exclusions && (
                    <div>
                      <strong className="text-[#0A0A0A]">Exclusions ({previewPayload.exclusions.length})</strong>
                      {previewPayload.exclusions.length ? (
                        <ul className="mt-1 list-disc pl-4 text-[#434655]">
                          {previewPayload.exclusions.map((e, i) => (
                            <li key={i}>{e.text}{e.quote ? ` (“${e.quote}”)` : ""}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[#434655]">None stated.</p>
                      )}
                    </div>
                  )}

                  {visibility.open_questions && (
                    <div>
                      <strong className="text-[#0A0A0A]">Open questions ({previewPayload.questions.length})</strong>
                      {previewPayload.questions.length ? (
                        <ol className="mt-1 list-decimal pl-4 text-[#434655]">
                          {previewPayload.questions.map((q, i) => (
                            <li key={i}>{q.text}</li>
                          ))}
                        </ol>
                      ) : (
                        <p className="text-[#434655]">No open questions.</p>
                      )}
                    </div>
                  )}

                  {visibility.change_history && previewPayload.change_history?.length > 0 && (
                    <div>
                      <strong className="text-[#0A0A0A]">Change history ({previewPayload.change_history.length})</strong>
                      <ul className="mt-1 list-disc pl-4 text-[#434655]">
                        {previewPayload.change_history.map((h, i) => (
                          <li key={i}>v{h.number} · {h.trigger} · {h.status}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
              {error}
            </p>
          )}
        </div>

        {!createdShare && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] cursor-pointer items-center rounded-full border border-slate-300 bg-white px-4 text-xs font-semibold text-[#191B23] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCreate}
              className="inline-flex min-h-[42px] cursor-pointer items-center rounded-full bg-[#0A0A0A] px-5 text-xs font-semibold text-white hover:bg-[#191B23] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              {busy ? "Creating…" : replacesShare ? "Create replacement link" : "Create share link"}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

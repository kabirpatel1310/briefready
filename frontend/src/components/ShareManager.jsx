import { useState } from "react";
import {
  Ban,
  Check,
  ClipboardCopy,
  Clock,
  ExternalLink,
  Eye,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { extendShare, revokeShare } from "../api";
import { formatTimeRemaining } from "../shares/store.js";

const STATUS_META = {
  active: { label: "Active", Icon: ShieldCheck, cls: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  expired: { label: "Expired", Icon: Clock, cls: "border-slate-300 bg-slate-100 text-slate-800" },
  revoked: { label: "Revoked", Icon: Ban, cls: "border-red-300 bg-red-50 text-red-900" },
  superseded: { label: "Superseded", Icon: RefreshCw, cls: "border-amber-300 bg-amber-50 text-amber-900" },
};

export default function ShareManager({ shares, onRefresh, onReplace }) {
  const [copiedId, setCopiedId] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  if (!shares.length) return null;

  async function handleCopy(share) {
    try {
      await navigator.clipboard.writeText(share.url);
      setCopiedId(share.share_id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError("Clipboard unavailable. Open the link and copy it from the address bar.");
    }
  }

  async function handleRevoke(shareId) {
    if (!window.confirm("Revoke this share link? Anyone opening it will see that it has been revoked.")) return;
    setBusyId(shareId);
    setError("");
    try {
      await revokeShare(shareId);
      onRefresh?.();
    } catch (err) {
      setError(err?.message || "Could not revoke share.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleExtend(shareId) {
    setBusyId(shareId);
    setError("");
    try {
      await extendShare(shareId, "7d");
      onRefresh?.();
    } catch (err) {
      setError(err?.message || "Could not extend share.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mt-5 rounded-[18px] border border-white/20 bg-white p-4 text-[#0A0A0A] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold text-[#0A0A0A]">Share Manager</h3>
        <span className="text-[11px] font-medium text-[#434655]">
          {shares.length} server-backed link{shares.length === 1 ? "" : "s"} (management tokens stored in this browser)
        </span>
      </div>

      {error && (
        <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800">
          {error}
        </p>
      )}

      <ul className="mt-3 space-y-2.5">
        {shares.map((s) => {
          const meta = STATUS_META[s.status] ?? STATUS_META.expired;
          const StatusIcon = meta.Icon;
          const isActive = s.status === "active";
          const isBusy = busyId === s.share_id;

          return (
            <li
              key={s.share_id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${meta.cls}`}>
                    <StatusIcon className="h-3 w-3" aria-hidden="true" />
                    {meta.label}
                  </span>

                  {isActive && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#434655]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Expires in {formatTimeRemaining(s.expires_at)}
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#191B23]">
                    {s.version_status === "approved" ? (
                      <ShieldCheck className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3 w-3 text-amber-700" aria-hidden="true" />
                    )}
                    v{s.version_number} · {s.version_status === "approved" ? "Approved" : "Draft"}
                  </span>

                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-[#434655]">
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Viewed {s.view_count || 0} time{s.view_count === 1 ? "" : "s"}
                  </span>

                  {s.client_response === "approved" && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Client approved
                    </span>
                  )}

                  {s.client_response === "changes_requested" && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      <MessageSquareWarning className="h-3 w-3" aria-hidden="true" />
                      Changes requested
                    </span>
                  )}
                </div>

                <p className="truncate font-medium text-[#191B23]">
                  {s.label || "Untitled share link"}
                  {s.visibility?.hidden_fields?.length > 0 && (
                    <span className="ml-2 text-[11px] text-[#434655]">
                      (Hidden: {s.visibility.hidden_fields.join(", ")})
                    </span>
                  )}
                </p>

                {(s.review_name || s.review_comments?.length > 0) && (
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-[#434655]">
                    {s.review_name && (
                      <p className="font-semibold text-[#191B23]">
                        Reviewer (self-reported, unverified): {s.review_name}
                      </p>
                    )}
                    {s.review_comments?.map((c, idx) => (
                      <p key={idx} className="mt-0.5">
                        <strong>{c.item}:</strong> {c.text}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {isActive && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopy(s)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-3 font-semibold text-[#191B23] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                    >
                      {copiedId === s.share_id ? <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> : <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />}
                      {copiedId === s.share_id ? "Copied" : "Copy"}
                    </button>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-slate-300 bg-white px-3 font-semibold text-[#191B23] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Open
                    </a>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleExtend(s.share_id)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-3 font-semibold text-[#191B23] hover:bg-slate-100 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                    >
                      Extend 7d
                    </button>
                    {onReplace && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onReplace(s)}
                        className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border border-slate-300 bg-white px-3 font-semibold text-[#191B23] hover:bg-slate-100 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                      >
                        Replace
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRevoke(s.share_id)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border border-red-300 bg-red-50 px-3 font-semibold text-red-900 hover:bg-red-100 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                    >
                      Revoke
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

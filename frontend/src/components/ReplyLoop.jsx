import { useState } from "react";
import { AlertOctagon, ArrowRight, CheckCircle2, MessageSquareReply, RefreshCw } from "lucide-react";

const CHANGE_BADGES = {
  contradiction: "border-rose-300 bg-rose-100 text-rose-900",
  update: "border-blue-200 bg-blue-100 text-blue-900",
  new_info: "border-teal-200 bg-teal-100 text-teal-900",
};

const CHANGE_LABELS = {
  contradiction: "Contradiction",
  update: "Update",
  new_info: "New info",
};

export default function ReplyLoop({
  replyText,
  onChangeReplyText,
  onRunReply,
  loading,
  changes,
  resolutions,
  onResolveChange,
}) {
  const [editingIndex, setEditingIndex] = useState(null);
  const [customValue, setCustomValue] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    if (!replyText.trim()) return;
    onRunReply();
  }

  return (
    <section
      aria-labelledby="reply-loop-heading"
      className="no-print animate-fade-slide-up rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_8px_36px_rgba(15,23,42,0.05)] sm:p-7"
    >
      <div className="border-b border-slate-100 pb-4">
        <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700">
          Improvement 1 / Reply Loop &amp; Contradictions
        </span>
        <h2 id="reply-loop-heading" className="mt-2 flex items-center gap-2 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
          <MessageSquareReply className="h-5 w-5 text-blue-600" aria-hidden="true" />
          <span>Client replied?</span>
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Paste the client&apos;s follow-up message to detect new answers, updates, or contradictions
          against the earlier brief.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <label htmlFor="client-reply-input" className="block text-xs font-semibold text-slate-700">
          Client follow-up message (up to 3,000 chars)
        </label>
        <textarea
          id="client-reply-input"
          rows={3}
          maxLength={3000}
          value={replyText}
          onChange={(e) => onChangeReplyText(e.target.value)}
          placeholder="e.g. 'Actually we need it by 1 Jan' or 'We now want 5 pages' or 'Please add a checkout'"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => onChangeReplyText("Actually we need it by 1 Jan")}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700"
            >
              Sample: 1 Jan deadline
            </button>
            <button
              type="button"
              onClick={() => onChangeReplyText("We now want 5 pages")}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700"
            >
              Sample: 5 pages
            </button>
            <button
              type="button"
              onClick={() => onChangeReplyText("Please add a checkout")}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700"
            >
              Sample: Add checkout
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || !replyText.trim()}
            className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>{loading ? "Checking reply..." : "Re-run review"}</span>
          </button>
        </div>
      </form>

      {changes.length > 0 && (
        <div className="mt-6 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Detected changes ({changes.length})
          </h3>

          {changes.map((ch, idx) => {
            const key = `${ch.topic}-${idx}`;
            const chosen = resolutions[key];
            const isContradiction = ch.type === "contradiction";

            return (
              <div
                key={key}
                className={`rounded-2xl border p-4 transition ${
                  isContradiction
                    ? "border-rose-200 bg-rose-50/40"
                    : "border-blue-200/80 bg-blue-50/30"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        CHANGE_BADGES[ch.type] || CHANGE_BADGES.update
                      }`}
                    >
                      {isContradiction && <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />}
                      {CHANGE_LABELS[ch.type] || ch.type}
                    </span>
                    <span className="text-sm font-bold capitalize text-slate-900">
                      {String(ch.topic || "").replace(/_/g, " ")}
                    </span>
                  </div>

                  {chosen && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Resolved: {chosen.choice} ({chosen.value})
                    </span>
                  )}
                </div>

                {/* Side-by-side comparison matching the reference Before/After UI */}
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Earlier request
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {ch.old?.value || "Not stated previously"}
                    </div>
                    {ch.old?.quote && (
                      <div className="mt-1 text-xs text-slate-500">Quote: “{ch.old.quote}”</div>
                    )}
                  </div>

                  <div className="rounded-xl border border-blue-200 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-blue-600">
                        Client reply
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {ch.new?.value}
                    </div>
                    {ch.new?.quote && (
                      <div className="mt-1 text-xs text-slate-500">Quote: “{ch.new.quote}”</div>
                    )}
                  </div>
                </div>

                {/* Resolution controls */}
                {isContradiction && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700">Resolve:</span>
                    <button
                      type="button"
                      onClick={() =>
                        onResolveChange(key, ch.topic, "Keep old", ch.old?.value || "")
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        chosen?.choice === "Keep old"
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      Keep old
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onResolveChange(key, ch.topic, "Use new", ch.new?.value || "")
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        chosen?.choice === "Use new"
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100"
                      }`}
                    >
                      Use new
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIndex(key);
                        setCustomValue(ch.new?.value || ch.old?.value || "");
                      }}
                      className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Edit
                    </button>

                    {editingIndex === key && (
                      <div className="mt-2 flex w-full gap-2">
                        <input
                          type="text"
                          value={customValue}
                          onChange={(e) => setCustomValue(e.target.value)}
                          aria-label="Custom resolution value"
                          className="flex-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (customValue.trim()) {
                              onResolveChange(key, ch.topic, "Edited", customValue.trim());
                              setEditingIndex(null);
                            }
                          }}
                          className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
                        >
                          Apply
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

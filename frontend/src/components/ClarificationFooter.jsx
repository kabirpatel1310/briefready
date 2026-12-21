import { ArrowRight, SkipForward } from "lucide-react";

export default function ClarificationFooter({
  answeredCount,
  totalCount,
  loading,
  nearLimit,
  overLimit,
  error,
  onSkip,
}) {
  const canUpdate = answeredCount >= 1 && !loading;

  return (
    <div
      style={{
        position: "sticky",
        bottom: 0,
        paddingTop: "12px",
        paddingLeft: "16px",
        paddingRight: "16px",
        paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
      }}
      className="z-20 rounded-b-2xl border-t border-slate-200 bg-white shadow-[0_-6px_20px_rgba(15,23,42,0.06)]"
    >
      {(nearLimit || error) && (
        <div className="mb-2.5 space-y-1">
          {nearLimit && (
            <p
              role="status"
              className={`text-xs font-semibold ${
                overLimit ? "text-rose-700" : "text-amber-700"
              }`}
            >
              Close to the 5,000-character limit. Shorten an answer or the original text if the
              analysis fails.
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2.5 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
        {/* Left side: answered count + helper text */}
        <div aria-live="polite" className="space-y-0.5 text-xs">
          <div className="font-semibold text-slate-900 tabular-nums">
            {answeredCount} of {totalCount} answered
          </div>
          {answeredCount === 0 && (
            <div className="font-medium text-slate-600">
              Answer at least one question to update.
            </div>
          )}
        </div>

        {/* Right side: Skip questions & Update analysis */}
        <div className="grid grid-cols-2 gap-2.5 min-[480px]:flex min-[480px]:items-center min-[480px]:gap-2.5">
          <button
            type="button"
            onClick={onSkip}
            disabled={loading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 min-[480px]:w-auto"
          >
            <SkipForward className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Skip questions</span>
          </button>

          <button
            type="submit"
            disabled={!canUpdate}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 min-[480px]:w-auto"
          >
            {loading ? (
              <>
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white"
                  aria-hidden="true"
                />
                <span>Updating...</span>
              </>
            ) : (
              <>
                <span>Update analysis</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

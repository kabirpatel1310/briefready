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
  const canUpdate = answeredCount >= 1 && !loading && !overLimit;

  return (
    <div
      style={{
        position: "sticky",
        bottom: "12px",
        paddingTop: "14px",
        paddingLeft: "18px",
        paddingRight: "18px",
        paddingBottom: "calc(14px + env(safe-area-inset-bottom, 0px))",
      }}
      className="z-20 rounded-[20px] border border-[#C3C6D7]/80 bg-white/95 shadow-[0_12px_36px_rgba(11,13,18,0.12)] backdrop-blur-md"
    >
      {(nearLimit || error) && (
        <div className="mb-3 space-y-1">
          {nearLimit && (
            <p
              role="status"
              className={`text-xs font-semibold ${
                overLimit ? "text-[#9F1239]" : "text-[#92400E]"
              }`}
            >
              {overLimit ? "The combined request exceeds 5,000 characters. Shorten the answers or request." : "Close to the 5,000-character limit."}
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs font-semibold text-[#9F1239]">
              {error}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
        {/* Left side: answered count + helper text */}
        <div aria-live="polite" className="space-y-0.5 text-xs">
          <div className="text-sm font-bold tabular-nums text-[#191B23]">
            {answeredCount} of {totalCount} answered
          </div>
          <div className="font-medium text-[#434655]">
            {answeredCount === 0
              ? "Answer at least one question to update."
              : "Ready to update your evidence review."}
          </div>
        </div>

        {/* Right side: Skip questions & Update analysis */}
        <div className="grid grid-cols-2 gap-2.5 min-[480px]:flex min-[480px]:items-center min-[480px]:gap-2.5">
          <button
            type="button"
            onClick={onSkip}
            disabled={loading}
            title={
              answeredCount > 0
                ? "Apply your answered questions and skip the rest"
                : "Skip clarification questions and review initial analysis"
            }
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#C3C6D7] bg-white px-4 py-2 text-xs font-semibold text-[#191B23] transition hover:border-[#2563EB]/50 hover:bg-[#F3F3FE] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] min-[480px]:w-auto"
          >
            <SkipForward className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{answeredCount > 0 ? "Skip remaining" : "Skip questions"}</span>
          </button>

          <button
            type="submit"
            disabled={!canUpdate}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#04395E] to-[#2563EB] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(37,99,235,0.28)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:border disabled:border-[#C3C6D7] disabled:bg-none disabled:bg-[#E5E9F2] disabled:text-[#475063] disabled:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] min-[480px]:w-auto"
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

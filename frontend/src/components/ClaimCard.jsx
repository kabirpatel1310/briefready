import { Ban, CheckCircle2, HelpCircle, MinusCircle, Quote } from "lucide-react";

export const CATEGORY_STYLES = {
  confirmed: {
    label: "Confirmed",
    Icon: CheckCircle2,
    bgVar: "var(--cat-confirmed)",
    inkVar: "var(--cat-confirmed-ink)",
    chipBg: "rgba(255, 255, 255, 0.2)",
    divider: "border-white/25",
    quoteBg: "rgba(255, 255, 255, 0.2)",
  },
  unclear: {
    label: "Unclear",
    Icon: HelpCircle,
    bgVar: "var(--cat-unclear)",
    inkVar: "var(--cat-unclear-ink)",
    chipBg: "rgba(17, 24, 39, 0.12)",
    divider: "border-[#111827]/15",
    quoteBg: "rgba(17, 24, 39, 0.1)",
  },
  missing: {
    label: "Missing decision",
    Icon: MinusCircle,
    bgVar: "var(--cat-missing)",
    inkVar: "var(--cat-missing-ink)",
    chipBg: "rgba(255, 255, 255, 0.2)",
    divider: "border-white/25",
    quoteBg: "rgba(255, 255, 255, 0.2)",
  },
  excluded: {
    label: "Excluded",
    Icon: Ban,
    bgVar: "var(--cat-excluded)",
    inkVar: "var(--cat-excluded-ink)",
    chipBg: "rgba(255, 255, 255, 0.15)",
    divider: "border-white/20",
    quoteBg: "rgba(255, 255, 255, 0.15)",
  },
};

function formatTopic(topic) {
  return String(topic || "").replace(/_/g, " ").trim();
}

export default function ClaimCard({
  item,
  status,
  isFocused,
  cardRef,
  onSelect,
}) {
  const meta = CATEGORY_STYLES[status] || CATEGORY_STYLES.unclear;
  const { Icon } = meta;
  const isMissing = status === "missing";
  const clickable = typeof onSelect === "function" && Boolean(item.quote);
  const Wrapper = clickable ? "button" : "div";

  const chipStyle = {
    backgroundColor: meta.chipBg,
    color: meta.inkVar,
  };

  return (
    <Wrapper
      ref={cardRef}
      type={clickable ? "button" : undefined}
      onClick={clickable ? () => onSelect(item) : undefined}
      style={{
        backgroundColor: meta.bgVar,
        color: meta.inkVar,
      }}
      className={`flex h-full w-full flex-col justify-between rounded-[22px] p-5 text-left shadow-md transition-all duration-200 sm:p-6 ${
        clickable
          ? "cursor-pointer motion-safe:hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          : ""
      } ${isFocused ? "ring-2 ring-[#2563EB] ring-offset-2 animate-pulse-ring" : ""}`}
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              style={chipStyle}
              className="inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{meta.label}</span>
            </span>
            {item.topic && (
              <span
                style={chipStyle}
                className="inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold capitalize"
              >
                {formatTopic(item.topic)}
              </span>
            )}
          </div>

          {status === "confirmed" && typeof item.confidence === "number" && (
            <span className="font-mono text-xs font-medium tabular-nums">
              {Math.round(item.confidence * 100)}% match
            </span>
          )}
          {status === "unclear" && (
            <span className="font-mono text-xs font-medium">Needs review</span>
          )}
          {isMissing && (
            <span className="font-mono text-xs font-medium uppercase tracking-wide">
              {item.importance ? `${String(item.importance).toUpperCase()} PRIORITY` : "Unanswered"}
            </span>
          )}
          {status === "excluded" && (
            <span className="font-mono text-xs font-medium">Explicitly cut</span>
          )}
        </div>

        <p className="text-lg font-bold leading-snug">
          {item.text || `${formatTopic(item.topic)} — To be confirmed`}
        </p>

        {!isMissing && item.quote && (
          <div
            style={{ backgroundColor: meta.quoteBg, color: meta.inkVar }}
            className="inline-flex max-w-full self-start items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium"
          >
            <Quote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="break-words">&ldquo;{item.quote}&rdquo;</span>
          </div>
        )}
      </div>

      {item.reason && (
        <p className={`mt-4 border-t pt-3 text-xs leading-relaxed ${meta.divider}`}>
          {item.reason}
        </p>
      )}
    </Wrapper>
  );
}

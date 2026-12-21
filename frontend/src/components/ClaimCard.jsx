import { Ban, CheckCircle2, HelpCircle, MinusCircle, Quote } from "lucide-react";

export const CATEGORY_STYLES = {
  confirmed: {
    label: "Confirmed",
    Icon: CheckCircle2,
    bg: "#15803D",
    text: "#FFFFFF",
    border: "none",
    chipBg: "rgba(255,255,255,0.2)",
    chipText: "#FFFFFF",
    bottomBar: "#FFFFFF",
  },
  unclear: {
    label: "Unclear",
    Icon: HelpCircle,
    bg: "#FACC15",
    text: "#111827",
    border: "none",
    chipBg: "rgba(0,0,0,0.12)",
    chipText: "#111827",
    bottomBar: "#111827",
  },
  missing: {
    label: "Missing",
    Icon: MinusCircle,
    bg: "#B91C1C",
    text: "#FFFFFF",
    border: "none",
    chipBg: "rgba(255,255,255,0.2)",
    chipText: "#FFFFFF",
    bottomBar: "#FFFFFF",
  },
  excluded: {
    label: "Excluded",
    Icon: Ban,
    bg: "#0A0A0A",
    text: "#FFFFFF",
    border: "1px solid #3F3F46",
    chipBg: "rgba(255,255,255,0.2)",
    chipText: "#FFFFFF",
    bottomBar: "#FFFFFF",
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
    color: meta.chipText,
  };

  return (
    <Wrapper
      ref={cardRef}
      type={clickable ? "button" : undefined}
      onClick={clickable ? () => onSelect(item) : undefined}
      style={{
        backgroundColor: meta.bg,
        color: meta.text,
        border: meta.border,
      }}
      className={`w-full rounded-xl p-4 text-left shadow-sm transition-all duration-200 ${
        clickable
          ? "cursor-pointer hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          : ""
      } ${isFocused ? "ring-2 ring-blue-500 ring-offset-2 animate-pulse-ring" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            style={chipStyle}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold"
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{meta.label}</span>
          </span>
          {!isMissing && item.topic && (
            <span
              style={chipStyle}
              className="rounded-md px-2 py-0.5 text-xs font-semibold capitalize"
            >
              {formatTopic(item.topic)}
            </span>
          )}
        </div>

        {status === "confirmed" && typeof item.confidence === "number" && (
          <span
            style={chipStyle}
            className="rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums"
          >
            {Math.round(item.confidence * 100)}% match
          </span>
        )}
        {isMissing && item.importance && (
          <span
            style={chipStyle}
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide"
          >
            {String(item.importance).toUpperCase()} PRIORITY
          </span>
        )}
      </div>

      <p className="mt-2.5 text-sm font-bold leading-snug">
        {item.text || `${formatTopic(item.topic)} — To be confirmed`}
      </p>

      {!isMissing && item.quote && (
        <div
          style={chipStyle}
          className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
        >
          <Quote className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="break-words">“{item.quote}”</span>
        </div>
      )}

      {item.reason && (
        <p className="mt-2 text-xs leading-relaxed opacity-95">{item.reason}</p>
      )}
    </Wrapper>
  );
}

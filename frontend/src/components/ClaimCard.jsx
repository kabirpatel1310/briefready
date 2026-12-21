import { Ban, CheckCircle2, HelpCircle, MinusCircle, Quote } from "lucide-react";

const STYLE_MAP = {
  confirmed: {
    label: "Confirmed",
    Icon: CheckCircle2,
    card: "border-teal-200 bg-teal-50/40 hover:border-teal-300",
    badge: "bg-teal-100 text-teal-800",
    iconColor: "text-teal-700",
  },
  unclear: {
    label: "Unclear",
    Icon: HelpCircle,
    card: "border-amber-200 bg-amber-50/45 hover:border-amber-300",
    badge: "bg-amber-100 text-amber-900",
    iconColor: "text-amber-700",
  },
  missing: {
    label: "Missing",
    Icon: MinusCircle,
    card: "border-rose-200 bg-rose-50/40 hover:border-rose-300",
    badge: "bg-rose-100 text-rose-800",
    iconColor: "text-rose-700",
  },
  excluded: {
    label: "Excluded",
    Icon: Ban,
    card: "border-slate-300 bg-slate-100/70 hover:border-slate-400",
    badge: "bg-slate-200 text-slate-800",
    iconColor: "text-slate-700",
  },
};

export default function ClaimCard({
  item,
  status,
  isFocused,
  cardRef,
  onSelect,
}) {
  const meta = STYLE_MAP[status] || STYLE_MAP.unclear;
  const { Icon } = meta;
  const clickable = typeof onSelect === "function" && Boolean(item.quote);

  const Wrapper = clickable ? "button" : "div";

  return (
    <Wrapper
      ref={cardRef}
      type={clickable ? "button" : undefined}
      onClick={clickable ? () => onSelect(item) : undefined}
      className={`w-full rounded-xl border p-3.5 text-left transition-all duration-200 ${meta.card} ${
        clickable ? "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600" : ""
      } ${isFocused ? "ring-2 ring-blue-600 ring-offset-2 animate-pulse-ring" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badge}`}
          >
            <Icon className={`h-3.5 w-3.5 ${meta.iconColor}`} aria-hidden="true" />
            <span>{meta.label}</span>
          </span>
          <span className="rounded-md bg-white/80 px-2 py-0.5 text-xs font-semibold capitalize text-slate-700 border border-slate-200/80">
            {String(item.topic || "").replace(/_/g, " ")}
          </span>
        </div>

        {typeof item.confidence === "number" && (
          <span className="text-[11px] font-medium text-slate-400">
            {Math.round(item.confidence * 100)}% match
          </span>
        )}
        {item.importance && (
          <span className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">
            {item.importance} priority
          </span>
        )}
      </div>

      <p className="mt-2 text-sm font-semibold text-slate-900">
        {item.text || `${String(item.topic || "").replace(/_/g, " ")} — To be confirmed`}
      </p>

      {item.quote && (
        <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
          <Quote className="h-3 w-3 shrink-0 text-blue-600" aria-hidden="true" />
          <span>“{item.quote}”</span>
        </div>
      )}

      {item.reason && (
        <p className="mt-1.5 text-xs text-slate-600">{item.reason}</p>
      )}
    </Wrapper>
  );
}

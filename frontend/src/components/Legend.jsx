import { Ban, CheckCircle2, HelpCircle, MinusCircle, Sparkles } from "lucide-react";

const STATUS_ITEMS = [
  {
    key: "confirmed",
    label: "Confirmed",
    Icon: CheckCircle2,
    classes: "bg-teal-50 text-teal-800 border-teal-200",
    dot: "bg-teal-600",
  },
  {
    key: "unclear",
    label: "Unclear",
    Icon: HelpCircle,
    classes: "bg-amber-50 text-amber-900 border-amber-200",
    dot: "bg-amber-600",
  },
  {
    key: "missing",
    label: "Missing",
    Icon: MinusCircle,
    classes: "bg-rose-50 text-rose-800 border-rose-200",
    dot: "bg-rose-600",
  },
  {
    key: "excluded",
    label: "Excluded",
    Icon: Ban,
    classes: "bg-slate-100 text-slate-700 border-slate-300",
    dot: "bg-slate-600",
  },
];

export default function Legend({ vagueTerms = [] }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" aria-label="Evidence status legend">
        {STATUS_ITEMS.map(({ key, label, Icon, classes }) => (
          <span
            key={key}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${classes}`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </span>
        ))}
      </div>

      {vagueTerms.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/50 px-3 py-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900">
            <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            Vague terms flagged:
          </span>
          {vagueTerms.map((item, idx) => (
            <span
              key={`${item.term}-${item.start}-${idx}`}
              title={item.ask}
              className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-xs font-medium text-amber-900 shadow-2xs"
            >
              “{item.term}”
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

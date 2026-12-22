import { Sparkles } from "lucide-react";

export default function Legend({ vagueTerms = [] }) {
  if (!Array.isArray(vagueTerms) || vagueTerms.length === 0) {
    return null;
  }

  return (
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
  );
}

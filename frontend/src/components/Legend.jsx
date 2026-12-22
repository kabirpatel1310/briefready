import { Sparkles } from "lucide-react";

export default function Legend({ vagueTerms = [] }) {
  if (!Array.isArray(vagueTerms) || vagueTerms.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-[16px] border border-[#FCD34D]/80 bg-[#FFFBEB]/75 px-3.5 py-2.5">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
        <Sparkles className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
        Vague terms flagged:
      </span>
      {vagueTerms.map((item, idx) => (
        <span
          key={`${item.term}-${item.start}-${idx}`}
          title={item.ask}
          className="inline-flex items-center rounded-full border border-[#FCD34D] bg-white px-2.5 py-0.5 text-xs font-medium text-[#92400E] shadow-2xs"
        >
          &ldquo;{item.term}&rdquo;
        </span>
      ))}
    </div>
  );
}

export default function QuestionList({ questions }) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="questions-heading"
      className="animate-fade-slide-up rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_8px_36px_rgba(15,23,42,0.05)] sm:p-7 print-only-container"
    >
      <div className="border-b border-slate-100 pb-4">
        <span className="no-print rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700">
          03 / Clarification Questions
        </span>
        <h2
          id="questions-heading"
          className="mt-2 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl"
        >
          Client clarification questions
        </h2>
        <p className="no-print mt-1 text-xs text-slate-500">
          Open questions returned by the analysis, in priority order.
        </p>
      </div>

      <ol className="mt-5 space-y-3">
        {questions.map((q, idx) => (
          <li
            key={q.id || `q-${idx}`}
            className="print-break-inside-avoid rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
                  P{typeof q.priority === "number" ? q.priority : idx + 1}
                </span>
                {q.topic && (
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold capitalize text-slate-700">
                    {String(q.topic).replace(/_/g, " ")}
                  </span>
                )}
              </div>

              <p className="text-sm font-semibold text-slate-900">{q.text}</p>

              {q.why && (
                <p className="text-xs text-slate-600">
                  <strong className="text-slate-700">Why:</strong> {q.why}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardCopy,
  GitBranch,
  Plus,
  Trash2,
} from "lucide-react";

export default function QuestionList({
  questions,
  approved,
  resolvedTopics,
  onUpdateQuestion,
  onDeleteQuestion,
  onMoveQuestion,
  onAddQuestion,
}) {
  const [newQuestionText, setNewQuestionText] = useState("");
  const [copied, setCopied] = useState(false);

  async function handleCopyQuestions() {
    if (!approved) return;
    const text = questions
      .map((q, idx) => `${idx + 1}. [P${q.priority}] ${q.text}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  }

  function handleAdd(e) {
    e.preventDefault();
    if (!newQuestionText.trim()) return;
    onAddQuestion(newQuestionText.trim());
    setNewQuestionText("");
  }

  return (
    <section
      aria-labelledby="questions-heading"
      className="animate-fade-slide-up rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_8px_36px_rgba(15,23,42,0.05)] sm:p-7 print-only-container"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="no-print rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700">
            03 / Dependency-Ranked Questions
          </span>
          <h2 id="questions-heading" className="mt-2 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
            Client clarification questions
          </h2>
          <p className="no-print mt-1 text-xs text-slate-500">
            Ordered by how many downstream scope decisions each answer unblocks.
          </p>
        </div>

        <button
          type="button"
          disabled={!approved || questions.length === 0}
          onClick={handleCopyQuestions}
          className="no-print inline-flex items-center gap-1.5 self-start rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:self-auto"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy questions</span>
            </>
          )}
        </button>
      </div>

      <ol className="mt-5 space-y-3">
        {questions.map((q, idx) => {
          const isResolved = resolvedTopics.has(q.topic);
          return (
            <li
              key={q.id}
              className={`print-break-inside-avoid rounded-xl border p-3.5 transition ${
                isResolved
                  ? "border-teal-200 bg-teal-50/35 opacity-80"
                  : "border-slate-200 bg-slate-50/50 hover:border-blue-200"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
                      P{idx + 1}
                    </span>
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold capitalize text-slate-700">
                      {String(q.topic || "").replace(/_/g, " ")}
                    </span>
                    {isResolved && (
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                        Answered in reply
                      </span>
                    )}
                    {q.scope_impact && (
                      <span className="text-[11px] font-medium text-slate-500">
                        {q.scope_impact}
                      </span>
                    )}
                  </div>

                  <label htmlFor={`q-input-${q.id}`} className="sr-only">
                    Question {idx + 1}
                  </label>
                  <input
                    id={`q-input-${q.id}`}
                    type="text"
                    value={q.text}
                    onChange={(e) => onUpdateQuestion(idx, e.target.value)}
                    className={`w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 ${
                      isResolved ? "line-through text-slate-500" : ""
                    }`}
                  />

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span>
                      <strong className="text-slate-700">Why:</strong> {q.why}
                    </span>
                    {Array.isArray(q.blocks) && q.blocks.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-blue-700">
                        <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Unblocks: {q.blocks.join(", ")}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="no-print flex items-center gap-1 self-end sm:self-start">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveQuestion(idx, -1)}
                    aria-label={`Move question ${idx + 1} up`}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === questions.length - 1}
                    onClick={() => onMoveQuestion(idx, 1)}
                    aria-label={`Move question ${idx + 1} down`}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(idx)}
                    aria-label={`Delete question ${idx + 1}`}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <form onSubmit={handleAdd} className="no-print mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="add-question-input" className="sr-only">
          Add a custom question
        </label>
        <input
          id="add-question-input"
          type="text"
          value={newQuestionText}
          onChange={(e) => setNewQuestionText(e.target.value)}
          placeholder="Add another client question..."
          className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15"
        />
        <button
          type="submit"
          disabled={!newQuestionText.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add question</span>
        </button>
      </form>
    </section>
  );
}

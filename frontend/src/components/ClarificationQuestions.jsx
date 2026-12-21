import { useRef } from "react";
import { HelpCircle } from "lucide-react";
import { getQuestionConfig } from "../data/questionOptions";
import {
  buildCombinedText,
  getQuestionKey,
  getSelectedArray,
  isQuestionAnswered,
  MAX_COMBINED_CHARS,
} from "../utils/clarifications";
import ClarificationFooter from "./ClarificationFooter";

const NEAR_LIMIT_CHARS = 4500;

export default function ClarificationQuestions({
  originalText,
  questions,
  answers,
  loading,
  error,
  onChangeAnswer,
  onUpdateAnalysis,
  onSkip,
}) {
  const sectionRef = useRef(null);
  const combinedText = buildCombinedText(originalText, questions, answers);
  const combinedLength = combinedText.length;
  const nearLimit = combinedLength > NEAR_LIMIT_CHARS;
  const overLimit = combinedLength > MAX_COMBINED_CHARS;

  const answeredCount = questions.reduce(
    (count, q, idx) => (isQuestionAnswered(q, idx, answers) ? count + 1 : count),
    0
  );
  const canUpdate = answeredCount >= 1 && !loading;

  function handleSelectRadio(questionKey, label) {
    onChangeAnswer(questionKey, [label]);
  }

  function handleToggleCheckbox(questionKey, options, toggledOption) {
    const current = getSelectedArray(answers, questionKey);
    const alreadyChecked = current.includes(toggledOption.label);

    if (toggledOption.exclusive) {
      if (alreadyChecked) {
        onChangeAnswer(questionKey, []);
      } else {
        onChangeAnswer(questionKey, [toggledOption.label]);
      }
      return;
    }

    // Normal option: remove any selected exclusive option, toggle this normal option
    const withoutExclusives = current.filter((label) => {
      const meta = options.find((o) => o.label === label);
      return !meta?.exclusive;
    });

    if (alreadyChecked) {
      onChangeAnswer(
        questionKey,
        withoutExclusives.filter((label) => label !== toggledOption.label)
      );
    } else {
      onChangeAnswer(questionKey, [...withoutExclusives, toggledOption.label]);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!canUpdate) return;
    onUpdateAnalysis();
  }

  return (
    <section
      ref={sectionRef}
      id="clarification-questions-section"
      aria-labelledby="clarification-questions-heading"
      className="no-print animate-fade-slide-up mx-auto max-w-6xl scroll-mt-[72px] px-4 py-6 sm:px-6"
    >
      <div className="rounded-2xl border border-slate-200/90 bg-white shadow-[0_8px_36px_rgba(15,23,42,0.05)]">
        <div className="border-b border-slate-100 p-5 pb-4 sm:p-7 sm:pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700">
              Step B / Clarify before reviewing
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {questions.length} {questions.length === 1 ? "question" : "questions"} to clarify
            </span>
          </div>
          <h2
            id="clarification-questions-heading"
            tabIndex={-1}
            className="mt-2 flex items-center gap-2 text-xl font-bold tracking-tight text-slate-950 focus:outline-none sm:text-2xl"
          >
            <HelpCircle className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
            <span>Clarification questions</span>
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
            Pick the options that match the client&apos;s request, or skip to the review.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Question list with bottom padding so the last question clears the sticky footer */}
          <div className="space-y-4 p-5 pb-6 sm:p-7 sm:pb-8">
            {questions.map((q, idx) => {
              const key = getQuestionKey(q, idx);
              const selectedList = getSelectedArray(answers, key);
              const priorityLabel = `P${typeof q.priority === "number" ? q.priority : idx + 1}`;
              const { multi, options } = getQuestionConfig(q.topic);
              const groupName = `clarification-group-${key}`;

              const selectedExclusive = multi
                ? options.find((o) => o.exclusive && selectedList.includes(o.label))
                : null;
              const hasNormalSelected =
                multi &&
                options.some((o) => !o.exclusive && selectedList.includes(o.label));

              return (
                <fieldset
                  key={key}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition focus-within:border-blue-300 focus-within:bg-white"
                >
                  <legend className="float-left w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
                        {priorityLabel}
                      </span>
                      {q.topic && (
                        <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold capitalize text-slate-700">
                          {String(q.topic).replace(/_/g, " ")}
                        </span>
                      )}
                    </div>
                    <span className="mt-2 block text-sm font-semibold text-slate-950 sm:text-[15px]">
                      {q.text}
                    </span>
                  </legend>

                  <div className="clear-both">
                    {q.why && (
                      <p className="mt-1 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">Why:</span> {q.why}
                      </p>
                    )}

                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {multi ? "Select all that apply." : "Pick one."}
                    </p>

                    {selectedExclusive && (
                      <p className="mt-2 text-xs font-semibold text-slate-600">
                        Unselect &ldquo;{selectedExclusive.label}&rdquo; to choose other options.
                      </p>
                    )}

                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {options.map((opt, optIdx) => {
                        const inputId = `${groupName}-opt-${optIdx}`;
                        const checked = selectedList.includes(opt.label);
                        const disabled = multi
                          ? (Boolean(selectedExclusive) &&
                              selectedExclusive.label !== opt.label) ||
                            (hasNormalSelected && opt.exclusive)
                          : false;

                        return (
                          <label
                            key={opt.label}
                            htmlFor={inputId}
                            className={`flex min-h-[44px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-600 ${
                              disabled
                                ? "cursor-not-allowed border-slate-200 bg-slate-100/70 text-slate-400 opacity-60"
                                : checked
                                  ? opt.skip
                                    ? "cursor-pointer border-slate-500 bg-slate-200/70 text-slate-900"
                                    : "cursor-pointer border-blue-600 bg-blue-50 text-blue-950 shadow-2xs"
                                  : opt.skip
                                    ? "cursor-pointer border-dashed border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50"
                                    : opt.exclusive
                                      ? "cursor-pointer border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50"
                                      : "cursor-pointer border-slate-200 bg-white text-slate-900 hover:border-blue-300 hover:bg-blue-50/40"
                            }`}
                          >
                            <input
                              id={inputId}
                              type={multi ? "checkbox" : "radio"}
                              name={groupName}
                              value={opt.label}
                              checked={checked}
                              disabled={disabled}
                              onChange={() =>
                                multi
                                  ? handleToggleCheckbox(key, options, opt)
                                  : handleSelectRadio(key, opt.label)
                              }
                              className={`h-4 w-4 shrink-0 accent-blue-600 disabled:cursor-not-allowed ${
                                multi ? "rounded" : ""
                              }`}
                            />
                            <span className="leading-snug">{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </fieldset>
              );
            })}
          </div>

          <ClarificationFooter
            answeredCount={answeredCount}
            totalCount={questions.length}
            loading={loading}
            nearLimit={nearLimit}
            overLimit={overLimit}
            error={error}
            onSkip={onSkip}
          />
        </form>
      </div>
    </section>
  );
}

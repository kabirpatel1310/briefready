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
      className="no-print animate-fade-slide-up mx-auto max-w-5xl scroll-mt-[94px] px-4 py-6 sm:px-6"
    >
      {/* Blue gradient heading banner */}
      <div className="stitch-blue-banner rounded-[24px] p-6 text-white shadow-[0_14px_38px_rgba(4,57,94,0.18)] sm:p-8">
        <div
          aria-hidden="true"
          className="stitch-orb-a pointer-events-none absolute -left-12 -top-12 h-64 w-64 rounded-full bg-[#60A5FA]/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="stitch-orb-b pointer-events-none absolute -bottom-16 right-8 h-72 w-72 rounded-full bg-[#3B82F6]/35 blur-3xl"
        />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/25 bg-white/15 px-3 py-0.5 text-xs font-semibold text-white backdrop-blur-xs">
              Step B / Clarify before reviewing
            </span>
            <span className="rounded-full border border-white/25 bg-white/15 px-3 py-0.5 text-xs font-semibold text-white backdrop-blur-xs">
              {questions.length} {questions.length === 1 ? "question" : "questions"} to clarify
            </span>
          </div>
          <h2
            id="clarification-questions-heading"
            tabIndex={-1}
            className="mt-3.5 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-white focus:outline-none sm:text-3xl"
          >
            <HelpCircle className="h-6 w-6 shrink-0 text-white/95 sm:h-7 sm:w-7" aria-hidden="true" />
            <span>Clarification questions</span>
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-white/90 sm:text-sm">
            Pick the options that match the client&apos;s request, or skip to the review.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6">
        {/* Question cards with coloured gradient header band + crisp white answer grid */}
        <div className="space-y-6 pb-8">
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
                className="overflow-hidden rounded-[24px] border border-[#C3C6D7]/60 bg-white shadow-md transition-shadow focus-within:shadow-lg"
              >
                {/* Coloured Header Band */}
                <legend className="float-left w-full p-0">
                  <div className="relative overflow-hidden bg-gradient-to-r from-[#04395E] via-[#075985] to-[#2563EB] px-5 py-4 text-white sm:px-6 sm:py-5">
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute h-36 w-36 rounded-full blur-2xl ${
                        idx % 2 === 0
                          ? "stitch-orb-a -right-8 -top-8 bg-[#60A5FA]/30"
                          : "stitch-orb-b -bottom-8 -left-8 bg-[#3B82F6]/30"
                      }`}
                    />
                    <div className="relative z-10 flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-[#2563EB]">
                          {priorityLabel}
                        </span>
                        {q.topic && (
                          <span className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-semibold capitalize text-white">
                            {String(q.topic).replace(/_/g, " ")}
                          </span>
                        )}
                      </div>
                      <span className="pt-1 text-base font-bold leading-snug text-white sm:text-[18px]">
                        {q.text}
                      </span>
                      <span className="text-xs leading-relaxed text-white/85 sm:text-[13px]">
                        {q.why && (
                          <>
                            <span className="font-semibold text-white">Why:</span> {q.why}{" "}
                          </>
                        )}
                        {multi ? "Select all that apply." : "Pick one."}
                      </span>
                    </div>
                  </div>
                </legend>

                {/* Crisp White Answer Options Section */}
                <div className="clear-both bg-white p-4 sm:p-6">
                  {selectedExclusive && (
                    <p className="mb-3 text-xs font-semibold text-[#2563EB]">
                      Unselect &ldquo;{selectedExclusive.label}&rdquo; to choose other options.
                    </p>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3">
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
                          className={`flex min-h-[48px] items-center gap-3 rounded-[14px] px-4 py-3 text-sm transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#2563EB] ${
                            disabled
                              ? "cursor-not-allowed border border-[#C3C6D7]/50 bg-[#F3F3FE]/60 text-slate-400 opacity-55"
                              : checked
                                ? opt.skip
                                  ? "cursor-pointer border-2 border-slate-500 bg-slate-100 font-semibold text-[#191B23]"
                                  : "cursor-pointer border-2 border-[#2563EB] bg-[#F3F3FE] font-semibold text-[#191B23]"
                                : opt.skip
                                  ? "cursor-pointer border border-dashed border-[#C3C6D7] bg-[#F7F9FC] font-medium text-[#434655] hover:border-[#2563EB]"
                                  : "cursor-pointer border border-[#C3C6D7] bg-[#F7F9FC] font-medium text-[#191B23] hover:border-[#2563EB]"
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
                            className={`h-4 w-4 shrink-0 accent-[#2563EB] disabled:cursor-not-allowed ${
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
    </section>
  );
}

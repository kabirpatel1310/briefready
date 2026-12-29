import { useState } from "react";
import { Check, ChevronDown, ChevronUp, LayoutTemplate, Plus, Sparkles, X } from "lucide-react";
import {
  PROJECT_TEMPLATES,
  filterTemplateGroupsByCoverage,
  toggleSelectedPrompt,
} from "../data/projectTemplates.js";

/**
 * Optional project-type template discovery checklist.
 * Selecting prompts adds them ONLY to a local non-submitted checklist — never to the request
 * composer or analyzer payload — and keeps coverage/exclusion filtering intact.
 */
export default function TemplatePickerPanel({ onInsertText, analysis = null, openQuestions = [] }) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(PROJECT_TEMPLATES[0].id);
  const [selectedPrompts, setSelectedPrompts] = useState([]);

  const active = PROJECT_TEMPLATES.find((t) => t.id === selectedId) || PROJECT_TEMPLATES[0];
  const visibleGroups = filterTemplateGroupsByCoverage(active, analysis, openQuestions);

  function handleTogglePrompt(prompt) {
    setSelectedPrompts((prev) => toggleSelectedPrompt(prev, prompt));
  }

  function handleClearSelected() {
    setSelectedPrompts([]);
  }

  function handleUseStarter() {
    if (!onInsertText) return;
    onInsertText(active.sampleStarter, "replace");
  }

  return (
    <div className="mt-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#0F172A] transition hover:bg-slate-100/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0876ed] rounded-2xl"
      >
        <span className="inline-flex items-center gap-2">
          <LayoutTemplate className="h-3.5 w-3.5 text-[#0876ed]" aria-hidden="true" />
          <span>Optional project templates &amp; discovery checklist</span>
          <span className="hidden rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#64748B] border border-[#E2E8F0] sm:inline">
            {selectedPrompts.length > 0 ? `${selectedPrompts.length} selected` : "7 categories"}
          </span>
        </span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="border-t border-[#E2E8F0] px-3.5 py-3.5">
          <p className="text-[11px] leading-relaxed text-[#475569]">
            Select optional questions to keep in your local discovery checklist. Selected prompts are{" "}
            <strong>never submitted to the analyzer</strong> and do not confirm or exclude scope.
          </p>

          <div className="mt-2.5 flex flex-wrap gap-1.5" role="tablist" aria-label="Project type templates">
            {PROJECT_TEMPLATES.map((tpl) => {
              const isSelected = tpl.id === active.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedId(tpl.id)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] ${
                    isSelected
                      ? "border-[#0876ed] bg-[#0876ed] text-white shadow-xs"
                      : "border-[#E2E8F0] bg-white text-[#334155] hover:border-[#0876ed]/40 hover:text-[#0876ed]"
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-white p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[#0F172A]">{active.label} template</h3>
                <p className="mt-0.5 text-[11px] text-[#64748B]">{active.summary}</p>
              </div>
              <button
                type="button"
                onClick={handleUseStarter}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] transition hover:bg-[#DBEAFE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Use starter prompt</span>
              </button>
            </div>

            {visibleGroups.length > 0 ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {visibleGroups.map((group) => (
                  <div key={group.title} className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                      {group.title}
                    </p>
                    <ul className="space-y-1.5">
                      {group.prompts.map((prompt) => {
                        const isChecked = selectedPrompts.includes(prompt);
                        return (
                          <li key={prompt}>
                            <button
                              type="button"
                              aria-pressed={isChecked}
                              onClick={() => handleTogglePrompt(prompt)}
                              className={`group flex w-full cursor-pointer items-start gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] leading-snug transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0876ed] ${
                                isChecked
                                  ? "border-[#0876ed] bg-[#EFF6FF] font-semibold text-[#1E3A8A]"
                                  : "border-transparent bg-[#F8FAFC] text-[#334155] hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1E3A8A]"
                              }`}
                            >
                              {isChecked ? (
                                <Check
                                  className="mt-0.5 h-3 w-3 shrink-0 text-[#0876ed]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Plus
                                  className="mt-0.5 h-3 w-3 shrink-0 text-[#64748B] group-hover:text-[#0876ed]"
                                  aria-hidden="true"
                                />
                              )}
                              <span>
                                {isChecked ? "Selected · " : ""}
                                {prompt}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569]">
                All prompts in this template are already covered, excluded, or asked in your active questions.
              </p>
            )}
          </div>

          {selectedPrompts.length > 0 && (
            <div
              role="region"
              aria-label="Discovery checklist"
              className="mt-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-[#1E3A8A]">
                  Discovery checklist ({selectedPrompts.length}) — not submitted to analyzer
                </p>
                <button
                  type="button"
                  onClick={handleClearSelected}
                  className="cursor-pointer rounded-full border border-[#93C5FD] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                >
                  Clear selected questions
                </button>
              </div>
              <ul className="mt-2 space-y-1">
                {selectedPrompts.map((prompt) => (
                  <li
                    key={prompt}
                    className="flex items-start justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-[#1E293B]"
                  >
                    <span>{prompt}</span>
                    <button
                      type="button"
                      onClick={() => handleTogglePrompt(prompt)}
                      aria-label={`Remove ${prompt}`}
                      className="shrink-0 cursor-pointer text-[#64748B] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#0876ed]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

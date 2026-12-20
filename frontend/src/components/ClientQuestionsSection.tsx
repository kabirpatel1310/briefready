import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Info,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { humanizeTopic } from '../api/briefreadyApi';
import type { ClientQuestion, QuestionPriority, TopicType } from '../types/brief';

interface ClientQuestionsSectionProps {
  questions: ClientQuestion[];
  answeredTopics?: Set<string>;
  reduceMotion?: boolean;
  onCopyQuestions: () => void;
  onQuestionsChange?: (next: ClientQuestion[]) => void;
}

const PRIORITY_STYLE: Record<
  QuestionPriority,
  {
    badge: string;
    label: string;
    cardBorder: string;
    topicText: string;
    Icon: typeof AlertCircle;
  }
> = {
  P1: {
    badge: 'bg-missing-container text-on-missing-container border-missing/40',
    label: 'P1 · CRITICAL',
    cardBorder: 'border-missing/45',
    topicText: 'text-missing',
    Icon: AlertCircle,
  },
  P2: {
    badge: 'bg-unclear-container text-on-unclear-container border-unclear/40',
    label: 'P2 · REFINEMENT',
    cardBorder: 'border-unclear/40',
    topicText: 'text-unclear',
    Icon: AlertTriangle,
  },
  P3: {
    badge: 'bg-surface-container-high text-on-surface border-outline',
    label: 'P3 · DETAIL',
    cardBorder: 'border-outline',
    topicText: 'text-on-surface-variant',
    Icon: Info,
  },
};

export function ClientQuestionsSection({
  questions,
  answeredTopics,
  reduceMotion = false,
  onCopyQuestions,
  onQuestionsChange,
}: ClientQuestionsSectionProps) {
  const osReducedMotion = useReducedMotion();
  const prefersReducedMotion = reduceMotion || Boolean(osReducedMotion);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionPriority, setNewQuestionPriority] = useState<QuestionPriority>('P2');

  const canModify = Boolean(onQuestionsChange);

  const startEdit = (q: ClientQuestion) => {
    setEditingId(q.id);
    setEditText(q.text);
  };

  const saveEdit = (id: string) => {
    const trimmed = editText.trim();
    if (!trimmed || !onQuestionsChange) return;
    onQuestionsChange(questions.map((q) => (q.id === id ? { ...q, text: trimmed } : q)));
    setEditingId(null);
    setEditText('');
  };

  const deleteQuestion = (id: string) => {
    if (!onQuestionsChange) return;
    onQuestionsChange(questions.filter((q) => q.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setEditText('');
    }
  };

  const moveQuestion = (index: number, delta: -1 | 1) => {
    if (!onQuestionsChange) return;
    const target = index + delta;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onQuestionsChange(next);
  };

  const addQuestion = () => {
    const trimmed = newQuestionText.trim();
    if (!trimmed || !onQuestionsChange) return;
    const added: ClientQuestion = {
      id: `custom-q-${Date.now()}`,
      topic: 'goal' as TopicType,
      priority: newQuestionPriority,
      text: trimmed,
      why: '',
      blocks: [],
      scope_impact: '',
    };
    onQuestionsChange([...questions, added]);
    setNewQuestionText('');
  };

  return (
    <section
      id="client-questions"
      aria-labelledby="questions-heading"
      className="border-t border-outline pt-10 pb-8 flex flex-col gap-gutter-lg scroll-mt-24"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div>
          <span className="font-mono text-mono-sm font-bold text-secondary uppercase">
            04 · Client Clarification
          </span>
          <h2
            id="questions-heading"
            className="font-headline text-headline-lg-mobile md:text-headline-md font-bold text-on-surface mt-1"
          >
            Prioritized Client Questions
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-1">
            Resolve P1 blockers first before locking timeline or pricing.
          </p>
        </div>

        <button
          type="button"
          disabled={questions.length === 0}
          onClick={onCopyQuestions}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-surface-container-high text-on-surface border border-outline hover:border-primary/70 disabled:opacity-40 font-label text-label-lg font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary self-start sm:self-auto"
        >
          <Send className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Copy Questions</span>
        </button>
      </div>

      {questions.length === 0 ? (
        <div className="glass-panel border border-dashed border-outline rounded-md p-6">
          <p className="font-body text-body-md text-on-surface-variant">
            No follow-up questions generated for this request.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {questions.map((q, index) => {
            const style = PRIORITY_STYLE[q.priority] ?? PRIORITY_STYLE.P3;
            const PriorityIcon = style.Icon;
            const answered = answeredTopics?.has(q.topic) ?? false;
            const blocks = Array.isArray(q.blocks) ? q.blocks.filter(Boolean) : [];
            const scopeImpact = typeof q.scope_impact === 'string' ? q.scope_impact.trim() : '';
            const isEditing = editingId === q.id;

            return (
              <motion.article
                key={q.id}
                layout={prefersReducedMotion ? false : 'position'}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  layout: { type: 'spring', stiffness: 400, damping: 35 },
                  duration: prefersReducedMotion ? 0 : 0.25,
                  delay: prefersReducedMotion ? 0 : Math.min(index * 0.04, 0.32),
                  ease: [0.16, 1, 0.3, 1],
                }}
                data-question-id={q.id}
                data-priority={q.priority}
                className={`glass-panel rounded-md p-5 flex flex-col gap-2 border ${
                  answered ? 'border-confirmed/40' : style.cardBorder
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono text-mono-sm font-bold px-2 py-0.5 rounded-sm border ${style.badge}`}
                    >
                      <PriorityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{style.label}</span>
                    </span>
                    {answered && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-confirmed-container text-on-confirmed-container border border-confirmed/40 font-label text-label-sm font-semibold uppercase">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Answered</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`font-label text-label-sm font-semibold uppercase ${style.topicText}`}
                    >
                      {humanizeTopic(q.topic)}
                    </span>

                    {canModify && !isEditing && (
                      <div className="flex items-center gap-1 pl-2 border-l border-outline-variant">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveQuestion(index, -1)}
                          aria-label={`Move question ${index + 1} up`}
                          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-8 md:min-h-8 p-1 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <ArrowUp className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={index === questions.length - 1}
                          onClick={() => moveQuestion(index, 1)}
                          aria-label={`Move question ${index + 1} down`}
                          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-8 md:min-h-8 p-1 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <ArrowDown className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(q)}
                          aria-label={`Edit question ${index + 1}`}
                          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-8 md:min-h-8 p-1 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Pencil className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteQuestion(q.id)}
                          aria-label={`Delete question ${index + 1}`}
                          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-8 md:min-h-8 p-1 rounded-sm text-on-surface-variant hover:text-missing hover:bg-missing-container/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-missing"
                        >
                          <Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="flex flex-col gap-1.5 pt-1">
                    <label
                      htmlFor={`edit-question-${q.id}`}
                      className="font-label text-[11px] font-semibold text-on-surface-variant uppercase"
                    >
                      Edit question text {index + 1}
                    </label>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        id={`edit-question-${q.id}`}
                        type="text"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveEdit(q.id);
                          }
                        }}
                        className="flex-1 min-w-0 rounded-sm bg-surface border border-primary/60 px-3 py-2 font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                      />
                      <button
                        type="button"
                        disabled={!editText.trim()}
                        onClick={() => saveEdit(q.id)}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-sm bg-primary text-on-primary font-label text-label-md font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-sm bg-surface-container-high border border-outline text-on-surface font-label text-label-md font-semibold cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <h3
                    className={`font-title text-title-lg font-semibold ${
                      prefersReducedMotion ? '' : 'transition-colors duration-300'
                    } ${answered ? 'line-through text-on-surface-variant' : 'text-on-surface'}`}
                  >
                    {q.text}
                  </h3>
                )}

                {q.why && (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Why: {q.why}
                  </p>
                )}

                {(blocks.length > 0 || scopeImpact) && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 font-mono text-mono-sm text-on-surface-variant">
                    {blocks.length > 0 && (
                      <span>Unblocks: {blocks.map(humanizeTopic).join(', ')}</span>
                    )}
                    {scopeImpact && <span>{scopeImpact}</span>}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      {canModify && (
        <div className="flex flex-col sm:flex-row sm:items-end gap-2 pt-2">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[11px] font-semibold text-on-surface-variant uppercase">
              Priority
            </span>
            <select
              aria-label="New question priority"
              value={newQuestionPriority}
              onChange={(e) => setNewQuestionPriority(e.target.value as QuestionPriority)}
              className="rounded-sm bg-surface border border-outline px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/50"
            >
              <option value="P1">P1</option>
              <option value="P2">P2</option>
              <option value="P3">P3</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 flex-1 min-w-0">
            <span className="font-label text-[11px] font-semibold text-on-surface-variant uppercase">
              Add a follow-up question
            </span>
            <input
              type="text"
              value={newQuestionText}
              onChange={(e) => setNewQuestionText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addQuestion();
                }
              }}
              placeholder="e.g. Who approves the final design?"
              className="w-full min-w-0 rounded-sm bg-surface border border-outline px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </label>
          <button
            type="button"
            disabled={!newQuestionText.trim()}
            onClick={addQuestion}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-sm bg-surface-container-high border border-outline hover:border-primary/70 text-on-surface disabled:opacity-40 font-label text-label-md font-semibold transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Question</span>
          </button>
        </div>
      )}
    </section>
  );
}

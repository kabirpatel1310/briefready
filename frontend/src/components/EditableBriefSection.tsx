import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Copy,
  FileEdit,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { humanizeTopic } from '../api/briefreadyApi';
import { ExportBar } from './ExportBar';
import type { ClientQuestion, ProjectBriefData } from '../types/brief';

interface EditableBriefSectionProps {
  brief: ProjectBriefData;
  questions: ClientQuestion[];
  checkedItems: Record<string, boolean>;
  customDeliverables: string[];
  hasEdits: boolean;
  isApproved: boolean;
  reduceMotion?: boolean;
  onChange: (nextBrief: ProjectBriefData) => void;
  onToggleCheck: (item: string) => void;
  onAddDeliverable: (label: string) => void;
  onRemoveDeliverable: (label: string) => void;
  onReset: () => void;
  onCopyBrief: () => void;
  onApprove: () => void;
  onBackToDraft: () => void;
}

export function EditableBriefSection({
  brief,
  questions,
  checkedItems,
  customDeliverables,
  hasEdits,
  isApproved,
  reduceMotion = false,
  onChange,
  onToggleCheck,
  onAddDeliverable,
  onRemoveDeliverable,
  onReset,
  onCopyBrief,
  onApprove,
  onBackToDraft,
}: EditableBriefSectionProps) {
  const osReducedMotion = useReducedMotion();
  const prefersReducedMotion = reduceMotion || Boolean(osReducedMotion);
  const [editHighlight, setEditHighlight] = useState(false);
  const [newDeliverable, setNewDeliverable] = useState('');
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const toggleEditMode = () => {
    setEditHighlight((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => titleInputRef.current?.focus());
      }
      return next;
    });
  };

  const confirmedFields = brief.fields
    .map((field, index) => ({ field, index }))
    .filter(({ field }) => field.status === 'confirmed');
  const openFields = brief.fields
    .map((field, index) => ({ field, index }))
    .filter(({ field }) => field.status !== 'confirmed');

  const updateFieldValue = (index: number, value: string) => {
    onChange({
      ...brief,
      fields: brief.fields.map((f, i) => (i === index ? { ...f, value } : f)),
    });
  };

  const addDeliverable = () => {
    const label = newDeliverable.trim();
    if (!label) return;
    onAddDeliverable(label);
    setNewDeliverable('');
  };

  const focusRing = editHighlight ? 'ring-1 ring-secondary/60' : '';
  const totalChecklistCount = brief.checklist.length + customDeliverables.length;
  const checkedCount =
    brief.checklist.filter((item) => checkedItems[item.item] ?? true).length +
    customDeliverables.filter((label) => checkedItems[label] ?? false).length;

  return (
    <section
      id="editable-brief"
      aria-labelledby="brief-heading"
      className="border-t border-outline pt-10 flex flex-col gap-gutter-lg scroll-mt-24"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-mono-sm font-bold text-primary uppercase">
              02 · Structured Document
            </span>
            {isApproved ? (
              <span
                key="badge-approved"
                role="status"
                data-testid="brief-status-badge"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-confirmed-container text-on-confirmed-container border border-confirmed/40 font-label text-label-sm font-semibold uppercase ${
                  prefersReducedMotion ? '' : 'approve-seal-pulse'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Approved</span>
              </span>
            ) : (
              <span
                key="badge-draft"
                role="status"
                data-testid="brief-status-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-unclear-container text-on-unclear-container border border-unclear/40 font-label text-label-sm font-semibold uppercase"
              >
                <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Draft</span>
              </span>
            )}
          </div>
          <h2
            id="brief-heading"
            className="font-headline text-headline-lg-mobile md:text-headline-lg font-bold text-on-surface mt-1"
          >
            Editable Project Brief
          </h2>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Only confirmed requirements populate agreed scope. Unconfirmed fields remain clearly
            flagged.
          </p>
        </div>

        <div className="print-hidden flex flex-wrap items-center gap-gutter-sm self-start sm:self-auto">
          {hasEdits && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-surface-container text-on-surface-variant border border-outline hover:text-on-surface hover:border-outline font-label text-label-md font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            aria-pressed={editHighlight}
            onClick={toggleEditMode}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] border font-label text-label-lg font-semibold transition-[color,background-color,border-color] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
              editHighlight
                ? 'bg-secondary/20 border-secondary text-on-surface'
                : 'bg-surface-container-high border-outline text-on-surface hover:border-secondary/70'
            }`}
          >
            {editHighlight ? (
              <Check className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
            ) : (
              <Pencil className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
            <span>{editHighlight ? 'Done Editing' : 'Edit'}</span>
          </button>
          <button
            type="button"
            onClick={onCopyBrief}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-surface-container-high border border-outline hover:border-primary/70 text-on-surface font-label text-label-lg font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Copy className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Copy Brief</span>
          </button>
          {isApproved ? (
            <button
              type="button"
              onClick={onBackToDraft}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-surface-container-high border border-unclear/50 text-on-surface hover:border-unclear font-label text-label-lg font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-unclear"
            >
              <FileEdit className="w-[18px] h-[18px] text-unclear" aria-hidden="true" />
              <span>Back to Draft</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onApprove}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-gradient-to-r from-primary to-tertiary text-on-primary font-label text-label-lg font-semibold transition-[opacity,transform] hover:opacity-95 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <CheckCircle2 className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Approve Brief</span>
            </button>
          )}
        </div>
      </div>

      {/* Export bar appears only after approval (unlocks with a fade) */}
      {isApproved && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <ExportBar
            brief={brief}
            questions={questions}
            checkedItems={checkedItems}
            customDeliverables={customDeliverables}
          />
        </motion.div>
      )}

      {/* Document Surface */}
      <div className="glass-panel border border-outline rounded-lg p-5 sm:p-6 md:p-8 flex flex-col gap-gutter-xl relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-primary/70 via-secondary/60 to-tertiary/60" />

        {/* Project Brief Title */}
        <div className="border-b border-outline-variant pb-6">
          <label className="flex flex-col gap-2">
            <span className="font-label text-label-md font-semibold text-on-surface-variant uppercase">
              Project Brief Title
            </span>
            <input
              ref={titleInputRef}
              type="text"
              value={brief.title}
              onChange={(e) => onChange({ ...brief, title: e.target.value })}
              className={`w-full rounded-[8px] bg-surface/85 border border-outline px-4 py-3 font-headline text-headline-sm sm:text-headline-md font-semibold text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 transition-shadow ${focusRing}`}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
          {/* Left Column: Confirmed Scope + Exclusions + Deliverables */}
          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            {/* Confirmed Scope */}
            <div className="bg-confirmed-container/40 border border-confirmed/35 rounded-md p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm font-semibold text-confirmed uppercase">
                  Confirmed Scope
                </span>
                <span className="font-mono text-mono-sm text-confirmed">VERIFIED</span>
              </div>
              {confirmedFields.length > 0 ? (
                confirmedFields.map(({ field, index }) => (
                  <label key={`${field.name}-${index}`} className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-semibold text-on-surface-variant uppercase">
                      {field.name}
                    </span>
                    <input
                      type="text"
                      value={field.value}
                      onChange={(e) => updateFieldValue(index, e.target.value)}
                      className={`w-full rounded-sm bg-surface/85 border border-confirmed/40 px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 ${focusRing}`}
                    />
                    {field.quote && (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Backed by quote: &ldquo;{field.quote}&rdquo;
                      </p>
                    )}
                  </label>
                ))
              ) : (
                <p className="font-body text-body-sm text-on-surface-variant">To be confirmed</p>
              )}
            </div>

            {/* Explicit Exclusions */}
            <div className="bg-excluded-container/50 border border-outline rounded-md p-5 flex flex-col gap-2">
              <span className="font-label text-label-sm font-semibold text-excluded uppercase">
                Explicit Exclusions
              </span>
              {brief.exclusions.length > 0 ? (
                <ul className="list-disc list-inside space-y-1 font-body text-body-sm text-on-surface">
                  {brief.exclusions.map((excl, i) => (
                    <li key={`${excl.topic}-${i}`}>
                      {excl.text}
                      {excl.quote ? ` ("${excl.quote}")` : ''}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-body text-body-sm text-on-surface-variant">
                  None stated in original request.
                </p>
              )}
            </div>

            {/* Deliverables Checklist */}
            <div className="bg-surface/65 border border-outline rounded-md p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-mono-sm font-bold text-primary uppercase">
                  03 · Deliverables Checklist
                </span>
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {checkedCount}/{totalChecklistCount}
                </span>
              </div>

              <div className="flex flex-col divide-y divide-outline-variant">
                {brief.checklist.map((item, idx) => {
                  const checked = checkedItems[item.item] ?? true;
                  return (
                    <div
                      key={`${item.item}-${idx}`}
                      className="flex items-start justify-between gap-2 py-2.5 first:pt-1"
                    >
                      <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleCheck(item.item)}
                          className="mt-1 h-4 w-4 rounded-sm bg-surface border border-outline accent-primary focus:ring-primary cursor-pointer"
                        />
                        <span className="flex flex-col min-w-0">
                          <span
                            className={`font-title text-title-md ${
                              checked ? 'text-on-surface' : 'text-on-surface-variant'
                            }`}
                          >
                            {item.item}
                          </span>
                          <span className="font-label text-[11px] font-semibold uppercase tracking-[0.04em] text-confirmed">
                            Confirmed
                          </span>
                        </span>
                      </label>
                    </div>
                  );
                })}
                {customDeliverables.map((label, idx) => {
                  const checked = checkedItems[label] ?? false;
                  return (
                    <div
                      key={`custom-${label}-${idx}`}
                      className="flex items-start justify-between gap-2 py-2.5 first:pt-1"
                    >
                      <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleCheck(label)}
                          className="mt-1 h-4 w-4 rounded-sm bg-surface border border-outline accent-primary focus:ring-primary cursor-pointer"
                        />
                        <span className="flex flex-col min-w-0">
                          <span
                            className={`font-title text-title-md ${
                              checked ? 'text-on-surface' : 'text-on-surface-variant'
                            }`}
                          >
                            {label}
                          </span>
                          <span className="font-label text-[11px] font-semibold uppercase tracking-[0.04em] text-missing">
                            To be confirmed
                          </span>
                        </span>
                      </label>
                      <button
                        type="button"
                        aria-label={`Remove deliverable ${label}`}
                        onClick={() => onRemoveDeliverable(label)}
                        className="p-1 text-on-surface-variant hover:text-missing transition-colors cursor-pointer rounded-sm"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
                {totalChecklistCount === 0 && (
                  <p className="font-body text-body-sm text-on-surface-variant py-2">
                    To be confirmed
                  </p>
                )}
              </div>

              {/* Add deliverable inline */}
              <div className="flex flex-col gap-1.5 pt-2 border-t border-outline-variant">
                <label
                  htmlFor="new-deliverable-input"
                  className="font-label text-[11px] font-semibold text-on-surface-variant uppercase"
                >
                  Add deliverable item
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="new-deliverable-input"
                    type="text"
                    value={newDeliverable}
                    onChange={(e) => setNewDeliverable(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addDeliverable();
                      }
                    }}
                    placeholder="Add deliverable (To be confirmed)"
                    className="flex-1 min-w-0 rounded-sm bg-surface border border-outline px-3 py-1.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/50"
                  />
                  <button
                    type="button"
                    onClick={addDeliverable}
                    disabled={!newDeliverable.trim()}
                    aria-label="Add deliverable"
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-sm bg-surface-container-high border border-outline hover:border-primary/70 text-on-surface disabled:opacity-40 font-label text-label-md font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Open Decisions Grid */}
          <div className="lg:col-span-7 flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-headline-sm font-semibold text-on-surface">
                Open Decisions
              </h3>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                {openFields.length} field{openFields.length === 1 ? '' : 's'}
              </span>
            </div>

            {openFields.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md items-stretch">
                {openFields.map(({ field, index }) => {
                  const isUnclear = field.status === 'unclear';
                  const isExcluded = field.status === 'excluded';
                  const displayValue =
                    field.value === 'To be confirmed' ? '' : field.value;
                  return (
                    <label
                      key={`${field.name}-${index}`}
                      className={`flex flex-col justify-between gap-2 rounded-md p-4 border ${
                        isUnclear
                          ? 'bg-unclear-container/30 border-unclear/40'
                          : isExcluded
                            ? 'bg-excluded-container/30 border-outline'
                            : 'bg-missing-container/30 border-missing/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-label text-label-md font-semibold text-on-surface">
                          {field.name}
                        </span>
                        <span
                          className={`font-label text-[11px] font-semibold uppercase tracking-[0.04em] ${
                            isUnclear
                              ? 'text-unclear'
                              : isExcluded
                                ? 'text-excluded'
                                : 'text-missing'
                          }`}
                        >
                          {isUnclear ? 'Unclear' : isExcluded ? 'Excluded' : 'To be confirmed'}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={displayValue}
                        placeholder="To be confirmed"
                        onChange={(e) => updateFieldValue(index, e.target.value)}
                        className={`w-full rounded-sm bg-surface/85 border px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 ${focusRing} ${
                          isUnclear
                            ? 'border-unclear/40 placeholder:text-unclear/85 focus:border-unclear focus:ring-unclear/40'
                            : isExcluded
                              ? 'border-outline placeholder:text-excluded/85 focus:border-excluded focus:ring-excluded/40'
                              : 'border-missing/40 placeholder:text-missing/85 focus:border-missing focus:ring-missing/40'
                        }`}
                      />
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="bg-surface/60 border border-dashed border-outline rounded-md p-6">
                <p className="font-body text-body-sm text-on-surface-variant">
                  No unresolved decision fields were flagged for this request.
                </p>
              </div>
            )}

            {brief.needs_clarification.length > 0 && (
              <div className="bg-unclear-container/25 border border-unclear/35 rounded-md p-4 flex flex-col gap-2">
                <span className="font-label text-label-sm font-semibold text-unclear uppercase">
                  Needs Clarification
                </span>
                <ul className="space-y-1 font-body text-body-sm text-on-surface-variant">
                  {brief.needs_clarification.map((item, idx) => (
                    <li key={`${item.topic}-${idx}`}>
                      <span className="font-semibold text-on-surface">
                        {humanizeTopic(item.topic)}:
                      </span>{' '}
                      {item.note}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

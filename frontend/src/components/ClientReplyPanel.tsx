import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import { humanizeTopic } from '../api/briefreadyApi';
import type {
  ChangeItem,
  ChangeResolution,
  ChangeResolutionChoice,
} from '../types/brief';

const MAX_REPLY_CHARS = 3000;
const MAX_REPLIES = 5;

export function getChangeKey(change: ChangeItem, index: number): string {
  return `${change.topic}:${change.type}:${index}`;
}

interface ClientReplyPanelProps {
  replies: string[];
  draftReply: string;
  changes: ChangeItem[];
  resolutions: Record<string, ChangeResolution>;
  isSubmitting: boolean;
  error: string | null;
  onDraftChange: (value: string) => void;
  onSubmitReply: () => void;
  onResolveChange: (
    changeKey: string,
    change: ChangeItem,
    choice: ChangeResolutionChoice,
    editedValue?: string,
  ) => void;
}

function ChangeCard({
  change,
  changeKey,
  resolution,
  onResolve,
}: {
  change: ChangeItem;
  changeKey: string;
  resolution?: ChangeResolution;
  onResolve: (
    choice: ChangeResolutionChoice,
    editedValue?: string,
  ) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(resolution?.value ?? change.new.value);

  const topicLabel = humanizeTopic(change.topic);

  const handleSaveEdit = () => {
    const trimmed = editValue.trim();
    if (!trimmed) return;
    onResolve('edited', trimmed);
    setIsEditing(false);
  };

  if (change.type === 'new_info') {
    return (
      <article className="glass-panel border border-confirmed/40 rounded-md p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-confirmed-container text-on-confirmed-container border border-confirmed/40 font-label text-label-sm font-semibold uppercase">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New information</span>
          </span>
          <span className="font-mono text-mono-sm text-confirmed uppercase">{topicLabel}</span>
        </div>
        <p className="font-title text-title-md font-semibold text-on-surface">
          {change.new.value}
        </p>
        {change.new.quote && (
          <p className="font-mono text-mono-sm text-on-surface-variant bg-surface/75 border border-outline rounded-sm px-3 py-1.5">
            Quote: &ldquo;{change.new.quote}&rdquo;
          </p>
        )}
      </article>
    );
  }

  if (change.type === 'update') {
    return (
      <article className="glass-panel border border-unclear/45 rounded-md p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-unclear-container text-on-unclear-container border border-unclear/45 font-label text-label-sm font-semibold uppercase">
            <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Updated</span>
          </span>
          <span className="font-mono text-mono-sm text-unclear uppercase">{topicLabel}</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-stretch gap-3">
          <div className="flex-1 rounded-sm bg-surface/75 border border-outline p-3 flex flex-col gap-1">
            <span className="font-mono text-[11px] font-bold text-on-surface-variant uppercase">
              Old
            </span>
            <p className="font-body text-body-md text-on-surface-variant">
              {change.old?.value ?? 'Not previously specified'}
            </p>
            {change.old?.quote && (
              <p className="font-mono text-[12px] text-on-surface-variant">
                &ldquo;{change.old.quote}&rdquo;
              </p>
            )}
          </div>

          <div className="flex items-center justify-center text-unclear shrink-0">
            <ArrowRight className="w-4 h-4 rotate-90 sm:rotate-0" aria-hidden="true" />
          </div>

          <div className="flex-1 rounded-sm bg-unclear-container/25 border border-unclear/40 p-3 flex flex-col gap-1">
            <span className="font-mono text-[11px] font-bold text-unclear uppercase">
              New
            </span>
            <p className="font-body text-body-md text-on-surface font-semibold">
              {change.new.value}
            </p>
            {change.new.quote && (
              <p className="font-mono text-[12px] text-on-surface-variant">
                &ldquo;{change.new.quote}&rdquo;
              </p>
            )}
          </div>
        </div>
      </article>
    );
  }

  // Contradiction / Conflict card
  return (
    <article
      data-change-key={changeKey}
      className="glass-panel border border-missing/50 rounded-md p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-missing-container text-on-missing-container border border-missing/45 font-label text-label-sm font-semibold uppercase">
          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Conflict</span>
        </span>
        <span className="font-mono text-mono-sm text-missing uppercase">{topicLabel}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          className={`rounded-sm border p-3.5 flex flex-col gap-1.5 ${
            resolution?.choice === 'old'
              ? 'bg-confirmed-container/30 border-confirmed/55'
              : 'bg-surface/75 border-outline'
          }`}
        >
          <span className="font-mono text-[11px] font-bold text-on-surface-variant uppercase">
            Old request
          </span>
          <p className="font-body text-body-md text-on-surface font-semibold">
            {change.old?.value ?? 'Not stated'}
          </p>
          {change.old?.quote && (
            <p className="font-mono text-[12px] text-on-surface-variant">
              Quote: &ldquo;{change.old.quote}&rdquo;
            </p>
          )}
        </div>

        <div
          className={`rounded-sm border p-3.5 flex flex-col gap-1.5 ${
            resolution?.choice === 'new'
              ? 'bg-confirmed-container/30 border-confirmed/55'
              : 'bg-missing-container/25 border-missing/40'
          }`}
        >
          <span className="font-mono text-[11px] font-bold text-missing uppercase">
            Client reply
          </span>
          <p className="font-body text-body-md text-on-surface font-semibold">
            {change.new.value}
          </p>
          {change.new.quote && (
            <p className="font-mono text-[12px] text-on-surface-variant">
              Quote: &ldquo;{change.new.quote}&rdquo;
            </p>
          )}
        </div>
      </div>

      {isEditing ? (
        <div className="flex flex-col gap-1.5 pt-1">
          <label
            htmlFor={`resolve-edit-${changeKey}`}
            className="font-label text-[11px] font-semibold text-on-surface-variant uppercase"
          >
            Edit resolved {topicLabel}
          </label>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              id={`resolve-edit-${changeKey}`}
              type="text"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              placeholder={`Enter resolved ${topicLabel}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveEdit();
                }
              }}
              className="flex-1 min-w-0 rounded-sm bg-surface border border-primary/60 px-3 py-2 font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            <button
              type="button"
              disabled={!editValue.trim()}
              onClick={handleSaveEdit}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-primary text-on-primary font-label text-label-md font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[8px] bg-surface-container-high border border-outline text-on-surface font-label text-label-md font-semibold cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onResolve('old')}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[8px] border font-label text-label-md font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              resolution?.choice === 'old'
                ? 'bg-confirmed-container text-on-confirmed-container border-confirmed/55'
                : 'bg-surface-container-high border-outline text-on-surface hover:border-primary/60'
            }`}
          >
            <span>Keep old</span>
          </button>
          <button
            type="button"
            onClick={() => onResolve('new')}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[8px] border font-label text-label-md font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              resolution?.choice === 'new'
                ? 'bg-confirmed-container text-on-confirmed-container border-confirmed/55'
                : 'bg-surface-container-high border-outline text-on-surface hover:border-primary/60'
            }`}
          >
            <span>Use new</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditValue(resolution?.value ?? change.new.value);
              setIsEditing(true);
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[8px] border font-label text-label-md font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              resolution?.choice === 'edited'
                ? 'bg-confirmed-container text-on-confirmed-container border-confirmed/55'
                : 'bg-surface-container-high border-outline text-on-surface hover:border-primary/60'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Edit</span>
          </button>
        </div>
      )}

      {resolution && (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-confirmed pt-2 border-t border-outline-variant"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Resolved by you ·{' '}
            {resolution.choice === 'old'
              ? 'Kept old'
              : resolution.choice === 'new'
                ? 'Used new'
                : 'Edited'}
            {resolution.value ? `: ${resolution.value}` : ''}
          </span>
        </p>
      )}
    </article>
  );
}

export function ClientReplyPanel({
  replies,
  draftReply,
  changes,
  resolutions,
  isSubmitting,
  error,
  onDraftChange,
  onSubmitReply,
  onResolveChange,
}: ClientReplyPanelProps) {
  const maxReached = replies.length >= MAX_REPLIES;
  const canSubmit = Boolean(draftReply.trim()) && !isSubmitting && !maxReached;

  return (
    <section
      id="client-reply"
      aria-labelledby="client-reply-heading"
      className="border-t border-outline pt-10 pb-8 flex flex-col gap-gutter-lg scroll-mt-24"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div>
          <span className="font-mono text-mono-sm font-bold text-primary uppercase">
            05 · Follow-Up Reply
          </span>
          <h2
            id="client-reply-heading"
            className="font-headline text-headline-lg-mobile md:text-headline-md font-bold text-on-surface mt-1"
          >
            Client replied?
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-1">
            Paste the client&rsquo;s follow-up to detect new info, updates, or conflicts. Kept in
            session memory only — never saved to storage.
          </p>
        </div>

        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
          {replies.length} / {MAX_REPLIES} replies
        </span>
      </div>

      {/* Submitted replies history (session only) */}
      {replies.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] font-bold text-on-surface-variant uppercase">
            Submitted replies this session
          </span>
          <ul className="space-y-2">
            {replies.map((reply, idx) => (
              <li
                key={`reply-${idx}`}
                className="bg-surface/65 border border-outline rounded-sm px-4 py-2.5 font-body text-body-sm text-on-surface whitespace-pre-wrap break-words"
              >
                <span className="font-mono text-[11px] text-primary mr-2">#{idx + 1}</span>
                {reply}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Reply composer */}
      <div className="glass-panel border border-outline rounded-lg p-5 sm:p-6 flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md font-semibold text-on-surface">
              Paste client reply
            </span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {draftReply.length} / {MAX_REPLY_CHARS}
            </span>
          </div>
          <textarea
            rows={3}
            maxLength={MAX_REPLY_CHARS}
            value={draftReply}
            disabled={isSubmitting || maxReached}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder="e.g. Actually we need it by 1 Jan, and our budget is around $5k."
            className="w-full rounded-[8px] bg-surface/85 border border-outline px-4 py-3 font-body text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 resize-y disabled:opacity-50"
          />
        </label>

        {error && (
          <div
            role="alert"
            className="rounded-sm bg-missing-container/50 border border-missing/45 px-4 py-2.5 flex items-start gap-2 font-body text-body-sm text-on-surface"
          >
            <AlertTriangle className="w-4 h-4 text-missing shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {maxReached && (
          <p className="font-body text-body-sm text-unclear">
            Maximum of {MAX_REPLIES} follow-up replies reached for this session.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span
            aria-live="polite"
            className="font-mono text-[11px] text-on-surface-variant"
          >
            {isSubmitting
              ? 'Re-running review with your client reply...'
              : 'Session-only · Conflicts are never auto-resolved'}
          </span>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={onSubmitReply}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-primary text-on-primary font-label text-label-lg font-semibold transition-opacity hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {isSubmitting ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
            ) : (
              <MessageSquarePlus className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
            <span>{isSubmitting ? 'Re-running...' : 'Re-run review'}</span>
          </button>
        </div>
      </div>

      {/* Detected Changes */}
      {(replies.length > 0 || changes.length > 0) && (
        <div className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-headline text-headline-sm font-semibold text-on-surface flex items-center gap-2">
              <span>Detected Changes</span>
              <span className="font-mono text-mono-sm text-primary tabular-nums">
                ({changes.length})
              </span>
            </h3>
          </div>

          {changes.length > 0 ? (
            <div className="flex flex-col gap-gutter-md">
              {changes.map((change, idx) => {
                const key = getChangeKey(change, idx);
                return (
                  <ChangeCard
                    key={key}
                    change={change}
                    changeKey={key}
                    resolution={resolutions[key]}
                    onResolve={(choice, editedValue) =>
                      onResolveChange(key, change, choice, editedValue)
                    }
                  />
                );
              })}
            </div>
          ) : (
            <div className="glass-panel border border-dashed border-outline rounded-md p-5">
              <p className="font-body text-body-sm text-on-surface-variant">
                No changes or contradictions were detected from this reply.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

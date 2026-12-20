import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Copy, Eye, AlertTriangle } from 'lucide-react';
import { getStatusCounts } from '../utils/completeness';
import { CompletenessCountUp } from './CompletenessCountUp';
import { SourceDocumentPanel } from './SourceDocumentPanel';
import { EvidenceReviewPanel } from './EvidenceReviewPanel';
import { EvidenceThread } from './EvidenceThread';
import { EditableBriefSection } from './EditableBriefSection';
import { ClientQuestionsSection } from './ClientQuestionsSection';
import { ClientReplyPanel } from './ClientReplyPanel';
import type {
  AnalysisResult,
  ChangeItem,
  ChangeResolution,
  ChangeResolutionChoice,
  ClientQuestion,
  ProjectBriefData,
} from '../types/brief';

type MobileTab = 'evidence' | 'brief' | 'questions';

interface AnalysisWorkspaceProps {
  analysis: AnalysisResult;
  editedBrief: ProjectBriefData;
  editedQuestions: ClientQuestion[];
  checkedItems: Record<string, boolean>;
  customDeliverables: string[];
  hasEdits: boolean;
  isBriefApproved: boolean;
  reduceMotion?: boolean;
  replies: string[];
  draftReply: string;
  resolutions: Record<string, ChangeResolution>;
  isSubmittingReply: boolean;
  replyError: string | null;
  onBriefChange: (nextBrief: ProjectBriefData) => void;
  onQuestionsChange: (nextQuestions: ClientQuestion[]) => void;
  onToggleCheck: (item: string) => void;
  onAddDeliverable: (label: string) => void;
  onRemoveDeliverable: (label: string) => void;
  onResetBrief: () => void;
  onCopyBrief: () => void;
  onCopyQuestions: () => void;
  onApproveBrief: () => void;
  onBackToDraft: () => void;
  onDraftReplyChange: (value: string) => void;
  onSubmitReply: () => void;
  onResolveChange: (
    changeKey: string,
    change: ChangeItem,
    choice: ChangeResolutionChoice,
    editedValue?: string,
  ) => void;
}

export function AnalysisWorkspace({
  analysis,
  editedBrief,
  editedQuestions,
  checkedItems,
  customDeliverables,
  hasEdits,
  isBriefApproved,
  reduceMotion = false,
  replies,
  draftReply,
  resolutions,
  isSubmittingReply,
  replyError,
  onBriefChange,
  onQuestionsChange,
  onToggleCheck,
  onAddDeliverable,
  onRemoveDeliverable,
  onResetBrief,
  onCopyBrief,
  onCopyQuestions,
  onApproveBrief,
  onBackToDraft,
  onDraftReplyChange,
  onSubmitReply,
  onResolveChange,
}: AnalysisWorkspaceProps) {
  const initialClaimId =
    analysis.claims.find((c) => c.quote && c.status === 'confirmed')?.id ??
    analysis.claims.find((c) => c.quote)?.id ??
    analysis.claims[0]?.id ??
    null;

  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(initialClaimId);
  const [hoveredClaimId, setHoveredClaimId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('evidence');
  const evidenceContainerRef = useRef<HTMLElement | null>(null);

  const activeThreadClaimId = hoveredClaimId ?? selectedClaimId;

  const counts = useMemo(
    () => getStatusCounts(analysis.claims, analysis.missing),
    [analysis.claims, analysis.missing],
  );

  const answeredTopics = useMemo(
    () => new Set<string>(analysis.changes.map((c) => c.topic)),
    [analysis.changes],
  );

  const focusedStatus = useMemo(() => {
    const matchedClaim = analysis.claims.find((c) => c.id === activeThreadClaimId);
    if (matchedClaim) return matchedClaim.status;
    const matchedMissing = analysis.missing.find((m) => m.id === activeThreadClaimId);
    if (matchedMissing) return matchedMissing.status;
    return analysis.claims[0]?.status ?? (analysis.missing.length > 0 ? 'missing' : 'confirmed');
  }, [analysis.claims, analysis.missing, activeThreadClaimId]);

  const handleSelectClaim = (claimId: string) => {
    setSelectedClaimId(claimId);
    const card = document.getElementById(`evidence-card-${claimId}`);
    if (card && typeof window !== 'undefined' && window.innerWidth < 1024) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const countSummaryParts = [
    `${counts.confirmed} Confirmed`,
    `${counts.unclear} Unclear`,
    `${counts.missing} Missing`,
    ...(counts.excluded > 0 ? [`${counts.excluded} Excluded`] : []),
  ].join(' · ');

  return (
    <>
    <motion.div
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col flex-1"
    >
      {/* WORKSPACE CONTEXT & COMPLETENESS STRIP */}
      <section className="workspace-chrome print-hidden border-b border-outline/75 bg-surface-container/65">
        <div className="max-w-[1360px] mx-auto px-gutter-md md:px-page-margin py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm sm:gap-gutter-md">
            <span className="font-mono text-mono-sm font-bold text-on-surface-variant uppercase">
              Session Analysis
            </span>
            <span className="font-title text-title-md font-semibold text-on-surface">
              {analysis.requestLabel}
            </span>

            {analysis.source === 'sample' ? (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-unclear-container text-on-unclear-container border border-unclear/45 font-label text-label-sm font-semibold uppercase"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Design Sample · Not Live API</span>
              </span>
            ) : (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-confirmed-container text-on-confirmed-container border border-confirmed/40 font-label text-label-sm font-semibold uppercase"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Live Verified</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-gutter-lg">
            {/* Completeness Count-Up + Bar */}
            <CompletenessCountUp
              stated={analysis.completeness.stated}
              total={analysis.completeness.total}
              reduceMotion={reduceMotion}
            />

            {/* Status Counts Meter */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {countSummaryParts}
              </span>
              <div
                className="w-full sm:w-24 h-1.5 rounded-full bg-surface-container-high overflow-hidden flex border border-outline shrink-0"
                role="img"
                aria-label={countSummaryParts}
              >
                {counts.confirmedPct > 0 && (
                  <div
                    className="bg-confirmed h-full"
                    style={{ width: `${counts.confirmedPct}%` }}
                  />
                )}
                {counts.unclearPct > 0 && (
                  <div
                    className="bg-unclear h-full"
                    style={{ width: `${counts.unclearPct}%` }}
                  />
                )}
                {counts.missingPct > 0 && (
                  <div
                    className="bg-missing h-full"
                    style={{ width: `${counts.missingPct}%` }}
                  />
                )}
                {counts.excludedPct > 0 && (
                  <div
                    className="bg-excluded h-full"
                    style={{ width: `${counts.excludedPct}%` }}
                  />
                )}
              </div>
            </div>

            {/* Desktop Section Jump Links */}
            <div className="hidden lg:flex items-center gap-2 border-l border-outline pl-gutter-lg">
              <a
                href="#evidence-split"
                className="px-2.5 py-1 rounded-sm bg-surface-container-high border border-outline font-label text-label-md font-semibold text-on-surface hover:border-primary/60 transition-colors"
              >
                Evidence
              </a>
              <a
                href="#editable-brief"
                className="px-2.5 py-1 rounded-sm bg-surface-container-high border border-outline font-label text-label-md font-semibold text-on-surface hover:border-primary/60 transition-colors"
              >
                Brief
              </a>
              <a
                href="#client-questions"
                className="px-2.5 py-1 rounded-sm bg-surface-container-high border border-outline font-label text-label-md font-semibold text-on-surface hover:border-primary/60 transition-colors"
              >
                Questions
              </a>
            </div>
          </div>
        </div>

        {/* Mobile Tab Switcher (matching analysis-workspace-mobile-v2) */}
        <div
          role="tablist"
          aria-label="Workspace views"
          className="lg:hidden px-gutter-md pb-3 flex items-center gap-1.5"
        >
          {(
            [
              { id: 'evidence', label: 'Evidence' },
              { id: 'brief', label: 'Project Brief' },
              { id: 'questions', label: 'Questions' },
            ] as { id: MobileTab; label: string }[]
          ).map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setMobileTab(tab.id)}
                className={`flex-1 py-1.5 px-2 rounded-sm font-label text-label-md font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container text-on-surface-variant border border-outline'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Rules-only fallback notice when backend returned mode: rules_only */}
      {analysis.source === 'live' && analysis.mode === 'rules_only' && (
        <div
          role="status"
          className="border-b border-unclear/35 bg-unclear-container/35"
        >
          <div className="max-w-[1360px] mx-auto px-gutter-md md:px-page-margin py-2.5 flex items-center gap-2 text-on-surface font-body text-body-sm">
            <AlertTriangle className="w-4 h-4 text-unclear shrink-0" aria-hidden="true" />
            <span>
              {analysis.warnings[0] ||
                'AI analysis unavailable. Showing rule-based fallback results.'}
            </span>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <div className="flex-1 max-w-[1360px] w-full mx-auto px-gutter-md md:px-page-margin py-8 md:py-12 pb-28 lg:pb-16 flex flex-col gap-12 md:gap-section">
        {/* 01 · SPLIT EVIDENCE REVIEW */}
        <section
          ref={evidenceContainerRef}
          id="evidence-split"
          aria-labelledby="split-heading"
          data-focus-status={focusedStatus}
          data-active-claim-id={activeThreadClaimId ?? undefined}
          className={`review-graded scroll-mt-24 grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start ${
            mobileTab === 'evidence' ? 'grid' : 'hidden lg:grid'
          }`}
        >
          <EvidenceThread
            containerRef={evidenceContainerRef}
            activeClaimId={activeThreadClaimId}
            status={focusedStatus}
            reduceMotion={reduceMotion}
          />

          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <SourceDocumentPanel
              originalRequest={analysis.originalRequest}
              claims={analysis.claims}
              selectedClaimId={selectedClaimId}
              reduceMotion={reduceMotion}
              onSelectClaim={handleSelectClaim}
              onHoverClaim={setHoveredClaimId}
            />
          </div>

          <div className="lg:col-span-7">
            <EvidenceReviewPanel
              claims={analysis.claims}
              missing={analysis.missing}
              selectedClaimId={activeThreadClaimId}
              reduceMotion={reduceMotion}
              onSelectClaim={handleSelectClaim}
              onHoverClaim={setHoveredClaimId}
            />
          </div>
        </section>

        {/* 02 & 03 · EDITABLE PROJECT BRIEF + DELIVERABLES */}
        <div className={mobileTab === 'brief' ? 'block' : 'hidden lg:block'}>
          <EditableBriefSection
            brief={editedBrief}
            questions={editedQuestions}
            checkedItems={checkedItems}
            customDeliverables={customDeliverables}
            hasEdits={hasEdits}
            isApproved={isBriefApproved}
            reduceMotion={reduceMotion}
            onChange={onBriefChange}
            onToggleCheck={onToggleCheck}
            onAddDeliverable={onAddDeliverable}
            onRemoveDeliverable={onRemoveDeliverable}
            onReset={onResetBrief}
            onCopyBrief={onCopyBrief}
            onApprove={onApproveBrief}
            onBackToDraft={onBackToDraft}
          />
        </div>

        {/* 04 · PRIORITIZED CLIENT QUESTIONS + 05 · FOLLOW-UP REPLY */}
        <div className={mobileTab === 'questions' ? 'block' : 'hidden lg:block'}>
          <ClientQuestionsSection
            questions={editedQuestions}
            answeredTopics={answeredTopics}
            reduceMotion={reduceMotion}
            onCopyQuestions={onCopyQuestions}
            onQuestionsChange={onQuestionsChange}
          />
          {analysis.source === 'live' && (
            <ClientReplyPanel
              replies={replies}
              draftReply={draftReply}
              changes={analysis.changes}
              resolutions={resolutions}
              isSubmitting={isSubmittingReply}
              error={replyError}
              onDraftChange={onDraftReplyChange}
              onSubmitReply={onSubmitReply}
              onResolveChange={onResolveChange}
            />
          )}
        </div>
      </div>
    </motion.div>

      {/* STICKY MOBILE ACTION DOCK (outside transformed ancestor so fixed stays pinned) */}
      <div className="print-hidden lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-outline bg-surface/92 backdrop-blur-xl px-gutter-md py-3">
        <button
          type="button"
          onClick={onCopyBrief}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-primary text-on-primary font-label text-label-lg font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
        >
          <Copy className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Copy Brief</span>
        </button>
      </div>
    </>
  );
}

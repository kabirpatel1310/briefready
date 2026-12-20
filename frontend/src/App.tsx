import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { analyzeClientRequest, BriefReadyApiError } from './api/briefreadyApi';
import { DESIGN_SAMPLE_ANALYSIS } from './data/examples';
import {
  copyTextToClipboard,
  formatBriefForCopy,
  formatQuestionsForCopy,
} from './utils/briefFormatter';
import { AuroraAtmosphere } from './components/AuroraAtmosphere';
import { FilmGrain } from './components/FilmGrain';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { RequestComposer } from './components/RequestComposer';
import { HowItWorksStrip } from './components/HowItWorksStrip';
import { ProcessingOverlay, type ProcessingStage } from './components/ProcessingOverlay';
import { AnalysisWorkspace } from './components/AnalysisWorkspace';
import { WorkspaceEmptyState } from './components/WorkspaceEmptyState';
import { WorkspaceErrorState } from './components/WorkspaceErrorState';
import { InteractionStatesView } from './components/InteractionStatesView';
import { ShareErrorView, ShareView } from './components/ShareView';
import { Toast, type ToastMessage } from './components/Toast';
import { decodeBriefFromShareHash, type DecodeShareResult } from './utils/shareLink';
import type {
  AnalysisErrorState,
  AnalysisResult,
  AppView,
  ChangeItem,
  ChangeResolution,
  ChangeResolutionChoice,
  ClientQuestion,
  ProjectBriefData,
  RawAnalyzeResponse,
} from './types/brief';

const MIN_PRISM_MS = 600;
const SLOW_REQUEST_MS = 10000;

function cloneBrief(brief: ProjectBriefData): ProjectBriefData {
  return {
    title: brief.title,
    fields: brief.fields.map((f) => ({ ...f })),
    checklist: brief.checklist.map((c) => ({ ...c })),
    exclusions: brief.exclusions.map((e) => ({ ...e })),
    needs_clarification: brief.needs_clarification.map((n) => ({ ...n })),
  };
}

function topicToFieldSlug(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function titleCaseTopic(topic: string): string {
  const spaced = topic.replace(/_/g, ' ').trim();
  return spaced ? spaced[0].toUpperCase() + spaced.slice(1) : spaced;
}

export function App() {
  const [activeView, setActiveView] = useState<AppView>('composer');
  const [shareState, setShareState] = useState<DecodeShareResult>(() =>
    typeof window !== 'undefined'
      ? decodeBriefFromShareHash(window.location.hash)
      : { status: 'none' },
  );
  const [requestText, setRequestText] = useState('');
  const [selectedExampleId, setSelectedExampleId] = useState<string | null>(null);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [previousAnalysis, setPreviousAnalysis] = useState<AnalysisResult | null>(null);
  const [rawResponse, setRawResponse] = useState<RawAnalyzeResponse | null>(null);
  const [editedBrief, setEditedBrief] = useState<ProjectBriefData | null>(null);
  const [editedQuestions, setEditedQuestions] = useState<ClientQuestion[]>([]);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [customDeliverables, setCustomDeliverables] = useState<string[]>([]);
  const [isBriefApproved, setIsBriefApproved] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [replies, setReplies] = useState<string[]>([]);
  const [draftReply, setDraftReply] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [resolutions, setResolutions] = useState<Record<string, ChangeResolution>>({});
  const [errorState, setErrorState] = useState<AnalysisErrorState | null>(null);
  const [processingStage, setProcessingStage] = useState<ProcessingStage>(1);
  const [isRequestSlow, setIsRequestSlow] = useState(false);
  const [settledMode, setSettledMode] = useState<'llm' | 'rules_only' | null>(null);
  const [settledWarning, setSettledWarning] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stageTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const clearStageTimers = useCallback(() => {
    stageTimersRef.current.forEach((id) => window.clearTimeout(id));
    stageTimersRef.current = [];
  }, []);

  useEffect(() => {
    const syncHash = () => {
      setShareState(decodeBriefFromShareHash(window.location.hash));
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  useEffect(() => {
    return () => {
      clearStageTimers();
      abortRef.current?.abort();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearStageTimers]);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const focusComposer = useCallback(() => {
    setActiveView('composer');
    window.setTimeout(() => {
      const section = document.getElementById('composer-section');
      section?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      composerRef.current?.focus();
    }, 40);
  }, []);

  const handleLoadExample = useCallback((id: string, text: string) => {
    setRequestText(text);
    setSelectedExampleId(id);
    setValidationMessage(null);
    composerRef.current?.focus();
  }, []);

  const handleClearComposer = useCallback(() => {
    setRequestText('');
    setSelectedExampleId(null);
    setValidationMessage(null);
    setPreviousAnalysis(null);
    setRawResponse(null);
    setReplies([]);
    setDraftReply('');
    setReplyError(null);
    setResolutions({});
    composerRef.current?.focus();
  }, []);

  const handleOpenSample = useCallback(() => {
    const activeController = abortRef.current;
    abortRef.current = null;
    activeController?.abort();
    clearStageTimers();
    setErrorState(null);
    setAnalysis(DESIGN_SAMPLE_ANALYSIS);
    setPreviousAnalysis(null);
    setRawResponse(null);
    setEditedBrief(cloneBrief(DESIGN_SAMPLE_ANALYSIS.brief));
    setEditedQuestions(DESIGN_SAMPLE_ANALYSIS.questions.map((q) => ({ ...q })));
    setCheckedItems({});
    setCustomDeliverables([]);
    setIsBriefApproved(false);
    setReplies([]);
    setDraftReply('');
    setReplyError(null);
    setResolutions({});
    setActiveView('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [clearStageTimers]);

  const runAnalysis = useCallback(
    async (textToAnalyze: string) => {
      const trimmed = textToAnalyze.trim();
      if (!trimmed) {
        setValidationMessage('Enter a client request or load an example before generating a brief.');
        composerRef.current?.focus();
        return;
      }

      abortRef.current?.abort();
      clearStageTimers();
      setValidationMessage(null);
      setErrorState(null);
      setProcessingStage(1);
      setIsRequestSlow(false);
      setSettledMode(null);
      setSettledWarning(undefined);
      setActiveView('processing');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      const startedAt = Date.now();
      const controller = new AbortController();
      abortRef.current = controller;

      // Advance stage labels while waiting on the real backend request (not percentages)
      stageTimersRef.current = [
        window.setTimeout(() => setProcessingStage(2), 450),
        window.setTimeout(() => setProcessingStage(3), 1000),
        window.setTimeout(() => setProcessingStage(4), 1700),
        window.setTimeout(() => setIsRequestSlow(true), SLOW_REQUEST_MS),
      ];

      try {
        const result = await analyzeClientRequest(
          trimmed,
          undefined,
          undefined,
          controller.signal,
        );
        if (abortRef.current !== controller) {
          return;
        }
        clearStageTimers();
        setIsRequestSlow(false);
        setProcessingStage(4);

        const elapsed = Date.now() - startedAt;
        const remainingMin = Math.max(0, MIN_PRISM_MS - elapsed);
        if (result.mode === 'rules_only') {
          setSettledMode('rules_only');
          setSettledWarning(result.warnings[0]);
        }
        if (remainingMin > 0) {
          await new Promise<void>((resolve) => {
            const id = window.setTimeout(resolve, remainingMin);
            stageTimersRef.current.push(id);
          });
          if (abortRef.current !== controller) {
            return;
          }
        }

        setPreviousAnalysis(null);
        setAnalysis(result);
        setRawResponse(result.rawResponse ?? null);
        setEditedBrief(cloneBrief(result.brief));
        setEditedQuestions(result.questions.map((q) => ({ ...q })));
        setCheckedItems({});
        setCustomDeliverables([]);
        setIsBriefApproved(false);
        setReplies([]);
        setDraftReply('');
        setReplyError(null);
        setResolutions({});
        setSettledMode(null);
        setSettledWarning(undefined);
        setActiveView('workspace');
        showToast('Brief generated from live backend analysis.');
      } catch (err) {
        if (abortRef.current !== controller) {
          return;
        }
        clearStageTimers();
        setIsRequestSlow(false);
        setSettledMode(null);
        setSettledWarning(undefined);
        if (controller.signal.aborted) {
          setActiveView('composer');
          return;
        }
        if (err instanceof BriefReadyApiError) {
          setErrorState({
            title: err.message,
            message:
              'Your pasted client message is preserved in this session. No mock response was substituted.',
            detail: err.detail,
            statusCode: err.statusCode,
          });
        } else {
          setErrorState({
            title: 'Analysis could not complete',
            message:
              'An unexpected error occurred while contacting the backend API. Your pasted client message is preserved.',
          });
        }
        setActiveView('workspace');
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [clearStageTimers, showToast],
  );

  const handleSubmitReply = useCallback(async () => {
    const trimmed = draftReply.trim();
    if (!analysis || !trimmed || isSubmittingReply || replies.length >= 5) return;

    const nextReplies = [...replies, trimmed];
    const prevRaw = rawResponse ?? analysis.rawResponse ?? undefined;

    setIsSubmittingReply(true);
    setReplyError(null);

    try {
      const result = await analyzeClientRequest(
        analysis.originalRequest,
        nextReplies,
        prevRaw,
      );
      setPreviousAnalysis(analysis);
      setAnalysis(result);
      setRawResponse(result.rawResponse ?? null);
      setEditedBrief(cloneBrief(result.brief));
      setEditedQuestions(result.questions.map((q) => ({ ...q })));
      setReplies(nextReplies);
      setDraftReply('');
      setResolutions({});
      setIsBriefApproved(false);
      showToast(
        result.changes.length > 0
          ? `Review updated · ${result.changes.length} change${result.changes.length === 1 ? '' : 's'} detected.`
          : 'Review updated · No changes detected.',
      );
    } catch (err) {
      const message =
        err instanceof BriefReadyApiError
          ? err.detail || err.message
          : 'Could not re-run review with the client reply.';
      setReplyError(message);
    } finally {
      setIsSubmittingReply(false);
    }
  }, [analysis, draftReply, isSubmittingReply, rawResponse, replies, showToast]);

  const handleResolveChange = useCallback(
    (
      changeKey: string,
      change: ChangeItem,
      choice: ChangeResolutionChoice,
      editedValue?: string,
    ) => {
      const value =
        choice === 'old'
          ? (change.old?.value ?? '')
          : choice === 'new'
            ? change.new.value
            : (editedValue ?? '').trim();
      const quote =
        choice === 'old'
          ? (change.old?.quote ?? null)
          : choice === 'new'
            ? (change.new.quote ?? null)
            : null;

      setResolutions((prev) => ({
        ...prev,
        [changeKey]: { choice, value },
      }));

      setEditedBrief((prevBrief) => {
        if (!prevBrief) return prevBrief;
        const targetTopic = change.topic.toLowerCase();
        const matchIdx = prevBrief.fields.findIndex(
          (f) => topicToFieldSlug(f.name) === targetTopic,
        );
        if (matchIdx >= 0) {
          return {
            ...prevBrief,
            fields: prevBrief.fields.map((f, i) =>
              i === matchIdx ? { ...f, value, quote } : f,
            ),
          };
        }
        return {
          ...prevBrief,
          fields: [
            ...prevBrief.fields,
            {
              name: titleCaseTopic(change.topic),
              value,
              status: quote ? 'confirmed' : 'unclear',
              quote,
            },
          ],
        };
      });
    },
    [],
  );

  // Keep reference to previousAnalysis for session-only history inspection
  void previousAnalysis;

  const handleCancelProcessing = useCallback(() => {
    const activeController = abortRef.current;
    abortRef.current = null;
    activeController?.abort();
    clearStageTimers();
    setActiveView('composer');
  }, [clearStageTimers]);

  const hasEdits = useMemo(() => {
    if (!analysis || !editedBrief) return false;
    return (
      JSON.stringify(editedBrief) !== JSON.stringify(analysis.brief) ||
      customDeliverables.length > 0 ||
      Object.keys(checkedItems).length > 0
    );
  }, [analysis, editedBrief, customDeliverables, checkedItems]);

  const handleResetBrief = useCallback(() => {
    if (!analysis) return;
    setEditedBrief(cloneBrief(analysis.brief));
    setCheckedItems({});
    setCustomDeliverables([]);
    showToast('Project brief reset to extracted values.');
  }, [analysis, showToast]);

  const handleToggleCheck = useCallback((item: string) => {
    setCheckedItems((prev) => {
      const current = prev[item];
      const isCustom = customDeliverables.includes(item);
      const effective = current ?? !isCustom;
      return { ...prev, [item]: !effective };
    });
  }, [customDeliverables]);

  const handleAddDeliverable = useCallback((label: string) => {
    setCustomDeliverables((prev) => [...prev, label]);
  }, []);

  const handleRemoveDeliverable = useCallback((label: string) => {
    setCustomDeliverables((prev) => prev.filter((item) => item !== label));
  }, []);

  const handleCopyBrief = useCallback(async () => {
    if (!analysis || !editedBrief) return;
    const formatted = formatBriefForCopy(editedBrief, editedQuestions, {
      checkedItems,
      customDeliverables,
    });
    const ok = await copyTextToClipboard(formatted);
    showToast(
      ok ? 'Project brief copied to clipboard.' : 'Could not access clipboard.',
      ok ? 'success' : 'error',
    );
  }, [analysis, editedBrief, editedQuestions, checkedItems, customDeliverables, showToast]);

  const handleCopyQuestions = useCallback(async () => {
    if (!analysis) return;
    const formatted = formatQuestionsForCopy(editedQuestions);
    const ok = await copyTextToClipboard(formatted);
    showToast(
      ok ? 'Prioritized client questions copied.' : 'Could not access clipboard.',
      ok ? 'success' : 'error',
    );
  }, [analysis, showToast]);

  const handleNavigate = useCallback((view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (shareState.status !== 'none') {
    return (
      <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
        <div
          data-reduce-motion={reduceMotion ? 'true' : undefined}
          className="min-h-screen cinematic-atmosphere flex flex-col relative text-on-surface"
        >
          <AuroraAtmosphere />
          <FilmGrain />
          <main className="relative z-10 flex-1 flex flex-col">
            {shareState.status === 'ok' ? (
              <ShareView brief={shareState.brief} />
            ) : (
              <ShareErrorView message={shareState.message} />
            )}
          </main>
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <div
        data-reduce-motion={reduceMotion ? 'true' : undefined}
        className="min-h-screen cinematic-atmosphere flex flex-col relative text-on-surface"
      >
        <AuroraAtmosphere />
        <FilmGrain />

        <Header
          activeView={activeView}
          hasAnalysis={Boolean(analysis)}
          reduceMotion={reduceMotion}
          onToggleReduceMotion={() => setReduceMotion((prev) => !prev)}
          onNavigate={handleNavigate}
          onStartBrief={focusComposer}
        />

        <main className="relative z-10 flex-1 flex flex-col">
          <AnimatePresence mode="wait">
            {activeView === 'composer' && (
              <div key="composer" className="flex flex-col">
                <HeroSection
                  onFocusComposer={focusComposer}
                  onOpenSample={handleOpenSample}
                />
                <RequestComposer
                  ref={composerRef}
                  value={requestText}
                  selectedExampleId={selectedExampleId}
                  validationMessage={validationMessage}
                  isSubmitting={false}
                  onChange={(next) => {
                    setRequestText(next);
                    if (validationMessage && next.trim()) {
                      setValidationMessage(null);
                    }
                    if (selectedExampleId) {
                      setSelectedExampleId(null);
                    }
                  }}
                  onLoadExample={handleLoadExample}
                  onClear={handleClearComposer}
                  onSubmit={() => void runAnalysis(requestText)}
                />
                <HowItWorksStrip />
              </div>
            )}

            {activeView === 'processing' && (
              <ProcessingOverlay
                key="processing"
                stage={processingStage}
                requestPreview={requestText}
                isSlow={isRequestSlow}
                settledMode={settledMode}
                rulesWarning={settledWarning}
                reduceMotion={reduceMotion}
                onCancel={handleCancelProcessing}
              />
            )}

            {activeView === 'workspace' && (
              <div key="workspace" className="flex-1 flex flex-col">
                {errorState ? (
                  <WorkspaceErrorState
                    error={errorState}
                    savedRequest={requestText}
                    onRetry={() => void runAnalysis(requestText)}
                    onEditInput={focusComposer}
                    onOpenSample={handleOpenSample}
                  />
                ) : analysis && editedBrief ? (
                  <AnalysisWorkspace
                    key={`${analysis.source}-${analysis.originalRequest}`}
                    analysis={analysis}
                    editedBrief={editedBrief}
                    editedQuestions={editedQuestions}
                    checkedItems={checkedItems}
                    customDeliverables={customDeliverables}
                    hasEdits={hasEdits}
                    isBriefApproved={isBriefApproved}
                    reduceMotion={reduceMotion}
                    replies={replies}
                    draftReply={draftReply}
                    resolutions={resolutions}
                    isSubmittingReply={isSubmittingReply}
                    replyError={replyError}
                    onBriefChange={setEditedBrief}
                    onQuestionsChange={setEditedQuestions}
                    onToggleCheck={handleToggleCheck}
                    onAddDeliverable={handleAddDeliverable}
                    onRemoveDeliverable={handleRemoveDeliverable}
                    onResetBrief={handleResetBrief}
                    onCopyBrief={() => void handleCopyBrief()}
                    onCopyQuestions={() => void handleCopyQuestions()}
                    onApproveBrief={() => {
                      setIsBriefApproved(true);
                      showToast('Brief approved — export options are now available.');
                    }}
                    onBackToDraft={() => setIsBriefApproved(false)}
                    onDraftReplyChange={(value) => {
                      setDraftReply(value);
                      if (replyError) setReplyError(null);
                    }}
                    onSubmitReply={() => void handleSubmitReply()}
                    onResolveChange={handleResolveChange}
                  />
                ) : (
                  <WorkspaceEmptyState
                    onGoToComposer={focusComposer}
                    onOpenSample={handleOpenSample}
                  />
                )}
              </div>
            )}

            {activeView === 'states' && (
              <InteractionStatesView
                key="states"
                onGoToComposer={focusComposer}
                onOpenSample={handleOpenSample}
              />
            )}
          </AnimatePresence>
        </main>

        <footer className="relative z-10 border-t border-outline-variant/70 bg-surface/50 py-5 px-gutter-md md:px-page-margin">
          <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-on-surface-variant font-body text-body-sm">
            <span>BriefReady — Clarify before you build.</span>
            <span className="font-mono text-[11px]">
              Session-only · No accounts · No stored request history
            </span>
          </div>
        </footer>

        <Toast message={toast} />
      </div>
    </MotionConfig>
  );
}

import type {
  AnalysisMode,
  AnalysisResult,
  AnalyzeRequestPayload,
  BriefField,
  ChangeItem,
  ChecklistItem,
  ClaimLabel,
  ClarificationItem,
  ClientQuestion,
  EvidenceClaim,
  ExclusionItem,
  ImportanceLevel,
  MissingEvidenceItem,
  ProjectBriefData,
  QuestionPriority,
  RawAnalyzeResponse,
  RawCompleteness,
  RawVagueTerm,
  RequestType,
  TopicType,
} from '../types/brief';

/**
 * Backend API client for BriefReady.
 * Matches backend/app/models.py on feat/backend exactly.
 */

const DEFAULT_BASE_URL = '/api';
const DEFAULT_ENDPOINT = '/analyze';
const REQUEST_TIMEOUT_MS = 30000;

export class BriefReadyApiError extends Error {
  statusCode?: number;
  detail?: string;

  constructor(message: string, options?: { statusCode?: number; detail?: string }) {
    super(message);
    this.name = 'BriefReadyApiError';
    this.statusCode = options?.statusCode;
    this.detail = options?.detail;
  }
}

export function getApiUrl(): string {
  const configuredBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const base = configuredBase || DEFAULT_BASE_URL;
  const rawEndpoint = (import.meta.env.VITE_ANALYZE_ENDPOINT ?? DEFAULT_ENDPOINT).trim();
  const endpoint = rawEndpoint.startsWith('/') ? rawEndpoint : `/${rawEndpoint}`;
  return `${base}${endpoint}`;
}

export function humanizeTopic(topic: string): string {
  return topic.replace(/_/g, ' ').trim();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeClaimLabel(raw: unknown, fallback: ClaimLabel): ClaimLabel {
  if (raw === 'confirmed' || raw === 'unclear' || raw === 'excluded') {
    return raw;
  }
  return fallback;
}

function normalizeImportance(raw: unknown): ImportanceLevel {
  if (raw === 'high' || raw === 'medium' || raw === 'low') {
    return raw;
  }
  return 'medium';
}

function mapPriority(raw: unknown): QuestionPriority {
  const priority = asNumber(raw, 3);
  if (priority <= 1) return 'P1';
  if (priority === 2) return 'P2';
  return 'P3';
}

function normalizeClaims(rawList: unknown, fallbackLabel: ClaimLabel): EvidenceClaim[] {
  if (!Array.isArray(rawList)) return [];

  const results: EvidenceClaim[] = [];
  rawList.forEach((item, idx) => {
    const rec = asRecord(item);
    if (!rec) return;
    const status = normalizeClaimLabel(rec.label, fallbackLabel);
    const id = asString(rec.id).trim() || `${status}-${idx + 1}`;
    results.push({
      id,
      topic: typeof rec.topic === 'string' ? (rec.topic as TopicType) : undefined,
      status,
      title: asString(rec.text),
      quote: asString(rec.quote),
      start: asNumber(rec.start, 0),
      end: asNumber(rec.end, 0),
      reason: asString(rec.reason),
      confidence: asNumber(rec.confidence, 0),
    });
  });

  return results;
}

function normalizeMissing(rawList: unknown): MissingEvidenceItem[] {
  if (!Array.isArray(rawList)) return [];

  const results: MissingEvidenceItem[] = [];
  rawList.forEach((item, idx) => {
    const rec = asRecord(item);
    if (!rec) return;
    const topic = asString(rec.topic).trim() as TopicType;
    if (!topic) return;
    results.push({
      id: `missing-${topic}-${idx + 1}`,
      topic,
      status: 'missing',
      title: `Missing: ${humanizeTopic(topic)}`,
      importance: normalizeImportance(rec.importance),
      reason: asString(rec.reason),
    });
  });

  return results;
}

function normalizeQuestions(rawList: unknown): ClientQuestion[] {
  if (!Array.isArray(rawList)) return [];

  const results: ClientQuestion[] = [];
  rawList.forEach((item, idx) => {
    const rec = asRecord(item);
    if (!rec) return;
    const text = asString(rec.text).trim();
    if (!text) return;
    const blocks = Array.isArray(rec.blocks)
      ? rec.blocks.filter((b): b is string => typeof b === 'string')
      : [];
    results.push({
      id: asString(rec.id).trim() || `q-${idx + 1}`,
      topic: asString(rec.topic).trim() as TopicType,
      priority: mapPriority(rec.priority),
      text,
      why: asString(rec.why),
      blocks,
      scope_impact: asString(rec.scope_impact),
    });
  });

  return results;
}

function normalizeBrief(rawBrief: unknown): ProjectBriefData {
  const rec = asRecord(rawBrief);
  return {
    title: asString(rec?.title).trim() || 'Project brief',
    fields: Array.isArray(rec?.fields) ? (rec.fields as BriefField[]) : [],
    checklist: Array.isArray(rec?.checklist) ? (rec.checklist as ChecklistItem[]) : [],
    exclusions: Array.isArray(rec?.exclusions) ? (rec.exclusions as ExclusionItem[]) : [],
    needs_clarification: Array.isArray(rec?.needs_clarification)
      ? (rec.needs_clarification as ClarificationItem[])
      : [],
  };
}

/**
 * Normalizes a backend AnalyzeResponse payload into the frontend's typed
 * AnalysisResult model while keeping rawResponse verbatim for follow-up calls.
 */
export function normalizeAnalysisResponse(
  payload: unknown,
  submittedRequest: string,
): AnalysisResult {
  const root = asRecord(payload);
  if (!root) {
    throw new BriefReadyApiError('The backend returned an invalid response format.', {
      detail: 'Expected a JSON object matching the BriefReady /analyze response.',
    });
  }

  const mode: AnalysisMode = root.mode === 'llm' ? 'llm' : 'rules_only';
  const request_type: RequestType =
    root.request_type === 'website' ||
    root.request_type === 'app' ||
    root.request_type === 'design' ||
    root.request_type === 'other'
      ? root.request_type
      : 'other';

  const rawCompleteness = asRecord(root.completeness);
  const completeness: RawCompleteness = {
    stated: asNumber(rawCompleteness?.stated, 0),
    total: asNumber(rawCompleteness?.total, 0),
  };

  const mergedClaims = [
    ...normalizeClaims(root.claims, 'confirmed'),
    ...normalizeClaims(root.excluded, 'excluded'),
  ];

  const missing = normalizeMissing(root.missing);
  const vague_terms = Array.isArray(root.vague_terms)
    ? (root.vague_terms as RawVagueTerm[])
    : [];
  const questions = normalizeQuestions(root.questions);
  const brief = normalizeBrief(root.brief);
  const changes = Array.isArray(root.changes) ? (root.changes as ChangeItem[]) : [];
  const warnings = Array.isArray(root.warnings)
    ? root.warnings.filter((w): w is string => typeof w === 'string')
    : [];

  return {
    source: 'live',
    requestLabel: brief.title || 'Project brief',
    originalRequest: submittedRequest,
    mode,
    request_type,
    completeness,
    claims: mergedClaims,
    missing,
    vague_terms,
    questions,
    brief,
    changes,
    warnings,
    rawResponse: payload as RawAnalyzeResponse,
    analyzedAt: new Date().toISOString(),
  };
}

function extractErrorMessage(errBody: Record<string, unknown> | null, fallback: string): string {
  if (!errBody) return fallback;
  if (typeof errBody.error === 'string' && errBody.error.trim()) {
    return errBody.error;
  }
  if (errBody.detail !== undefined && errBody.detail !== null) {
    return typeof errBody.detail === 'string' ? errBody.detail : JSON.stringify(errBody.detail);
  }
  if (typeof errBody.message === 'string' && errBody.message.trim()) {
    return errBody.message;
  }
  return fallback;
}

export async function analyzeClientRequest(
  requestText: string,
  replies?: string[],
  previous?: RawAnalyzeResponse | null,
  signal?: AbortSignal,
): Promise<AnalysisResult> {
  const trimmed = requestText.trim();
  if (!trimmed) {
    throw new BriefReadyApiError('Please enter a client request before generating a brief.');
  }

  if (signal?.aborted) {
    throw new BriefReadyApiError('Analysis cancelled.', {
      detail: 'Your pasted request text is preserved.',
    });
  }

  const body: AnalyzeRequestPayload = { request_text: trimmed };
  if (replies && replies.length > 0) {
    body.replies = replies;
  }
  if (previous) {
    body.previous = previous;
  }

  const url = getApiUrl();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort('timeout'), REQUEST_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort('cancelled');
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';

    if (!response.ok) {
      let detail = `HTTP ${response.status} from ${url}`;
      if (contentType.includes('application/json')) {
        try {
          const errBody = asRecord(await response.json());
          detail = extractErrorMessage(errBody, detail);
        } catch {
          // Keep default detail
        }
      }

      throw new BriefReadyApiError('The analysis backend returned an error.', {
        statusCode: response.status,
        detail,
      });
    }

    if (!contentType.includes('application/json')) {
      throw new BriefReadyApiError('No live JSON analysis API responded at the configured endpoint.', {
        detail: `Expected JSON from ${url}, received "${contentType || 'unknown'}". Start the BriefReady backend or set VITE_API_BASE_URL.`,
      });
    }

    const payload: unknown = await response.json();
    return normalizeAnalysisResponse(payload, trimmed);
  } catch (err) {
    if (err instanceof BriefReadyApiError) {
      throw err;
    }

    if (controller.signal.aborted) {
      if (signal?.aborted) {
        throw new BriefReadyApiError('Analysis cancelled.', {
          detail: 'Your pasted request text is preserved.',
        });
      }
      throw new BriefReadyApiError('Analysis request timed out.', {
        detail: `The backend at ${url} did not respond within ${REQUEST_TIMEOUT_MS / 1000} seconds.`,
      });
    }

    throw new BriefReadyApiError('Could not reach the BriefReady backend API.', {
      detail: `Failed to connect to ${url}. No backend service is running or reachable yet. Your pasted client request is preserved.`,
    });
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

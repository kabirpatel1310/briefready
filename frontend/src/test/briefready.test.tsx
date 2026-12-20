import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { AnalysisWorkspace } from '../components/AnalysisWorkspace';
import { ClientQuestionsSection } from '../components/ClientQuestionsSection';
import { CompletenessCountUp } from '../components/CompletenessCountUp';
import { EditableBriefSection } from '../components/EditableBriefSection';
import { ProcessingOverlay } from '../components/ProcessingOverlay';
import { ShareView } from '../components/ShareView';
import { buildSourceSegments } from '../utils/evidence';
import { getStatusCounts } from '../utils/completeness';
import { formatBriefForCopy, formatQuestionsForCopy, copyTextToClipboard } from '../utils/briefFormatter';
import {
  buildShareUrl,
  decodeBriefFromShareHash,
  encodeBriefToSharePayload,
  SHARE_WARNING_TEXT,
} from '../utils/shareLink';
import {
  analyzeClientRequest,
  BriefReadyApiError,
  normalizeAnalysisResponse,
} from '../api/briefreadyApi';
import { DESIGN_SAMPLE_ANALYSIS } from '../data/examples';
import { BACKEND_ANALYZE_FIXTURE, SAMPLE_REQUEST_TEXT } from './fixtures/analyzeResponse';

describe('buildSourceSegments', () => {
  it('links exact verbatim quotes back to source spans', () => {
    const segments = buildSourceSegments(
      DESIGN_SAMPLE_ANALYSIS.originalRequest,
      DESIGN_SAMPLE_ANALYSIS.claims,
    );
    const linked = segments.filter((s) => s.claim).map((s) => s.text);
    expect(linked).toEqual(['modern', 'website', 'quickly']);
    expect(segments.map((s) => s.text).join('')).toBe(DESIGN_SAMPLE_ANALYSIS.originalRequest);
  });

  it('honors backend character offsets when valid', () => {
    const segments = buildSourceSegments('No login flow, build a web app.', [
      {
        id: 'ex-1',
        status: 'excluded',
        title: 'User login excluded',
        reason: 'Explicit exclusion',
        quote: 'No login flow',
        start: 0,
        end: 13,
        confidence: 0.9,
      },
    ]);
    expect(segments[0].claim?.id).toBe('ex-1');
    expect(segments[0].text).toBe('No login flow');
  });

  it('resolves overlapping matches deterministically', () => {
    const segments = buildSourceSegments('Build a modern website quickly.', [
      {
        id: 'c1',
        status: 'unclear',
        title: 'Modern website',
        reason: '',
        quote: 'modern website',
        start: 8,
        end: 22,
        confidence: 0.7,
      },
      {
        id: 'c2',
        status: 'confirmed',
        title: 'Website',
        reason: '',
        quote: 'website',
        start: 15,
        end: 22,
        confidence: 0.9,
      },
    ]);
    expect(segments.map((s) => s.text).join('')).toBe('Build a modern website quickly.');
    expect(segments.filter((s) => s.claim).length).toBe(1);
  });
});

describe('getStatusCounts', () => {
  it('computes accurate counts for design sample', () => {
    const counts = getStatusCounts(DESIGN_SAMPLE_ANALYSIS.claims, DESIGN_SAMPLE_ANALYSIS.missing);
    expect(counts.confirmed).toBe(1);
    expect(counts.unclear).toBe(2);
    expect(counts.missing).toBe(4);
    expect(counts.excluded).toBe(0);
    expect(counts.total).toBe(7);
  });
});

describe('briefFormatter', () => {
  it('formats edited brief, exclusions, checklist, and questions cleanly', () => {
    const out = formatBriefForCopy(
      {
        ...DESIGN_SAMPLE_ANALYSIS.brief,
        title: 'Acme Marketing Site Brief',
        fields: [
          {
            name: 'Deliverable',
            value: 'Core Website Deliverable',
            status: 'confirmed',
            quote: 'website',
          },
          {
            name: 'Project goal',
            value: 'Capture B2B demo signups',
            status: 'missing',
            quote: null,
          },
          {
            name: 'Budget',
            value: '',
            status: 'missing',
            quote: null,
          },
        ],
        exclusions: [
          {
            topic: 'accounts',
            text: 'User login excluded',
            quote: 'no login',
            status: 'excluded',
          },
        ],
      },
      DESIGN_SAMPLE_ANALYSIS.questions,
      { customDeliverables: ['Analytics setup'] },
    );

    expect(out).toContain('# Acme Marketing Site Brief');
    expect(out).toContain('Capture B2B demo signups');
    expect(out).toContain('**Budget** (Missing): To be confirmed');
    expect(out).toContain('User login excluded ("no login")');
    expect(out).toContain('[ ] Analytics setup (To be confirmed)');
    expect(out).toContain('[P1] What should visitors be able to do?');
  });

  it('formats prioritized client questions', () => {
    const text = formatQuestionsForCopy(DESIGN_SAMPLE_ANALYSIS.questions);
    expect(text).toContain('1. [P1 · goal] What should visitors be able to do?');
    expect(text).toContain('Why: The project goal determines the pages and required features.');
  });
});

describe('briefreadyApi (real backend contract)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('a. keeps claims with label, text as title, and exact start/end offsets', () => {
    const result = normalizeAnalysisResponse(BACKEND_ANALYZE_FIXTURE, SAMPLE_REQUEST_TEXT);

    expect(result.source).toBe('live');
    expect(result.mode).toBe('rules_only');
    expect(result.request_type).toBe('website');
    expect(result.completeness).toEqual({ stated: 1, total: 5 });
    expect(result.warnings).toEqual(['AI analysis unavailable. Showing rule-based fallback results.']);
    expect(result.vague_terms).toHaveLength(1);
    expect(result.changes).toHaveLength(1);
    expect(result.rawResponse).toEqual(BACKEND_ANALYZE_FIXTURE);

    const c1 = result.claims.find((c) => c.id === 'c1');
    expect(c1).toMatchObject({
      status: 'confirmed',
      title: 'B2B product landing page requested.',
      quote: 'B2B product landing page',
      start: 9,
      end: 33,
    });

    const c2 = result.claims.find((c) => c.id === 'c2');
    expect(c2).toMatchObject({
      status: 'unclear',
      title: 'Analytics tool scope is unclear.',
      start: 42,
      end: 56,
    });
  });

  it('b. merges top-level excluded items into the claims list with status excluded', () => {
    const result = normalizeAnalysisResponse(BACKEND_ANALYZE_FIXTURE, SAMPLE_REQUEST_TEXT);
    const excluded = result.claims.filter((c) => c.status === 'excluded');

    expect(excluded).toHaveLength(1);
    expect(excluded[0]).toMatchObject({
      id: 'e1',
      status: 'excluded',
      title: 'No user login flow.',
      quote: 'Do not include user login',
      start: 58,
      end: 83,
    });
  });

  it('c. maps missing items with humanized "Missing: <topic>" titles', () => {
    const result = normalizeAnalysisResponse(BACKEND_ANALYZE_FIXTURE, SAMPLE_REQUEST_TEXT);

    expect(result.missing).toHaveLength(2);
    expect(result.missing[0]).toMatchObject({
      topic: 'budget',
      title: 'Missing: budget',
      importance: 'high',
      reason: 'No budget range provided.',
    });
    expect(result.missing[1]).toMatchObject({
      topic: 'definition_of_done',
      title: 'Missing: definition of done',
      importance: 'medium',
    });
  });

  it('d. maps question priority 1 -> P1, 2 -> P2, 3+ -> P3 and keeps metadata', () => {
    const result = normalizeAnalysisResponse(BACKEND_ANALYZE_FIXTURE, SAMPLE_REQUEST_TEXT);

    expect(result.questions.map((q) => q.priority)).toEqual(['P1', 'P2', 'P3']);
    expect(result.questions[0]).toMatchObject({
      topic: 'budget',
      blocks: ['features'],
      scope_impact: 'Determines scope tier.',
    });

    const highPriority = normalizeAnalysisResponse(
      { ...BACKEND_ANALYZE_FIXTURE, questions: [{ ...BACKEND_ANALYZE_FIXTURE.questions![2], priority: 5 }] },
      SAMPLE_REQUEST_TEXT,
    );
    expect(highPriority.questions[0].priority).toBe('P3');
  });

  it('e. reads {"error": "..."} from error responses first', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Rate limit exceeded. Try again shortly.' }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      }),
    );

    await expect(analyzeClientRequest('Build a website')).rejects.toMatchObject({
      statusCode: 429,
      detail: 'Rate limit exceeded. Try again shortly.',
    });
  });

  it('f. does not crash when claims, excluded, or missing arrays are omitted', () => {
    const result = normalizeAnalysisResponse(
      {
        mode: 'rules_only',
        request_type: 'other',
        completeness: { stated: 0, total: 5 },
      },
      'Hello',
    );

    expect(result.claims).toEqual([]);
    expect(result.missing).toEqual([]);
    expect(result.questions).toEqual([]);
    expect(result.brief.title).toBe('Project brief');
    expect(result.brief.fields).toEqual([]);
    expect(result.brief.checklist).toEqual([]);
    expect(result.brief.exclusions).toEqual([]);
    expect(result.brief.needs_clarification).toEqual([]);
  });

  it('sends replies and previous only when provided', async () => {
    vi.mocked(globalThis.fetch)
      .mockResolvedValueOnce(
        new Response(JSON.stringify(BACKEND_ANALYZE_FIXTURE), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(BACKEND_ANALYZE_FIXTURE), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    await analyzeClientRequest('Build a website');
    const firstBody = JSON.parse(vi.mocked(globalThis.fetch).mock.calls[0][1]?.body as string);
    expect(firstBody).toEqual({ request_text: 'Build a website' });

    await analyzeClientRequest('Build a website', ['Budget is $5k'], BACKEND_ANALYZE_FIXTURE);
    const secondBody = JSON.parse(vi.mocked(globalThis.fetch).mock.calls[1][1]?.body as string);
    expect(secondBody).toEqual({
      request_text: 'Build a website',
      replies: ['Budget is $5k'],
      previous: BACKEND_ANALYZE_FIXTURE,
    });
  });

  it('rejects non-JSON HTML responses instead of fabricating data', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response('<html><body>Not Found</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );

    await expect(analyzeClientRequest('Build a website')).rejects.toThrow(BriefReadyApiError);
  });

  it('falls back to detail when error field is absent', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Backend unavailable' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      }),
    );

    await expect(analyzeClientRequest('Build a website')).rejects.toMatchObject({
      statusCode: 503,
      detail: 'Backend unavailable',
    });
  });
});

describe('BriefReady App workflow', () => {
  const originalFetch = globalThis.fetch;
  const writeTextMock = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    globalThis.fetch = vi.fn();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    writeTextMock.mockClear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('validates empty input, loads examples, and updates live character count', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));
    expect(
      screen.getByText(/Enter a client request or load an example/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Explicit exclusion/i }));
    const textarea = screen.getByLabelText(/Client request composer/i) as HTMLTextAreaElement;
    expect(textarea.value).toContain('Do not include user login');
    expect(screen.getByText(`${textarea.value.length} / 5000`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Clear/i }));
    expect(textarea.value).toBe('');
    expect(screen.getByText('0 / 5000')).toBeInTheDocument();
  });

  it('shows recoverable error state preserving text when backend is unreachable', async () => {
    const user = userEvent.setup();
    vi.mocked(globalThis.fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));

    render(<App />);
    await user.click(screen.getByRole('button', { name: /Vague website request/i }));
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    await waitFor(() => {
      expect(screen.getByText(/Could not reach the BriefReady backend API/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Build a modern website quickly\./i)).toBeInTheDocument();
    expect(screen.getByText(/No mock response was substituted/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('renders live backend response, links evidence quotes, edits brief, and copies output', async () => {
    const user = userEvent.setup();
    const clipboardSpy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined);
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(BACKEND_ANALYZE_FIXTURE), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    render(<App />);
    const textarea = screen.getByLabelText(/Client request composer/i);
    await user.type(textarea, SAMPLE_REQUEST_TEXT);
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    await waitFor(() => {
      expect(screen.getByText(/Live Verified/i)).toBeInTheDocument();
    });

    // Click highlighted exclusion phrase in source document
    await user.click(
      screen.getByRole('button', { name: /Do not include user login \(Excluded evidence link\)/i }),
    );
    expect(screen.getByText(/LINKED: "Do not include user login" → Excluded/i)).toBeInTheDocument();
    expect(screen.getByText('Missing: definition of done')).toBeInTheDocument();

    // Edit brief title and add custom deliverable
    const titleInput = screen.getByLabelText(/Project Brief Title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Analytics Launch Brief');

    const addInput = screen.getByLabelText(/Add deliverable item/i);
    await user.type(addInput, 'Responsive Figma handoff');
    await user.click(screen.getByRole('button', { name: /^Add deliverable$/i }));

    // Copy brief
    const copyButtons = screen.getAllByRole('button', { name: /Copy Brief/i });
    await user.click(copyButtons[0]);

    await waitFor(() => {
      expect(clipboardSpy).toHaveBeenCalledTimes(1);
    });
    const copied = clipboardSpy.mock.calls[0][0] as string;
    expect(copied).toContain('# Analytics Launch Brief');
    expect(copied).toContain('Responsive Figma handoff (To be confirmed)');
    expect(copied).toContain('No user login flow.');
    expect(copied).toContain('Which analytics features should appear on the page?');
    clipboardSpy.mockRestore();
  });

  it('shows loading state, cancels in-flight fetch, and preserves composer text', async () => {
    const user = userEvent.setup();
    let capturedSignal: AbortSignal | undefined;

    vi.mocked(globalThis.fetch).mockImplementationOnce((_url, init) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      return new Promise<Response>((_resolve, reject) => {
        capturedSignal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    render(<App />);
    await user.click(screen.getByRole('button', { name: /Vague website request/i }));
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    expect(screen.getByText(/Refracting your client request/i)).toBeInTheDocument();
    expect(screen.getByTestId('current-stage-announcement')).toHaveTextContent(
      'Reading the wording',
    );

    await user.click(screen.getByRole('button', { name: /Cancel/i }));
    await waitFor(() => {
      expect(capturedSignal?.aborted).toBe(true);
      expect(screen.getByLabelText(/Client request composer/i)).toHaveValue(
        'Build a modern website quickly.',
      );
    });
  });

  it('keeps sample workspace open if a stale in-flight request is aborted by opening sample', async () => {
    const user = userEvent.setup();

    vi.mocked(globalThis.fetch).mockImplementationOnce((_url, init) => {
      const sig = init?.signal as AbortSignal | undefined;
      return new Promise<Response>((_resolve, reject) => {
        sig?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    render(<App />);
    await user.click(screen.getByRole('button', { name: /Vague website request/i }));
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    expect(screen.getByText(/Refracting your client request/i)).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /^Request Input$/i })[0]);
    const sampleBtn = await screen.findByRole('button', { name: /View Sample Analysis/i });
    await user.click(sampleBtn);

    await waitFor(() => {
      expect(screen.getByText(/Design Sample · Not Live API/i)).toBeInTheDocument();
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByText(/Design Sample · Not Live API/i)).toBeInTheDocument();
    expect(screen.getByText(/Website Build — Design Reference Sample/i)).toBeInTheDocument();
  });

  it('retries failed request showing error field, handles edit reset + copy questions', async () => {
    const user = userEvent.setup();
    const clipboardSpy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined);

    vi.mocked(globalThis.fetch)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'request_text must not be empty' }), {
          status: 422,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(BACKEND_ANALYZE_FIXTURE), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    render(<App />);
    await user.click(screen.getByRole('button', { name: /Vague website request/i }));
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    await waitFor(() => {
      expect(screen.getByText(/HTTP 422/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/request_text must not be empty/i)).toBeInTheDocument();

    // Retry succeeds using preserved text
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByText(/Live Verified/i)).toBeInTheDocument();
    });
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);

    // Edit title, then reset back to extracted value
    const titleInput = screen.getByLabelText(/Project Brief Title/i) as HTMLInputElement;
    const originalTitle = titleInput.value;
    await user.clear(titleInput);
    await user.type(titleInput, 'Temporary Draft');
    expect(titleInput.value).toBe('Temporary Draft');

    await user.click(screen.getByRole('button', { name: /^Reset$/i }));
    expect(titleInput.value).toBe(originalTitle);

    // Copy prioritized questions
    await user.click(screen.getByRole('button', { name: /Copy Questions/i }));
    await waitFor(() => {
      expect(clipboardSpy).toHaveBeenCalledTimes(1);
    });
    expect(clipboardSpy.mock.calls[0][0]).toContain(
      '1. [P1 · budget] What is your budget range for this project?',
    );
    clipboardSpy.mockRestore();
  });
});

describe('Additional API & clipboard edge cases', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('rejects pre-aborted signals without firing fetch', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      analyzeClientRequest('Build a website', undefined, undefined, controller.signal),
    ).rejects.toMatchObject({
      message: 'Analysis cancelled.',
    });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('falls back to execCommand when Clipboard API throws', async () => {
    const originalClipboard = navigator.clipboard;
    const originalExec = document.execCommand;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) },
    });
    const execMock = vi.fn().mockReturnValue(true);
    document.execCommand = execMock;

    const ok = await copyTextToClipboard('Sample brief');
    expect(ok).toBe(true);
    expect(execMock).toHaveBeenCalledWith('copy');

    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: originalClipboard });
    document.execCommand = originalExec;
  });
});

describe('ClientReplyPanel & change resolution (Step F3)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('disables Re-run review when reply is empty, shows conflict quotes, does not auto-resolve, and applies Use new to the brief field', async () => {
    const user = userEvent.setup();
    const initialResponse = {
      mode: 'rules_only',
      request_type: 'other',
      completeness: { stated: 1, total: 5 },
      claims: [
        {
          id: 'c1',
          topic: 'deadline',
          label: 'confirmed',
          text: 'Target launch is 15 Jan.',
          quote: 'Launch on 15 Jan',
          start: 0,
          end: 16,
          reason: 'Explicit deadline.',
          confidence: 0.9,
        },
      ],
      excluded: [],
      missing: [{ topic: 'budget', importance: 'high', reason: 'No budget.' }],
      vague_terms: [],
      questions: [
        {
          id: 'q-deadline',
          topic: 'deadline',
          text: 'Can you confirm the launch deadline?',
          priority: 1,
          why: 'Affects schedule.',
          blocks: [],
          scope_impact: '',
        },
      ],
      brief: {
        title: 'Project brief',
        fields: [
          {
            name: 'Deadline',
            value: 'Launch on 15 Jan',
            status: 'confirmed',
            quote: 'Launch on 15 Jan',
          },
          {
            name: 'Budget',
            value: 'To be confirmed',
            status: 'missing',
            quote: null,
          },
        ],
        checklist: [],
        exclusions: [],
        needs_clarification: [],
      },
      changes: [],
      warnings: [],
    };

    const replyResponse = {
      ...initialResponse,
      changes: [
        {
          topic: 'deadline',
          type: 'contradiction',
          old: { value: '01-15', quote: 'Launch on 15 Jan' },
          new: { value: '01-01', quote: 'Actually we need it by 1 Jan' },
          resolution: null,
        },
      ],
    };

    vi.mocked(globalThis.fetch)
      .mockResolvedValueOnce(
        new Response(JSON.stringify(initialResponse), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(replyResponse), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    render(<App />);
    const composer = screen.getByLabelText(/Client request composer/i);
    await user.type(composer, 'Launch on 15 Jan');
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    await waitFor(() => {
      expect(screen.getByText(/Client replied\?/i)).toBeInTheDocument();
    });

    // Empty reply disables the Re-run review button
    const rerunButton = screen.getByRole('button', { name: /Re-run review/i });
    expect(rerunButton).toBeDisabled();

    // Enter reply and submit
    const replyBox = screen.getByLabelText(/Paste client reply/i);
    await user.type(replyBox, 'Actually we need it by 1 Jan');
    expect(screen.getByText('28 / 3000')).toBeInTheDocument();
    expect(rerunButton).toBeEnabled();

    await user.click(rerunButton);

    await waitFor(() => {
      expect(screen.getByText('Conflict')).toBeInTheDocument();
    });

    // Verify replies and raw previous were sent in the request body
    const secondCallBody = JSON.parse(vi.mocked(globalThis.fetch).mock.calls[1][1]?.body as string);
    expect(secondCallBody.request_text).toBe('Launch on 15 Jan');
    expect(secondCallBody.replies).toEqual(['Actually we need it by 1 Jan']);
    expect(secondCallBody.previous).toEqual(initialResponse);

    // Both quotes shown on the conflict card
    const conflictCard = screen.getByText('Conflict').closest('article')!;
    expect(within(conflictCard).getByText(/Quote: “Launch on 15 Jan”/i)).toBeInTheDocument();
    expect(
      within(conflictCard).getByText(/Quote: “Actually we need it by 1 Jan”/i),
    ).toBeInTheDocument();

    // Nothing is resolved automatically
    expect(screen.queryByText(/Resolved by you/i)).not.toBeInTheDocument();

    // Matching question is marked Answered with strike-through
    expect(screen.getByText('Answered')).toBeInTheDocument();
    expect(screen.getByText('Can you confirm the launch deadline?')).toHaveClass('line-through');

    // Clicking "Use new" resolves the conflict and updates the brief Deadline field
    await user.click(screen.getByRole('button', { name: /Use new/i }));
    expect(screen.getByText(/Resolved by you/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('01-01')).toBeInTheDocument();
  });

  it('shows clear empty state when backend returns no changes for a reply', async () => {
    const user = userEvent.setup();
    vi.mocked(globalThis.fetch)
      .mockResolvedValueOnce(
        new Response(JSON.stringify(BACKEND_ANALYZE_FIXTURE), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...BACKEND_ANALYZE_FIXTURE, changes: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    render(<App />);
    await user.type(screen.getByLabelText(/Client request composer/i), SAMPLE_REQUEST_TEXT);
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Paste client reply/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Paste client reply/i), 'Sounds good, thanks!');
    await user.click(screen.getByRole('button', { name: /Re-run review/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/No changes or contradictions were detected from this reply/i),
      ).toBeInTheDocument();
    });
  });
});

describe('ClientQuestionsSection (Step F4)', () => {
  it('preserves input order without re-sorting, shows Unblocks and scope_impact, and distinguishes P3 from P2', () => {
    render(
      <ClientQuestionsSection
        questions={[
          {
            id: 'q-p3',
            topic: 'content',
            priority: 'P3',
            text: 'Who writes the copy?',
            why: 'Avoids launch delays.',
            blocks: [],
            scope_impact: 'changes: timeline',
          },
          {
            id: 'q-p1',
            topic: 'goal',
            priority: 'P1',
            text: 'What should visitors be able to do?',
            why: 'Goal drives everything.',
            blocks: ['pages', 'features'],
            scope_impact: 'changes: pages, cost',
          },
          {
            id: 'q-p2',
            topic: 'style',
            priority: 'P2',
            text: 'Any reference sites?',
            why: 'Clarifies modern.',
            blocks: ['definition_of_done'],
            scope_impact: '',
          },
        ]}
        onCopyQuestions={vi.fn()}
      />,
    );

    const cards = screen.getAllByRole('article');
    expect(cards.map((c) => c.getAttribute('data-question-id'))).toEqual([
      'q-p3',
      'q-p1',
      'q-p2',
    ]);

    expect(screen.getByText('Unblocks: pages, features')).toBeInTheDocument();
    expect(screen.getByText('Unblocks: definition of done')).toBeInTheDocument();
    expect(screen.getByText('changes: pages, cost')).toBeInTheDocument();
    expect(screen.getByText('changes: timeline')).toBeInTheDocument();

    const p2Badge = screen.getByText('P2 · REFINEMENT').parentElement!;
    const p3Badge = screen.getByText('P3 · DETAIL').parentElement!;
    expect(p3Badge.className).not.toBe(p2Badge.className);
  });

  it('does not crash when blocks or scope_impact are missing', () => {
    render(
      <ClientQuestionsSection
        questions={[
          {
            id: 'q-minimal',
            topic: 'budget',
            priority: 'P1',
            text: 'What is your budget?',
            why: 'Bounds scope.',
            blocks: undefined as unknown as string[],
            scope_impact: undefined as unknown as string,
          },
        ]}
        onCopyQuestions={vi.fn()}
      />,
    );

    expect(screen.getByText('What is your budget?')).toBeInTheDocument();
    expect(screen.queryByText(/Unblocks:/i)).not.toBeInTheDocument();
  });

  it('supports edit, delete, reorder (up/down), and add controls', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <ClientQuestionsSection
        questions={[
          {
            id: 'q1',
            topic: 'goal',
            priority: 'P1',
            text: 'First question?',
            why: '',
            blocks: ['pages'],
            scope_impact: '',
          },
          {
            id: 'q2',
            topic: 'budget',
            priority: 'P2',
            text: 'Second question?',
            why: '',
            blocks: [],
            scope_impact: '',
          },
        ]}
        onCopyQuestions={vi.fn()}
        onQuestionsChange={onChange}
      />,
    );

    // Move second question up
    await user.click(screen.getByRole('button', { name: 'Move question 2 up' }));
    expect(onChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'q2' }),
      expect.objectContaining({ id: 'q1' }),
    ]);

    // Edit first question
    await user.click(screen.getByRole('button', { name: 'Edit question 1' }));
    const editInput = screen.getByLabelText('Edit question text 1');
    await user.clear(editInput);
    await user.type(editInput, 'Updated first question?');
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(onChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'q1', text: 'Updated first question?' }),
      expect.objectContaining({ id: 'q2' }),
    ]);

    // Delete second question
    await user.click(screen.getByRole('button', { name: 'Delete question 2' }));
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'q1' })]);

    // Add question
    await user.type(screen.getByLabelText('Add a follow-up question'), 'Third question?');
    await user.click(screen.getByRole('button', { name: /Add Question/i }));
    expect(onChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: 'q1' }),
      expect.objectContaining({ id: 'q2' }),
      expect.objectContaining({ text: 'Third question?', priority: 'P2' }),
    ]);
  });
});

describe('Export, Approve, and ShareView (Step F5)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
    window.location.hash = '';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    window.location.hash = '';
  });

  it('keeps To-be-confirmed items out of Confirmed Scope in exported markdown', () => {
    const md = formatBriefForCopy(DESIGN_SAMPLE_ANALYSIS.brief, DESIGN_SAMPLE_ANALYSIS.questions);
    const scopeSection = md.split('## Confirmed Scope')[1].split('## Explicit Exclusions')[0];

    expect(scopeSection).toContain('Core Website Deliverable');
    expect(scopeSection).not.toContain('To be confirmed');
    expect(scopeSection).not.toContain('Project goal');
    expect(scopeSection).not.toContain('Style');
  });

  it('round-trips a brief via lz-string share link without including extra fields', () => {
    const briefWithExtras = {
      ...DESIGN_SAMPLE_ANALYSIS.brief,
      originalRequest: 'SECRET ORIGINAL REQUEST',
    };
    const encoded = encodeBriefToSharePayload(briefWithExtras);
    const decoded = decodeBriefFromShareHash(`#/share/${encoded}`);

    expect(decoded.status).toBe('ok');
    if (decoded.status === 'ok') {
      expect(decoded.brief).toEqual(DESIGN_SAMPLE_ANALYSIS.brief);
      expect('originalRequest' in decoded.brief).toBe(false);
    }

    const url = buildShareUrl(DESIGN_SAMPLE_ANALYSIS.brief, 'https://briefready.example');
    expect(url.startsWith('https://briefready.example/#/share/')).toBe(true);
  });

  it('shows friendly error state with link back for bad share hashes', () => {
    const badResult = decodeBriefFromShareHash('#/share/!!!invalid!!!');
    expect(badResult.status).toBe('error');

    const emptyResult = decodeBriefFromShareHash('#/share/');
    expect(emptyResult.status).toBe('error');

    window.location.hash = '#/share/!!!invalid!!!';
    render(<App />);
    expect(screen.getByText(/Share link could not be opened/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to BriefReady/i })).toHaveAttribute('href', '#/');
  });

  it('renders ShareView strictly read-only with no inputs or edit buttons', () => {
    const { container } = render(<ShareView brief={DESIGN_SAMPLE_ANALYSIS.brief} />);

    expect(screen.getByText('Website Build — Discovery Brief')).toBeInTheDocument();
    expect(screen.getByText(SHARE_WARNING_TEXT)).toBeInTheDocument();
    expect(container.querySelectorAll('input, textarea, select')).toHaveLength(0);
    expect(container.querySelectorAll('button')).toHaveLength(0);
  });

  it('hides ExportBar in Draft, reveals it after Approve Brief, and confirms Download .md', async () => {
    const user = userEvent.setup();
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-md');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(BACKEND_ANALYZE_FIXTURE), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    render(<App />);
    await user.type(screen.getByLabelText(/Client request composer/i), SAMPLE_REQUEST_TEXT);
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    await waitFor(() => {
      expect(screen.getByText('Draft')).toBeInTheDocument();
    });

    // Hidden while in Draft
    expect(screen.queryByTestId('export-bar')).not.toBeInTheDocument();

    // Approve reveals ExportBar with privacy warning
    await user.click(screen.getByRole('button', { name: /Approve Brief/i }));
    expect(screen.getByTestId('export-bar')).toBeInTheDocument();
    expect(screen.getByText(SHARE_WARNING_TEXT)).toBeInTheDocument();

    // Download .md creates Blob URL, revokes it, and flashes Downloaded with aria-live
    await user.click(screen.getByRole('button', { name: /Download \.md/i }));
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-md');
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Downloaded/i })).toBeInTheDocument();

    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    anchorClickSpy.mockRestore();
  });
});

describe('Usability & error states (Step F6)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('links empty-input validation message to Generate Brief via aria-describedby and role=alert', async () => {
    const user = userEvent.setup();
    render(<App />);

    const submitBtn = screen.getByRole('button', { name: /Generate Brief/i });
    await user.click(submitBtn);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Enter a client request or load an example/i);
    expect(submitBtn).toHaveAttribute('aria-describedby', alert.id);
    expect(screen.getByLabelText(/Client request composer/i)).toHaveAttribute(
      'aria-describedby',
      alert.id,
    );
  });

  it('turns counter red and disables Generate Brief when input exceeds 5000 chars', () => {
    render(<App />);
    const textarea = screen.getByLabelText(/Client request composer/i);
    const submitBtn = screen.getByRole('button', { name: /Generate Brief/i });

    fireEvent.change(textarea, { target: { value: 'x'.repeat(5001) } });

    const counter = screen.getByText('5001 / 5000');
    expect(counter.className).toContain('text-missing');
    expect(submitBtn).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/exceeds the 5000 character limit/i);
  });

  it('Retry re-sends the exact same request text after a backend failure', async () => {
    const user = userEvent.setup();
    vi.mocked(globalThis.fetch)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(BACKEND_ANALYZE_FIXTURE), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    render(<App />);
    await user.click(screen.getByRole('button', { name: /Vague website request/i }));
    await user.click(screen.getByRole('button', { name: /Generate Brief/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/Live Verified/i)).toBeInTheDocument();
    });

    const firstBody = JSON.parse(vi.mocked(globalThis.fetch).mock.calls[0][1]?.body as string);
    const secondBody = JSON.parse(vi.mocked(globalThis.fetch).mock.calls[1][1]?.body as string);
    expect(firstBody).toEqual({ request_text: 'Build a modern website quickly.' });
    expect(secondBody).toEqual({ request_text: 'Build a modern website quickly.' });
  });
});

describe('EvidenceThread (Step V2)', () => {
  const originalMatchMedia = window.matchMedia;
  const originalRAF = window.requestAnimationFrame;
  const originalCAF = window.cancelAnimationFrame;

  beforeEach(() => {
    let tick = 0;
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      tick += 700;
      cb(tick);
      return 1;
    };
    window.cancelAnimationFrame = () => {};
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    window.requestAnimationFrame = originalRAF;
    window.cancelAnimationFrame = originalCAF;
  });

  function mockDesktopMatchMedia(isDesktop: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('1024px') ? isDesktop : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
  }

  function renderWorkspace(reduceMotion = false) {
    return render(
      <AnalysisWorkspace
        analysis={DESIGN_SAMPLE_ANALYSIS}
        editedBrief={DESIGN_SAMPLE_ANALYSIS.brief}
        editedQuestions={DESIGN_SAMPLE_ANALYSIS.questions}
        checkedItems={{}}
        customDeliverables={[]}
        hasEdits={false}
        isBriefApproved={false}
        reduceMotion={reduceMotion}
        replies={[]}
        draftReply=""
        resolutions={{}}
        isSubmittingReply={false}
        replyError={null}
        onBriefChange={vi.fn()}
        onQuestionsChange={vi.fn()}
        onToggleCheck={vi.fn()}
        onAddDeliverable={vi.fn()}
        onRemoveDeliverable={vi.fn()}
        onResetBrief={vi.fn()}
        onCopyBrief={vi.fn()}
        onCopyQuestions={vi.fn()}
        onApproveBrief={vi.fn()}
        onBackToDraft={vi.fn()}
        onDraftReplyChange={vi.fn()}
        onSubmitReply={vi.fn()}
        onResolveChange={vi.fn()}
      />,
    );
  }

  it('draws exactly 1 aria-hidden pointer-events:none thread on hover/focus in desktop layout', async () => {
    const user = userEvent.setup();
    mockDesktopMatchMedia(true);
    const { container } = renderWorkspace(false);

    const modernBtn = screen.getByRole('button', { name: /modern \(Unclear evidence link\)/i });
    const splitSection = container.querySelector('#evidence-split')!;

    await user.hover(modernBtn);
    expect(splitSection).toHaveAttribute('data-active-claim-id', 'modern');

    const thread = await screen.findByTestId('evidence-thread');
    expect(thread).toHaveAttribute('aria-hidden', 'true');
    expect(thread.style.pointerEvents).toBe('none');
    expect(thread.querySelectorAll('path')).toHaveLength(1);
    expect(thread.querySelector('filter')).not.toBeNull();

    // Keyboard focus moves the single thread to "quickly"
    const quicklyBtn = screen.getByRole('button', { name: /quickly \(Unclear evidence link\)/i });
    fireEvent.focus(quicklyBtn);
    expect(splitSection).toHaveAttribute('data-active-claim-id', 'quickly');
    const updatedThread = await screen.findByTestId('evidence-thread');
    expect(updatedThread).toHaveAttribute('data-active-claim-id', 'quickly');
    expect(updatedThread.querySelectorAll('path')).toHaveLength(1);
  });

  it('omits glow filter and draw-in animation when reduceMotion is true', async () => {
    const user = userEvent.setup();
    mockDesktopMatchMedia(true);
    renderWorkspace(true);

    await user.hover(screen.getByRole('button', { name: /modern \(Unclear evidence link\)/i }));
    const thread = await screen.findByTestId('evidence-thread');
    expect(thread.querySelector('filter')).toBeNull();
    expect(screen.getByTestId('evidence-thread-path').getAttribute('class')).toBeNull();
  });

  it('does not render any thread overlay in stacked mobile layout', async () => {
    const user = userEvent.setup();
    mockDesktopMatchMedia(false);
    renderWorkspace(false);

    await user.hover(screen.getByRole('button', { name: /modern \(Unclear evidence link\)/i }));
    expect(screen.queryByTestId('evidence-thread')).not.toBeInTheDocument();
  });
});

describe('Analysis prism (Step V3)', () => {
  it('announces only the current stage label via aria-live=polite across stages 1-4', () => {
    const { rerender } = render(
      <ProcessingOverlay
        stage={1}
        requestPreview="Build a modern website quickly."
        onCancel={vi.fn()}
      />,
    );

    const checkStage = (label: string, other: string) => {
      const live = screen.getByTestId('current-stage-announcement');
      expect(live).toHaveAttribute('aria-live', 'polite');
      expect(live).toHaveTextContent(label);
      expect(live.textContent).not.toContain(other);
      expect(live.textContent).not.toContain('%');
    };

    checkStage('Reading the wording', 'Checking quotes');

    rerender(
      <ProcessingOverlay stage={2} requestPreview="Build a modern website quickly." onCancel={vi.fn()} />,
    );
    checkStage('Checking quotes', 'Finding missing decisions');

    rerender(
      <ProcessingOverlay stage={3} requestPreview="Build a modern website quickly." onCancel={vi.fn()} />,
    );
    checkStage('Finding missing decisions', 'Building your brief');

    rerender(
      <ProcessingOverlay stage={4} requestPreview="Build a modern website quickly." onCancel={vi.fn()} />,
    );
    checkStage('Building your brief', 'Reading the wording');
  });

  it('shows slow notice after 10 s while keeping the prism active', () => {
    render(
      <ProcessingOverlay
        stage={4}
        isSlow
        requestPreview="Build a modern website quickly."
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByText('Still working. The AI is slow right now.')).toBeInTheDocument();
    expect(screen.getByTestId('prism-svg')).toHaveAttribute('data-active-beams', '4');
  });

  it('settles to a single amber beam and warning text in rules_only mode', () => {
    render(
      <ProcessingOverlay
        stage={4}
        settledMode="rules_only"
        rulesWarning="Rules-only fallback active."
        requestPreview="Build a modern website quickly."
        onCancel={vi.fn()}
      />,
    );

    const svg = screen.getByTestId('prism-svg');
    expect(svg).toHaveAttribute('data-beam-mode', 'rules_only');
    expect(svg).toHaveAttribute('data-active-beams', '1');
    const beams = screen.getAllByTestId('prism-beam');
    expect(beams).toHaveLength(1);
    expect(beams[0].querySelector('path')).toHaveAttribute('stroke', '#FFBE69');
    expect(screen.getByText('Rules-only fallback active.')).toBeInTheDocument();
  });

  it('renders a static prism with no animated SVG/CSS elements when reduceMotion is true', () => {
    const { container } = render(
      <ProcessingOverlay
        stage={2}
        reduceMotion
        requestPreview="Build a modern website quickly."
        onCancel={vi.fn()}
      />,
    );

    expect(container.querySelectorAll('animateMotion')).toHaveLength(0);
    expect(container.querySelectorAll('animate')).toHaveLength(0);
    expect(container.querySelectorAll('.prism-beam-scan')).toHaveLength(0);
    expect(container.querySelectorAll('.trail-animate, .trail-animate-slow, .orb-drift')).toHaveLength(0);
  });
});

describe('Decision motion (Step V4)', () => {
  it('toggles Approve badge text Draft -> Approved with seal pulse (disabled under reduceMotion)', () => {
    const { rerender } = render(
      <EditableBriefSection
        brief={DESIGN_SAMPLE_ANALYSIS.brief}
        questions={DESIGN_SAMPLE_ANALYSIS.questions}
        checkedItems={{}}
        customDeliverables={[]}
        hasEdits={false}
        isApproved={false}
        reduceMotion={false}
        onChange={vi.fn()}
        onToggleCheck={vi.fn()}
        onAddDeliverable={vi.fn()}
        onRemoveDeliverable={vi.fn()}
        onReset={vi.fn()}
        onCopyBrief={vi.fn()}
        onApprove={vi.fn()}
        onBackToDraft={vi.fn()}
      />,
    );

    expect(screen.getByTestId('brief-status-badge')).toHaveTextContent('Draft');

    rerender(
      <EditableBriefSection
        brief={DESIGN_SAMPLE_ANALYSIS.brief}
        questions={DESIGN_SAMPLE_ANALYSIS.questions}
        checkedItems={{}}
        customDeliverables={[]}
        hasEdits={false}
        isApproved
        reduceMotion={false}
        onChange={vi.fn()}
        onToggleCheck={vi.fn()}
        onAddDeliverable={vi.fn()}
        onRemoveDeliverable={vi.fn()}
        onReset={vi.fn()}
        onCopyBrief={vi.fn()}
        onApprove={vi.fn()}
        onBackToDraft={vi.fn()}
      />,
    );

    const approvedBadge = screen.getByTestId('brief-status-badge');
    expect(approvedBadge).toHaveTextContent('Approved');
    expect(approvedBadge.className).toContain('approve-seal-pulse');

    rerender(
      <EditableBriefSection
        brief={DESIGN_SAMPLE_ANALYSIS.brief}
        questions={DESIGN_SAMPLE_ANALYSIS.questions}
        checkedItems={{}}
        customDeliverables={[]}
        hasEdits={false}
        isApproved
        reduceMotion
        onChange={vi.fn()}
        onToggleCheck={vi.fn()}
        onAddDeliverable={vi.fn()}
        onRemoveDeliverable={vi.fn()}
        onReset={vi.fn()}
        onCopyBrief={vi.fn()}
        onApprove={vi.fn()}
        onBackToDraft={vi.fn()}
      />,
    );

    expect(screen.getByTestId('brief-status-badge')).toHaveTextContent('Approved');
    expect(screen.getByTestId('brief-status-badge').className).not.toContain('approve-seal-pulse');
  });

  it('CompletenessCountUp ends on the exact final value', async () => {
    render(<CompletenessCountUp stated={3} total={7} reduceMotion={false} />);
    await waitFor(() => {
      expect(screen.getByTestId('completeness-stated')).toHaveTextContent(
        '3 of 7 key decisions stated',
      );
    });
  });

  it('CompletenessCountUp shows final value immediately when reduceMotion is true', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    render(<CompletenessCountUp stated={4} total={8} reduceMotion />);

    expect(screen.getByTestId('completeness-stated')).toHaveTextContent(
      '4 of 8 key decisions stated',
    );
    expect(rafSpy).not.toHaveBeenCalled();
    rafSpy.mockRestore();
  });

  it('question reorder keeps exact order of ids in state', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <ClientQuestionsSection
        questions={[
          { id: 'q1', topic: 'goal', priority: 'P1', text: 'Q1?', why: '', blocks: [], scope_impact: '' },
          { id: 'q2', topic: 'budget', priority: 'P2', text: 'Q2?', why: '', blocks: [], scope_impact: '' },
          { id: 'q3', topic: 'pages', priority: 'P3', text: 'Q3?', why: '', blocks: [], scope_impact: '' },
        ]}
        onCopyQuestions={vi.fn()}
        onQuestionsChange={onChange}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Move question 3 up' }));
    const nextOrder = (onChange.mock.calls[0][0] as { id: string }[]).map((q) => q.id);
    expect(nextOrder).toEqual(['q1', 'q3', 'q2']);
  });
});

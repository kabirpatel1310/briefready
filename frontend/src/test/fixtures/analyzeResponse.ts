import type { RawAnalyzeResponse } from '../../types/brief';

export const SAMPLE_REQUEST_TEXT =
  'Create a B2B product landing page for our analytics tool. Do not include user login.';

export const BACKEND_ANALYZE_FIXTURE: RawAnalyzeResponse = {
  mode: 'rules_only',
  request_type: 'website',
  completeness: { stated: 1, total: 5 },
  claims: [
    {
      id: 'c1',
      topic: 'deliverable',
      label: 'confirmed',
      text: 'B2B product landing page requested.',
      quote: 'B2B product landing page',
      start: 9,
      end: 33,
      reason: 'Explicitly names the core deliverable.',
      confidence: 0.92,
    },
    {
      id: 'c2',
      topic: 'style',
      label: 'unclear',
      text: 'Analytics tool scope is unclear.',
      quote: 'analytics tool',
      start: 42,
      end: 56,
      reason: 'Does not specify which tool features to showcase.',
      confidence: 0.65,
    },
  ],
  excluded: [
    {
      id: 'e1',
      topic: 'accounts',
      label: 'excluded',
      text: 'No user login flow.',
      quote: 'Do not include user login',
      start: 58,
      end: 83,
      reason: 'Explicitly ruled out by the client.',
      confidence: 0.95,
    },
  ],
  missing: [
    {
      topic: 'budget',
      importance: 'high',
      reason: 'No budget range provided.',
    },
    {
      topic: 'definition_of_done',
      importance: 'medium',
      reason: 'No acceptance criteria or launch sign-off stated.',
    },
  ],
  vague_terms: [
    {
      term: 'analytics tool',
      start: 42,
      end: 56,
      ask: 'Which core capabilities of the analytics tool should the page highlight?',
    },
  ],
  questions: [
    {
      id: 'q1',
      topic: 'budget',
      text: 'What is your budget range for this project?',
      priority: 1,
      why: 'Bounds design and development scope.',
      blocks: ['features'],
      scope_impact: 'Determines scope tier.',
    },
    {
      id: 'q2',
      topic: 'style',
      text: 'Which analytics features should appear on the page?',
      priority: 2,
      why: 'Determines section structure and copy.',
      blocks: ['content'],
      scope_impact: 'Sets page structure.',
    },
    {
      id: 'q3',
      topic: 'definition_of_done',
      text: 'What counts as done for launch sign-off?',
      priority: 3,
      why: 'Prevents scope drift at handoff.',
      blocks: [],
      scope_impact: 'Aligns acceptance criteria.',
    },
  ],
  brief: {
    title: 'Website project brief',
    fields: [
      {
        name: 'Deliverable',
        value: 'B2B product landing page',
        status: 'confirmed',
        quote: 'B2B product landing page',
      },
      {
        name: 'Budget',
        value: 'To be confirmed',
        status: 'missing',
        quote: null,
      },
      {
        name: 'Style',
        value: 'To be confirmed',
        status: 'unclear',
        quote: null,
      },
    ],
    checklist: [
      {
        item: 'B2B product landing page',
        status: 'confirmed',
      },
    ],
    exclusions: [
      {
        topic: 'accounts',
        text: 'No user login flow.',
        quote: 'Do not include user login',
        status: 'excluded',
      },
    ],
    needs_clarification: [
      {
        topic: 'style',
        note: "'analytics tool' needs clarification (Does not specify which tool features to showcase.)",
      },
    ],
  },
  changes: [
    {
      topic: 'budget',
      type: 'new_info',
      old: null,
      new: { value: '$5k', quote: 'around $5k' },
      resolution: null,
    },
  ],
  warnings: ['AI analysis unavailable. Showing rule-based fallback results.'],
};

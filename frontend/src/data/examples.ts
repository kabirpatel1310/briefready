import type { AnalysisResult } from '../types/brief';

export interface ExampleRequest {
  id: string;
  label: string;
  accent: 'confirmed' | 'unclear' | 'excluded';
  text: string;
}

/**
 * Composer example prompts taken directly from the BriefReady design references.
 */
export const EXAMPLE_REQUESTS: ExampleRequest[] = [
  {
    id: 'vague-website',
    label: 'Vague website request',
    accent: 'confirmed',
    text: 'Build a modern website quickly.',
  },
  {
    id: 'hedged-requirement',
    label: 'Hedged requirement',
    accent: 'unclear',
    text: 'We probably need an e-commerce store, maybe with a blog if budget allows, ideally by next month.',
  },
  {
    id: 'explicit-exclusion',
    label: 'Explicit exclusion',
    accent: 'excluded',
    text: 'Create a B2B product landing page for our analytics tool. Do not include user login, pricing tables, or a chatbot.',
  },
];

/**
 * Static design-reference sample ONLY for explicitly labeled UI preview.
 * NEVER returned by the API client or used as a silent fallback for failed requests.
 * Matches AnalysisWorkspaceCinematic.html verbatim.
 */
export const DESIGN_SAMPLE_ANALYSIS: AnalysisResult = {
  source: 'sample',
  requestLabel: 'Website Build — Design Reference Sample',
  originalRequest: 'Build a modern website quickly.',
  mode: 'rules_only',
  request_type: 'website',
  completeness: { stated: 1, total: 5 },
  claims: [
    {
      id: 'website',
      topic: 'deliverable',
      status: 'confirmed',
      title: 'Website is requested.',
      quote: 'website',
      start: 15,
      end: 22,
      reason: 'Names the core deliverable explicitly.',
      confidence: 0.9,
    },
    {
      id: 'modern',
      topic: 'style',
      status: 'unclear',
      title: 'Style is described as modern.',
      quote: 'modern',
      start: 8,
      end: 14,
      reason: 'Subjective aesthetic label with no concrete reference or direction.',
      confidence: 0.7,
    },
    {
      id: 'quickly',
      topic: 'deadline',
      status: 'unclear',
      title: 'Timing is described as quickly.',
      quote: 'quickly',
      start: 23,
      end: 30,
      reason: 'No target launch date or delivery milestone was given.',
      confidence: 0.7,
    },
  ],
  missing: [
    {
      id: 'missing-goal',
      topic: 'goal',
      status: 'missing',
      title: 'Missing: goal',
      importance: 'high',
      reason: 'No visitor action or business objective stated.',
    },
    {
      id: 'missing-pages',
      topic: 'pages',
      status: 'missing',
      title: 'Missing: pages',
      importance: 'high',
      reason: 'No sitemap, sections, or page count specified.',
    },
    {
      id: 'missing-content',
      topic: 'content',
      status: 'missing',
      title: 'Missing: content',
      importance: 'medium',
      reason: 'No copy, media, or brand asset ownership defined.',
    },
    {
      id: 'missing-budget',
      topic: 'budget',
      status: 'missing',
      title: 'Missing: budget',
      importance: 'high',
      reason: 'No budget tier or financial constraint mentioned.',
    },
  ],
  vague_terms: [
    { term: 'modern', start: 8, end: 14, ask: 'What reference sites represent "modern"?' },
    { term: 'quickly', start: 23, end: 30, ask: 'What is the target launch date?' },
  ],
  brief: {
    title: 'Website Build — Discovery Brief',
    fields: [
      {
        name: 'Deliverable',
        value: 'Core Website Deliverable',
        status: 'confirmed',
        quote: 'website',
      },
      {
        name: 'Project goal',
        value: 'To be confirmed',
        status: 'missing',
        quote: null,
      },
      {
        name: 'Required pages',
        value: 'To be confirmed',
        status: 'missing',
        quote: null,
      },
      {
        name: 'Content scope',
        value: 'To be confirmed',
        status: 'missing',
        quote: null,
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
      {
        name: 'Timeline',
        value: 'To be confirmed',
        status: 'unclear',
        quote: null,
      },
    ],
    checklist: [
      {
        item: 'Core website build',
        status: 'confirmed',
      },
    ],
    exclusions: [],
    needs_clarification: [
      {
        topic: 'style',
        note: "'modern' needs clarification (Subjective aesthetic label with no concrete reference or direction.)",
      },
      {
        topic: 'deadline',
        note: "'quickly' needs clarification (No target launch date or delivery milestone was given.)",
      },
    ],
  },
  questions: [
    {
      id: 'q-goal',
      topic: 'goal',
      priority: 'P1',
      text: 'What should visitors be able to do?',
      why: 'The project goal determines the pages and required features.',
      blocks: ['pages', 'features'],
      scope_impact: 'Determines core site scope.',
    },
    {
      id: 'q-pages',
      topic: 'pages',
      priority: 'P1',
      text: 'Which specific pages or sections are required for launch?',
      why: 'Defines information architecture and development effort.',
      blocks: ['content'],
      scope_impact: 'Defines page count and effort.',
    },
    {
      id: 'q-timeline-budget',
      topic: 'budget',
      priority: 'P1',
      text: 'What is your target launch date and budget range?',
      why: 'Replaces "quickly" with a firm milestone and bounds technical scope.',
      blocks: [],
      scope_impact: 'Bounds scope and schedule.',
    },
    {
      id: 'q-style',
      topic: 'style',
      priority: 'P2',
      text: 'Can you share 2–3 reference websites that represent "modern" to you?',
      why: 'Replaces subjective style adjectives with concrete visual benchmarks.',
      blocks: [],
      scope_impact: 'Clarifies design direction.',
    },
  ],
  changes: [],
  warnings: [],
};

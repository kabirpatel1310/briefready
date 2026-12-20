import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from 'lz-string';
import type {
  BriefField,
  ChecklistItem,
  ClarificationItem,
  ExclusionItem,
  ProjectBriefData,
  RequirementStatus,
  TopicType,
} from '../types/brief';

export const SHARE_HASH_PREFIX = '#/share/';

export const SHARE_WARNING_TEXT =
  'The brief is inside the link. Anyone with the link can read it. Nothing is stored on our server.';

const VALID_STATUSES = new Set<RequirementStatus>([
  'confirmed',
  'unclear',
  'missing',
  'excluded',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Strips anything outside the approved brief fields so original request text,
 * claims, replies, and raw backend responses never enter the share URL.
 */
export function pickShareableBrief(brief: ProjectBriefData): ProjectBriefData {
  return {
    title: brief.title,
    fields: brief.fields.map((f) => ({
      name: f.name,
      value: f.value,
      status: f.status,
      quote: f.quote ?? null,
    })),
    checklist: brief.checklist.map((c) => ({
      item: c.item,
      status: 'confirmed',
    })),
    exclusions: brief.exclusions.map((e) => ({
      topic: e.topic,
      text: e.text,
      quote: e.quote,
      status: 'excluded',
    })),
    needs_clarification: brief.needs_clarification.map((n) => ({
      topic: n.topic,
      note: n.note,
    })),
  };
}

export function encodeBriefToSharePayload(brief: ProjectBriefData): string {
  return compressToEncodedURIComponent(JSON.stringify(pickShareableBrief(brief)));
}

export function buildShareUrl(brief: ProjectBriefData, origin?: string): string {
  const baseOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${baseOrigin}/${SHARE_HASH_PREFIX}${encodeBriefToSharePayload(brief)}`;
}

export function validateSharedBrief(value: unknown): ProjectBriefData | null {
  if (!isRecord(value)) return null;
  if (typeof value.title !== 'string') return null;
  if (!Array.isArray(value.fields)) return null;
  if (!Array.isArray(value.checklist)) return null;
  if (!Array.isArray(value.exclusions)) return null;
  if (!Array.isArray(value.needs_clarification)) return null;

  const fields: BriefField[] = [];
  for (const raw of value.fields) {
    if (!isRecord(raw)) return null;
    if (typeof raw.name !== 'string' || typeof raw.value !== 'string') return null;
    if (typeof raw.status !== 'string' || !VALID_STATUSES.has(raw.status as RequirementStatus)) {
      return null;
    }
    if (raw.quote !== null && raw.quote !== undefined && typeof raw.quote !== 'string') {
      return null;
    }
    fields.push({
      name: raw.name,
      value: raw.value,
      status: raw.status as RequirementStatus,
      quote: raw.quote ?? null,
    });
  }

  const checklist: ChecklistItem[] = [];
  for (const raw of value.checklist) {
    if (!isRecord(raw)) return null;
    if (typeof raw.item !== 'string' || raw.status !== 'confirmed') return null;
    checklist.push({ item: raw.item, status: 'confirmed' });
  }

  const exclusions: ExclusionItem[] = [];
  for (const raw of value.exclusions) {
    if (!isRecord(raw)) return null;
    if (
      typeof raw.topic !== 'string' ||
      typeof raw.text !== 'string' ||
      typeof raw.quote !== 'string' ||
      raw.status !== 'excluded'
    ) {
      return null;
    }
    exclusions.push({
      topic: raw.topic as TopicType,
      text: raw.text,
      quote: raw.quote,
      status: 'excluded',
    });
  }

  const needs_clarification: ClarificationItem[] = [];
  for (const raw of value.needs_clarification) {
    if (!isRecord(raw)) return null;
    if (typeof raw.topic !== 'string' || typeof raw.note !== 'string') return null;
    needs_clarification.push({
      topic: raw.topic as TopicType,
      note: raw.note,
    });
  }

  return {
    title: value.title,
    fields,
    checklist,
    exclusions,
    needs_clarification,
  };
}

export type DecodeShareResult =
  | { status: 'none' }
  | { status: 'ok'; brief: ProjectBriefData }
  | { status: 'error'; message: string };

export function decodeBriefFromShareHash(hash: string): DecodeShareResult {
  if (!hash.startsWith(SHARE_HASH_PREFIX)) {
    return { status: 'none' };
  }

  const encoded = hash.slice(SHARE_HASH_PREFIX.length).trim();
  if (!encoded) {
    return {
      status: 'error',
      message: 'This share link is incomplete or missing its encoded brief.',
    };
  }

  try {
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) {
      return {
        status: 'error',
        message: 'Could not decode this share link. It may be corrupted or truncated.',
      };
    }
    const parsed: unknown = JSON.parse(json);
    const brief = validateSharedBrief(parsed);
    if (!brief) {
      return {
        status: 'error',
        message: 'This share link does not contain a valid BriefReady project brief.',
      };
    }
    return { status: 'ok', brief };
  } catch {
    return {
      status: 'error',
      message: 'Could not read this share link. It may be corrupted or truncated.',
    };
  }
}

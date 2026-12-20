export type TopicType =
  | 'deliverable'
  | 'goal'
  | 'audience'
  | 'pages'
  | 'features'
  | 'content'
  | 'style'
  | 'deadline'
  | 'budget'
  | 'platform'
  | 'hosting'
  | 'maintenance'
  | 'payments'
  | 'accounts'
  | 'integrations'
  | 'definition_of_done'
  | 'exclusions';

export type RequirementStatus = 'confirmed' | 'unclear' | 'missing' | 'excluded';
export type ClaimLabel = 'confirmed' | 'unclear' | 'excluded';
export type RequestType = 'website' | 'app' | 'design' | 'other';
export type AnalysisMode = 'llm' | 'rules_only';
export type ImportanceLevel = 'high' | 'medium' | 'low';
export type ChangeType = 'contradiction' | 'update' | 'new_info';
export type QuestionPriority = 'P1' | 'P2' | 'P3';

// --- Exact backend contract shapes (backend/app/models.py) ---

export interface RawCompleteness {
  stated: number;
  total: number;
}

export interface RawClaim {
  id: string;
  topic: TopicType;
  label: ClaimLabel;
  text: string;
  quote: string;
  start: number;
  end: number;
  reason: string;
  confidence: number;
}

export interface RawMissingItem {
  topic: TopicType;
  importance: ImportanceLevel;
  reason: string;
}

export interface RawVagueTerm {
  term: string;
  start: number;
  end: number;
  ask: string;
}

export interface RawQuestion {
  id: string;
  topic: TopicType;
  text: string;
  priority: number;
  why: string;
  blocks: string[];
  scope_impact: string;
}

export interface BriefField {
  name: string;
  value: string;
  status: RequirementStatus;
  quote: string | null;
}

export interface ChecklistItem {
  item: string;
  status: 'confirmed';
}

export interface ExclusionItem {
  topic: TopicType;
  text: string;
  quote: string;
  status: 'excluded';
}

export interface ClarificationItem {
  topic: TopicType;
  note: string;
}

export interface ProjectBriefData {
  title: string;
  fields: BriefField[];
  checklist: ChecklistItem[];
  exclusions: ExclusionItem[];
  needs_clarification: ClarificationItem[];
}

export interface ChangeValue {
  value: string;
  quote: string | null;
}

export interface ChangeItem {
  topic: TopicType;
  type: ChangeType;
  old: ChangeValue | null;
  new: ChangeValue;
  resolution: string | null;
}

export type ChangeResolutionChoice = 'old' | 'new' | 'edited';

export interface ChangeResolution {
  choice: ChangeResolutionChoice;
  value: string;
}

export interface RawAnalyzeResponse {
  mode: AnalysisMode;
  request_type: RequestType;
  completeness: RawCompleteness;
  claims?: RawClaim[];
  excluded?: RawClaim[];
  missing?: RawMissingItem[];
  vague_terms?: RawVagueTerm[];
  questions?: RawQuestion[];
  brief?: ProjectBriefData;
  changes?: ChangeItem[];
  warnings?: string[];
}

export interface AnalyzeRequestPayload {
  request_text: string;
  replies?: string[];
  previous?: RawAnalyzeResponse;
}

// --- Frontend normalized model ---

export interface EvidenceClaim {
  id: string;
  topic?: TopicType;
  status: ClaimLabel;
  title: string;
  quote: string;
  start: number;
  end: number;
  reason: string;
  confidence: number;
}

export interface MissingEvidenceItem {
  id: string;
  topic: TopicType;
  status: 'missing';
  title: string;
  importance: ImportanceLevel;
  reason: string;
}

export interface ClientQuestion {
  id: string;
  topic: TopicType;
  priority: QuestionPriority;
  text: string;
  why: string;
  blocks: string[];
  scope_impact: string;
}

export interface AnalysisResult {
  /** 'live' when returned from the backend API; 'sample' for the static design preview */
  source: 'live' | 'sample';
  requestLabel: string;
  originalRequest: string;
  mode: AnalysisMode;
  request_type: RequestType;
  completeness: RawCompleteness;
  /** Merged claims + top-level excluded items from the backend */
  claims: EvidenceClaim[];
  /** Separate missing topics list */
  missing: MissingEvidenceItem[];
  vague_terms: RawVagueTerm[];
  questions: ClientQuestion[];
  brief: ProjectBriefData;
  changes: ChangeItem[];
  warnings: string[];
  /** Exact raw JSON returned by POST /analyze (never mutated) */
  rawResponse?: RawAnalyzeResponse;
  analyzedAt?: string;
}

export type AppView = 'composer' | 'processing' | 'workspace' | 'states';

export interface AnalysisErrorState {
  title: string;
  message: string;
  detail?: string;
  statusCode?: number;
}

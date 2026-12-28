"""Pydantic v2 models matching BriefReady API contract (Section 5)."""

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field, field_validator

TopicType = Literal[
    "deliverable",
    "goal",
    "audience",
    "pages",
    "features",
    "content",
    "style",
    "deadline",
    "budget",
    "platform",
    "hosting",
    "maintenance",
    "payments",
    "accounts",
    "integrations",
    "definition_of_done",
    "exclusions",
]

LabelType = Literal["confirmed", "unclear", "missing", "excluded"]
ClaimLabelType = Literal["confirmed", "unclear", "excluded"]
RequestType = Literal["website", "app", "design", "other"]
ImportanceType = Literal["high", "medium", "low"]
ChangeType = Literal["contradiction", "update", "new_info"]


class AnalyzeRequest(BaseModel):
    """Input payload for POST /analyze."""

    request_text: str = Field(..., min_length=1, max_length=5000)
    replies: Optional[list[str]] = Field(default=None, max_length=5)
    previous: Optional[dict[str, Any]] = None

    @field_validator("request_text")
    @classmethod
    def validate_request_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("request_text must not be empty or whitespace only.")
        if len(value) > 5000:
            raise ValueError("request_text must be at most 5000 characters.")
        return value

    @field_validator("replies")
    @classmethod
    def validate_replies(cls, values: Optional[list[str]]) -> Optional[list[str]]:
        if values is None:
            return None
        if len(values) > 5:
            raise ValueError("At most 5 replies are allowed.")
        cleaned: list[str] = []
        for idx, item in enumerate(values):
            if not isinstance(item, str) or not item.strip():
                raise ValueError(f"replies[{idx}] must be a non-empty string.")
            if len(item) > 3000:
                raise ValueError(f"replies[{idx}] must be at most 3000 characters.")
            cleaned.append(item)
        return cleaned


class Completeness(BaseModel):
    """How many required topics have been stated vs total required topics."""

    stated: int = Field(ge=0)
    total: int = Field(ge=0)


class Claim(BaseModel):
    """Evidence-backed requirement claim extracted from request_text."""

    id: str
    topic: TopicType
    label: ClaimLabelType
    text: str
    quote: str
    start: int = Field(ge=0)
    end: int = Field(ge=1)
    reason: str
    confidence: float = Field(ge=0.0, le=1.0)


class MissingItem(BaseModel):
    """A required topic not covered by any claim or exclusion."""

    topic: TopicType
    importance: ImportanceType
    reason: str


class VagueTerm(BaseModel):
    """An ambiguous or subjective term found in the request."""

    term: str
    start: int = Field(ge=0)
    end: int = Field(ge=1)
    ask: str


class Question(BaseModel):
    """Dependency-ranked clarifying question for the client."""

    id: str
    topic: TopicType
    text: str
    priority: int = Field(ge=1)
    why: str
    blocks: list[str] = Field(default_factory=list)
    scope_impact: str = ""
    impact: Optional[dict[str, str]] = None
    explanation: str = ""
    subtopic: str = ""
    resolves: str = ""
    required_for_readiness: bool = True
    coverage_status: str = "missing"


class ImpactRequest(BaseModel):
    """Input payload for POST /impact."""

    requirements: list[dict[str, Any]] = Field(default_factory=list)
    change: dict[str, Any]


class ImpactResponse(BaseModel):
    """Output payload for POST /impact."""

    affects: list[dict[str, Any]] = Field(default_factory=list)
    summary: str = ""


class BriefField(BaseModel):
    """Single deterministic field in the generated project brief."""

    name: str
    value: str
    status: LabelType
    quote: Optional[str] = None


class ChecklistItem(BaseModel):
    """Deliverable or feature checklist entry backed by a confirmed claim."""

    item: str
    status: Literal["confirmed"] = "confirmed"


class ExclusionItem(BaseModel):
    """Explicitly excluded requirement entry."""

    topic: TopicType
    text: str
    quote: str
    status: Literal["excluded"] = "excluded"


class ClarificationItem(BaseModel):
    """Unclear item surfaced in the brief for client follow-up."""

    topic: TopicType
    note: str


class Brief(BaseModel):
    """Deterministic project brief built exclusively from validated claims."""

    title: str
    fields: list[BriefField] = Field(default_factory=list)
    checklist: list[ChecklistItem] = Field(default_factory=list)
    exclusions: list[ExclusionItem] = Field(default_factory=list)
    needs_clarification: list[ClarificationItem] = Field(default_factory=list)


class ChangeValue(BaseModel):
    """Old or new value and quote for a tracked change across client replies."""

    value: str
    quote: Optional[str] = None


class Change(BaseModel):
    """Contradiction, update, or new info detected when replies/previous are sent."""

    topic: TopicType
    type: ChangeType
    old: Optional[ChangeValue] = None
    new: ChangeValue
    resolution: Optional[str] = None


class ReadinessRequest(BaseModel):
    """Input payload for POST /readiness."""

    claims: list[Any] = Field(default_factory=list)
    excluded: list[Any] = Field(default_factory=list)
    missing: list[Any] = Field(default_factory=list)
    questions: list[Any] = Field(default_factory=list)
    changes: list[Any] = Field(default_factory=list)
    snapshot_status: Literal["draft", "approved"] = "draft"
    blocking_keys: list[str] = Field(default_factory=list)
    requirements: list[Any] = Field(default_factory=list)
    requirement_coverage: list[Any] = Field(default_factory=list)
    allow_override: bool = False


class AnalyzeResponse(BaseModel):
    """Full response payload for POST /analyze."""

    mode: Literal["llm", "rules_only"]
    request_type: RequestType
    completeness: Completeness
    claims: list[Claim] = Field(default_factory=list)
    excluded: list[Claim] = Field(default_factory=list)
    missing: list[MissingItem] = Field(default_factory=list)
    vague_terms: list[VagueTerm] = Field(default_factory=list)
    questions: list[Question] = Field(default_factory=list)
    brief: Brief
    changes: list[Change] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    dependency_graph: Optional[dict[str, Any]] = None
    critical_path: list[dict[str, Any]] = Field(default_factory=list)
    risks: list[dict[str, Any]] = Field(default_factory=list)
    readiness: Optional[dict[str, Any]] = None
    intent: Optional[dict[str, Any]] = None
    requirement_coverage: list[dict[str, Any]] = Field(default_factory=list)

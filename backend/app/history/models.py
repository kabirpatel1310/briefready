"""Pydantic models matching Section 6 history & diff contract."""

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field, model_validator

HistoryTriggerType = Literal["initial", "client_reply", "clarification", "manual_edit", "restore"]
SnapshotStatusType = Literal["draft", "approved"]
DiffChangeType = Literal["added", "removed", "modified", "conflicting", "status_changed", "unchanged"]
ResolutionChoiceType = Literal["keep_old", "use_new", "custom"]


class HistoryMessage(BaseModel):
    """Single message in the versioned client conversation."""

    id: str = Field(..., min_length=1, max_length=64)
    role: str = Field(default="client", max_length=32)
    text: str = Field(..., max_length=5000)


class Requirement(BaseModel):
    """Tracked requirement item inside a browser Snapshot."""

    key: Optional[str] = None
    topic: str = Field(..., min_length=1, max_length=64)
    label: Literal["confirmed", "unclear", "missing", "excluded"]
    value: str = Field(default="", max_length=1000)
    text: str = Field(default="", max_length=1000)
    quote: Optional[str] = Field(default=None, max_length=1000)
    source_message: Optional[str] = Field(default=None, max_length=64)
    start: Optional[int] = Field(default=None, ge=0)
    end: Optional[int] = Field(default=None, ge=0)
    user_edited: bool = False


class ResolutionItem(BaseModel):
    """User choice for resolving a conflicting diff entry."""

    key: str = Field(..., min_length=1, max_length=128)
    choice: ResolutionChoiceType
    value: str = Field(default="", max_length=1000)
    label: Optional[Literal["confirmed", "unclear", "missing", "excluded"]] = None
    text: Optional[str] = Field(default=None, max_length=1000)
    quote: Optional[str] = Field(default=None, max_length=1000)
    source_message: Optional[str] = Field(default=None, max_length=64)
    start: Optional[int] = Field(default=None, ge=0)
    end: Optional[int] = Field(default=None, ge=0)

    @model_validator(mode="before")
    @classmethod
    def _normalize_legacy_ui_resolution(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        out = dict(data)
        if not out.get("key") and out.get("topic"):
            out["key"] = str(out["topic"]).strip()
        raw_choice = str(out.get("choice") or out.get("decision") or "").strip().lower()
        if raw_choice in ("keep old", "keep_old", "keep_earlier", "keep earlier"):
            out["choice"] = "keep_old"
        elif raw_choice in ("use new", "use_new", "use_newer", "use newer"):
            out["choice"] = "use_new"
        elif raw_choice in ("edit", "custom", "edited"):
            out["choice"] = "custom"
        elif not raw_choice and out.get("quote"):
            out["choice"] = "use_new"
        if not out.get("value") and out.get("quote") is not None:
            out["value"] = str(out["quote"])
        return out


class Snapshot(BaseModel):
    """Version snapshot passed between frontend and /history/* endpoints."""

    version_id: str = Field(default="v1", max_length=64)
    number: int = Field(default=1, ge=1)
    created_at: str = Field(default="", max_length=64)
    trigger: HistoryTriggerType = "initial"
    status: SnapshotStatusType = "draft"
    approved_at: Optional[str] = None
    messages: list[HistoryMessage] = Field(default_factory=list, max_length=50)
    requirements: list[Requirement] = Field(default_factory=list, max_length=100)
    resolutions: list[ResolutionItem] = Field(default_factory=list, max_length=100)
    brief: dict[str, Any] = Field(default_factory=dict)


class DiffParty(BaseModel):
    """Snapshot state of a requirement before or after."""

    label: Literal["confirmed", "unclear", "missing", "excluded"]
    value: str
    quote: Optional[str] = None
    source_message: Optional[str] = None
    start: Optional[int] = None
    end: Optional[int] = None


class DiffImpact(BaseModel):
    """Downstream scope impact attached to a diff entry."""

    affects: list[str] = Field(default_factory=list)
    level: Literal["low", "medium", "high"] = "low"
    explanation: str = ""


class DiffEntry(BaseModel):
    """Single requirement comparison row between before and after snapshots."""

    key: str
    topic: str
    change_type: DiffChangeType
    before: Optional[DiffParty] = None
    after: Optional[DiffParty] = None
    needs_resolution: bool = False
    reason: str = ""
    impact: DiffImpact = Field(default_factory=DiffImpact)


class DiffSummary(BaseModel):
    """Aggregated counts across all six change types."""

    added: int = 0
    removed: int = 0
    modified: int = 0
    conflicting: int = 0
    status_changed: int = 0
    unchanged: int = 0


class BriefChange(BaseModel):
    """Field-level change in the generated deterministic brief."""

    field: str
    before: str
    after: str


class HistoryDiffRequest(BaseModel):
    """Request body for POST /history/diff."""

    before: Snapshot
    after: Snapshot


class HistoryDiffResponse(BaseModel):
    """Response body for POST /history/diff."""

    summary: DiffSummary
    entries: list[DiffEntry] = Field(default_factory=list)
    brief_changes: list[BriefChange] = Field(default_factory=list)
    blocking: list[str] = Field(default_factory=list)
    readiness: Optional[dict[str, Any]] = None


class HistoryApplyRequest(BaseModel):
    """Request body for POST /history/apply."""

    after: Snapshot
    resolutions: list[ResolutionItem] = Field(default_factory=list)
    before: Optional[Snapshot] = None


class HistoryApplyResponse(BaseModel):
    """Response body for POST /history/apply."""

    snapshot: Snapshot
    readiness: Optional[dict[str, Any]] = None
    decision_receipts: list[dict[str, Any]] = Field(default_factory=list)

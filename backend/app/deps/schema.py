"""Pydantic schema and validated loader for the dependency knowledge base."""

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator

EffectType = Literal["cost", "timeline", "complexity", "content", "hosting", "compliance"]
LevelType = Literal["low", "medium", "high"]
NodeKindType = Literal["feature", "technical", "constraint", "decision"]

_DEFAULT_KNOWLEDGE_PATH = Path(__file__).resolve().parent / "knowledge.json"


class KnowledgeAffect(BaseModel):
    """Downstream scope effect attached to a knowledge item."""

    target: str = Field(..., min_length=1)
    effect: EffectType
    level: LevelType
    why: str = Field(..., min_length=3)


class KnowledgeQuestion(BaseModel):
    """Clarifying question template linked to a knowledge item."""

    topic: str = Field(..., min_length=1)
    text: str = Field(..., min_length=5)
    why: str = Field(..., min_length=3)


class KnowledgeItem(BaseModel):
    """Single item in knowledge.json."""

    id: str = Field(..., min_length=1)
    label: str = Field(..., min_length=1)
    kind: NodeKindType
    topic: Optional[str] = None
    aliases: list[str] = Field(default_factory=list)
    requires: list[str] = Field(default_factory=list)
    affects: list[KnowledgeAffect] = Field(default_factory=list)
    questions: list[KnowledgeQuestion] = Field(default_factory=list)


class KnowledgeBase(BaseModel):
    """Validated dependency knowledge base."""

    items: list[KnowledgeItem] = Field(..., min_length=1)

    @model_validator(mode="after")
    def validate_graph_integrity(self) -> "KnowledgeBase":
        ids: set[str] = set()
        for item in self.items:
            if item.id in ids:
                raise ValueError(f"Duplicate knowledge item id: '{item.id}'")
            ids.add(item.id)

        for item in self.items:
            for req in item.requires:
                if req not in ids:
                    raise ValueError(
                        f"Dangling requires reference '{req}' in knowledge item '{item.id}'"
                    )
            for aff in item.affects:
                if aff.target not in ids:
                    raise ValueError(
                        f"Dangling affects target '{aff.target}' in knowledge item '{item.id}'"
                    )
        return self

    def by_id(self) -> dict[str, KnowledgeItem]:
        return {item.id: item for item in self.items}

    def match_text(self, text: str) -> list[KnowledgeItem]:
        """Return knowledge items whose aliases match whole words in text."""
        lower = text.lower()
        matched: list[KnowledgeItem] = []
        for item in self.items:
            for alias in item.aliases:
                pat = rf"(?<!\w){re.escape(alias.lower())}(?!\w)"
                if re.search(pat, lower):
                    matched.append(item)
                    break
        return matched


@lru_cache(maxsize=4)
def load_knowledge_base(path_str: Optional[str] = None) -> KnowledgeBase:
    """Load and validate knowledge.json (cached cleanly)."""
    target = Path(path_str) if path_str else _DEFAULT_KNOWLEDGE_PATH
    raw = json.loads(target.read_text(encoding="utf-8"))
    return KnowledgeBase.model_validate(raw)

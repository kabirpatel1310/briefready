"""Deterministic rule-based candidate claim extractor for rules_only fallback mode."""

import re
from typing import Any

from app.rules import VAGUE_TERMS, find_hedge_matches, find_negation_matches
from app.validator import _CLAUSE_SPLIT_RE

_DELIVERABLE_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\bapp\b", re.IGNORECASE), "An application is requested"),
    (re.compile(r"\b(?:landing\s+page|website|web\s+site|site|dashboard|portal|directory)\b", re.IGNORECASE), "A website/web deliverable is requested"),
    (re.compile(r"\b(?:logo|brand\s+identity|branding|mockup|wireframe|prototype)\b", re.IGNORECASE), "A design deliverable is requested"),
)

_PAGES_RE = re.compile(
    r"\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*[-\s]?\s*pages?\b",
    re.IGNORECASE,
)

_BUDGET_RE = re.compile(
    r"(?:₹|\$|€|£|rs\.?|inr|usd)\s*\d[\d,]*(?:\.\d+)?|\bbudget\s*(?:is|of|:)?\s*\d[\d,]*",
    re.IGNORECASE,
)

_DEADLINE_RE = re.compile(
    r"\b(?:\d{1,2}\s+(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)(?:\s+\d{4})?|(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+\d{1,2}(?:,?\s+\d{4})?|\d{4}-\d{2}-\d{2})\b",
    re.IGNORECASE,
)

_PLATFORM_RE = re.compile(r"\b(?:android|ios|iphone|ipad|web|desktop|windows|mac)\b", re.IGNORECASE)
_PAYMENTS_RE = re.compile(r"\b(?:online\s+payments?|payment\s+processing|payments?|checkout|stripe|razorpay|paypal)\b", re.IGNORECASE)
_ACCOUNTS_RE = re.compile(r"\b(?:user\s+accounts?|accounts?|logins?|login|sign\s*in|signup|auth|authentication)\b", re.IGNORECASE)
_INTEGRATIONS_RE = re.compile(r"\b(?:salesforce|hubspot|zapier|slack|crm|api\s+integration|integrations?)\b", re.IGNORECASE)
_CONTENT_RE = re.compile(r"\b(?:copy\s+and\s+photos|photos|copy|images|text\s+content|logo\s+is\s+ready|logo\s+ready)\b", re.IGNORECASE)
_FEATURES_RE = re.compile(
    r"\b(?:contact\s+form|hero\s+section|dark\s+mode|blog|search|booking|calendar|dashboard|tracking\s+expenses|cart)\b",
    re.IGNORECASE,
)
_AUDIENCE_RE = re.compile(r"\bfor\s+(?:our|my|a)\s+([a-z][a-z\s]{2,25}?)(?=[.!?,;\n]|$)", re.IGNORECASE)


def _split_clauses(text: str) -> list[str]:
    return [part.strip() for part in _CLAUSE_SPLIT_RE.split(text) if part.strip()]


def extract_rules_claims(text: str) -> list[dict[str, Any]]:
    """Extract candidate claims deterministically from text for rules_only mode."""
    candidates: list[dict[str, Any]] = []

    for clause in _split_clauses(text):
        negated = bool(find_negation_matches(re.sub(r"(?<!\w)not\s+sure(?!\w)", "", clause, flags=re.IGNORECASE)))
        hedged = bool(find_hedge_matches(clause))

        # 1. Deliverable (skip if negated in same clause without preceding deliverable)
        for pattern, desc in _DELIVERABLE_PATTERNS:
            m = pattern.search(clause)
            if m:
                candidates.append(
                    {
                        "topic": "deliverable",
                        "label": "unclear" if (hedged or "something like" in clause.lower()) else "confirmed",
                        "text": desc,
                        "quote": m.group(0),
                        "reason": "Detected deliverable keyword (rules mode)",
                        "confidence": 0.75,
                    }
                )
                break

        # 2. Pages
        m_pages = _PAGES_RE.search(clause)
        if m_pages:
            candidates.append(
                {
                    "topic": "pages",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Page count stated: {m_pages.group(0)}",
                    "quote": m_pages.group(0),
                    "reason": "Detected page count (rules mode)",
                    "confidence": 0.8,
                }
            )
        elif "pages" in clause.lower() and hedged:
            candidates.append(
                {
                    "topic": "pages",
                    "label": "unclear",
                    "text": "Page count is uncertain",
                    "quote": clause,
                    "reason": "Pages mentioned with uncertainty (rules mode)",
                    "confidence": 0.7,
                }
            )

        # 3. Budget
        m_budget = _BUDGET_RE.search(clause)
        if m_budget:
            candidates.append(
                {
                    "topic": "budget",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Budget stated as {m_budget.group(0)}",
                    "quote": m_budget.group(0),
                    "reason": "Detected budget amount (rules mode)",
                    "confidence": 0.8,
                }
            )
        elif "budget" in clause.lower() and ("flexible" in clause.lower() or hedged):
            candidates.append(
                {
                    "topic": "budget",
                    "label": "unclear",
                    "text": "Budget is described as flexible/uncertain",
                    "quote": clause,
                    "reason": "Budget is not fixed (rules mode)",
                    "confidence": 0.75,
                }
            )

        # 4. Deadline
        m_deadline = _DEADLINE_RE.search(clause)
        if m_deadline:
            candidates.append(
                {
                    "topic": "deadline",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Target date mentioned: {m_deadline.group(0)}",
                    "quote": m_deadline.group(0),
                    "reason": "Detected date reference (rules mode)",
                    "confidence": 0.8,
                }
            )

        # 5. Platform
        m_platform = _PLATFORM_RE.search(clause)
        if m_platform and "website" not in m_platform.group(0).lower():
            candidates.append(
                {
                    "topic": "platform",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": f"Platform: {m_platform.group(0)}",
                    "quote": m_platform.group(0),
                    "reason": "Detected platform keyword (rules mode)",
                    "confidence": 0.75,
                }
            )

        # 6. Payments
        m_pay = _PAYMENTS_RE.search(clause)
        if m_pay:
            candidates.append(
                {
                    "topic": "payments",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": (
                        f"{m_pay.group(0)} excluded"
                        if negated
                        else f"Payments mentioned: {m_pay.group(0)}"
                    ),
                    "quote": m_pay.group(0),
                    "reason": "Detected payment keyword (rules mode)",
                    "confidence": 0.78,
                }
            )

        # 7. Accounts
        m_acc = _ACCOUNTS_RE.search(clause)
        if m_acc:
            candidates.append(
                {
                    "topic": "accounts",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": (
                        f"{m_acc.group(0)} excluded"
                        if negated
                        else f"Accounts mentioned: {m_acc.group(0)}"
                    ),
                    "quote": m_acc.group(0),
                    "reason": "Detected user accounts keyword (rules mode)",
                    "confidence": 0.78,
                }
            )

        # 8. Integrations
        m_int = _INTEGRATIONS_RE.search(clause)
        if m_int:
            candidates.append(
                {
                    "topic": "integrations",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": (
                        f"Integration with {m_int.group(0)} excluded"
                        if negated
                        else f"Integration: {m_int.group(0)}"
                    ),
                    "quote": m_int.group(0),
                    "reason": "Detected integration keyword (rules mode)",
                    "confidence": 0.78,
                }
            )

        # 9. Content
        m_cont = _CONTENT_RE.search(clause)
        if m_cont:
            candidates.append(
                {
                    "topic": "content",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Client content noted: {m_cont.group(0)}",
                    "quote": m_cont.group(0),
                    "reason": "Detected content readiness phrase (rules mode)",
                    "confidence": 0.75,
                }
            )

        # 10. Features
        for m_feat in _FEATURES_RE.finditer(clause):
            feat_str = m_feat.group(0)
            candidates.append(
                {
                    "topic": "features",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": (
                        f"{feat_str} excluded"
                        if negated
                        else f"Feature requested: {feat_str}"
                    ),
                    "quote": feat_str,
                    "reason": "Detected feature keyword (rules mode)",
                    "confidence": 0.75,
                }
            )

        # 11. Audience
        m_aud = _AUDIENCE_RE.search(clause)
        if m_aud and "tracking" not in m_aud.group(0).lower():
            candidates.append(
                {
                    "topic": "audience",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Target audience context: {m_aud.group(0)}",
                    "quote": m_aud.group(0),
                    "reason": "Detected audience/business context (rules mode)",
                    "confidence": 0.7,
                }
            )

        # 12. Vague style / timing terms
        for term in VAGUE_TERMS:
            m_vague = re.search(rf"(?<!\w){re.escape(term)}(?!\w)", clause, re.IGNORECASE)
            if not m_vague:
                continue
            if term in ("quickly", "asap", "soon", "fast"):
                topic = "deadline"
            elif term == "flexible":
                topic = "budget"
            else:
                topic = "style"
            candidates.append(
                {
                    "topic": topic,
                    "label": "unclear",
                    "text": f"{topic.capitalize()} described as '{m_vague.group(0)}'",
                    "quote": m_vague.group(0),
                    "reason": "Vague term without concrete definition",
                    "confidence": 0.8,
                }
            )

    return candidates

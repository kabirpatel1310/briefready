"""Deterministic rule-based candidate claim extractor covering all 17 topics for rules_only mode."""

import re
from typing import Any

from app.rules import (
    VAGUE_TERMS,
    find_hedge_matches,
    find_negation_matches,
    is_non_rejecting_budget_phrase,
)
from app.validator import _CLAUSE_SPLIT_RE

_DELIVERABLE_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\b(?:web\s*app|mobile\s+app|android\s+app|ios\s+app|saas|app)\b", re.IGNORECASE), "An application is requested"),
    (re.compile(r"\b(?:landing\s+page|e-?commerce\s+(?:store|site|website)|website|web\s+site|site|dashboard|portal|directory|portfolio)\b", re.IGNORECASE), "A website/web deliverable is requested"),
    (re.compile(r"\b(?:logo|brand\s+identity|branding|mockup|wireframe|prototype|ui/?ux\s+design)\b", re.IGNORECASE), "A design deliverable is requested"),
)

_PAGES_RE = re.compile(
    r"\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*[-\s]?\s*pages?\b"
    r"|\b(?:home\s*,?\s*about|pricing\s+page|faq\s+page|contact\s+page)\b",
    re.IGNORECASE,
)

_BUDGET_RE = re.compile(
    r"(?:₹|\$|€|£|rs\.?|inr|usd)\s*\d[\d,]*(?:\.\d+)?(?:\s*k)?\b"
    r"|\b\d[\d,]*\s*(?:k\s*(?:inr|usd|rs)?|inr|usd)\b"
    r"|\bbudget\s*(?:is|of|:|under|around|max)?\s*(?:₹|\$|€|£)?\s*\d[\d,]*(?:\s*k)?\b",
    re.IGNORECASE,
)

_DEADLINE_RE = re.compile(
    r"\b(?:\d{1,2}\s+(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)(?:\s+\d{4})?|(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+\d{1,2}(?:,?\s+\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4}|(?:in|within)\s+\d+\s+(?:days?|weeks?|months?)|end\s+of\s+(?:the\s+)?(?:month|week|year)|q[1-4]\s+\d{4})\b",
    re.IGNORECASE,
)

_PLATFORM_RE = re.compile(
    r"\b(?:android|ios|iphone|ipad|web|desktop|windows|macos|shopify|wordpress|wix|webflow|react|next\.?js|flutter)\b",
    re.IGNORECASE,
)
_HOSTING_RE = re.compile(
    r"\b(?:vercel|netlify|aws|render|cloudflare|godaddy|hostinger|cpanel|digitalocean|custom\s+domain|self-?hosted|hosting)\b",
    re.IGNORECASE,
)
_MAINTENANCE_RE = re.compile(
    r"\b(?:monthly\s+maintenance|ongoing\s+support|post-?launch\s+support|maintenance|retainer|amc)\b",
    re.IGNORECASE,
)
_PAYMENTS_RE = re.compile(
    r"\b(?:online\s+payments?|payment\s+processing|payments?|checkout|stripe|razorpay|paypal|upi|subscriptions?)\b",
    re.IGNORECASE,
)
_ACCOUNTS_RE = re.compile(
    r"\b(?:user\s+accounts?|accounts?|logins?|login|sign\s*in|signup|auth|authentication|oauth|google\s+login|role-?based\s+access)\b",
    re.IGNORECASE,
)
_INTEGRATIONS_RE = re.compile(
    r"\b(?:salesforce|hubspot|zapier|slack|mailchimp|google\s+analytics|whatsapp\s+api|crm|webhooks?|api\s+integrations?|integrations?)\b",
    re.IGNORECASE,
)
_CONTENT_RE = re.compile(
    r"\b(?:copy\s+and\s+photos|photos|copywriting|copy|images|text\s+content|brand\s+guidelines|logo\s+is\s+ready|logo\s+ready|existing\s+logo|logo\s+provided|already\s+have\s+(?:our|a|the)?\s*logo|we\s+will\s+provide\s+[a-z\s]+)\b",
    re.IGNORECASE,
)
_EXISTING_ASSET_CLAUSE_RE = re.compile(
    r"\b(?:ready|existing|already\s+have|we\s+have|our\s+own|provided|supplied|will\s+provide|will\s+send)\b",
    re.IGNORECASE,
)
_DESIGN_ASSET_ONLY_RE = re.compile(r"^(?:logo|brand\s+identity|branding)$", re.IGNORECASE)
_FEATURES_RE = re.compile(
    r"\b(?:contact\s+form|hero\s+section|dark\s+mode|blog|search|filters?|booking\s+system|booking|calendar|live\s+chat|newsletter|analytics|admin\s+panel|notifications?|cart|wishlist|reviews?|photo\s+gallery|gallery|testimonials?)\b",
    re.IGNORECASE,
)
_GOAL_RE = re.compile(
    r"\b(?:to\s+(?:sell|attract|collect|capture|showcase|book|track|manage|automate|increase|generate|grow|accept|receive|handle|promote)\s+[a-z0-9\s-]{3,40}|for\s+(?:tracking|managing|booking|selling|showcasing|collecting|organizing|scheduling)\s+[a-z0-9\s-]{3,35})\b",
    re.IGNORECASE,
)
_DOD_RE = re.compile(
    r"\b(?:mobile\s+responsive|responsive\s+design|seo\s+ready|lighthouse\s+\d+\+?|source\s+code\s+handover|gdpr\s+compliant)\b",
    re.IGNORECASE,
)
_AUDIENCE_RE = re.compile(
    r"\bfor\s+(?:our\s+|my\s+|a\s+)?(?:small\s+businesses?|startups?|students?|tutors?|teachers?|patients?|customers?|shoppers?|users?|b2b\s+clients?|enterprise\s+clients?|parents?|freelancers?|developers?|designers?|buyers?)\b",
    re.IGNORECASE,
)


def _split_clauses(text: str) -> list[str]:
    return [part.strip() for part in _CLAUSE_SPLIT_RE.split(text) if part.strip()]


def _is_existing_asset_mention(clause: str, matched: str) -> bool:
    return bool(_DESIGN_ASSET_ONLY_RE.match(matched.strip()) and _EXISTING_ASSET_CLAUSE_RE.search(clause))


def extract_rules_claims(text: str) -> list[dict[str, Any]]:
    """Extract candidate claims deterministically from text for rules_only mode."""
    candidates: list[dict[str, Any]] = []

    for clause in _split_clauses(text):
        negated = bool(
            find_negation_matches(re.sub(r"(?<!\w)not\s+sure(?!\w)", "", clause, flags=re.IGNORECASE))
        )
        hedged = bool(find_hedge_matches(clause))

        # 1. Deliverable
        for pattern, desc in _DELIVERABLE_PATTERNS:
            m = pattern.search(clause)
            if m:
                if _is_existing_asset_mention(clause, m.group(0)):
                    continue
                candidates.append(
                    {
                        "topic": "deliverable",
                        "label": "unclear" if (hedged or "something like" in clause.lower()) else "confirmed",
                        "text": desc,
                        "quote": m.group(0),
                        "reason": "Detected deliverable keyword (rules mode)",
                        "confidence": 0.78,
                    }
                )
                break

        # 2. Goal
        m_goal = _GOAL_RE.search(clause)
        if m_goal:
            candidates.append(
                {
                    "topic": "goal",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Goal: {m_goal.group(0)}",
                    "quote": m_goal.group(0),
                    "reason": "Detected project goal phrase (rules mode)",
                    "confidence": 0.74,
                }
            )

        # 3. Pages
        m_pages = _PAGES_RE.search(clause)
        if m_pages:
            candidates.append(
                {
                    "topic": "pages",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Pages stated: {m_pages.group(0)}",
                    "quote": m_pages.group(0),
                    "reason": "Detected page count/scope (rules mode)",
                    "confidence": 0.82,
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

        # 4. Budget
        m_budget = _BUDGET_RE.search(clause)
        if m_budget:
            candidates.append(
                {
                    "topic": "budget",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Budget stated as {m_budget.group(0)}",
                    "quote": m_budget.group(0),
                    "reason": "Detected budget amount (rules mode)",
                    "confidence": 0.82,
                }
            )
        elif is_non_rejecting_budget_phrase(clause):
            candidates.append(
                {
                    "topic": "budget",
                    "label": "unclear",
                    "text": "No fixed budget constraints stated",
                    "quote": clause,
                    "reason": "Budget limit is open/unconstrained (rules mode)",
                    "confidence": 0.78,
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

        # 5. Deadline
        m_deadline = _DEADLINE_RE.search(clause)
        if m_deadline:
            candidates.append(
                {
                    "topic": "deadline",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Target date mentioned: {m_deadline.group(0)}",
                    "quote": m_deadline.group(0),
                    "reason": "Detected date reference (rules mode)",
                    "confidence": 0.82,
                }
            )

        # 6. Platform
        m_platform = _PLATFORM_RE.search(clause)
        if m_platform and "website" not in m_platform.group(0).lower():
            candidates.append(
                {
                    "topic": "platform",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": f"Platform: {m_platform.group(0)}",
                    "quote": m_platform.group(0),
                    "reason": "Detected platform keyword (rules mode)",
                    "confidence": 0.76,
                }
            )

        # 7. Hosting & Maintenance
        m_host = _HOSTING_RE.search(clause)
        if m_host:
            candidates.append(
                {
                    "topic": "hosting",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": f"Hosting: {m_host.group(0)}",
                    "quote": m_host.group(0),
                    "reason": "Detected hosting keyword (rules mode)",
                    "confidence": 0.76,
                }
            )

        m_maint = _MAINTENANCE_RE.search(clause)
        if m_maint:
            candidates.append(
                {
                    "topic": "maintenance",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": f"Maintenance: {m_maint.group(0)}",
                    "quote": m_maint.group(0),
                    "reason": "Detected maintenance keyword (rules mode)",
                    "confidence": 0.76,
                }
            )

        # 8. Payments, Accounts, Integrations
        m_pay = _PAYMENTS_RE.search(clause)
        if m_pay:
            candidates.append(
                {
                    "topic": "payments",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": f"{m_pay.group(0)} excluded" if negated else f"Payments: {m_pay.group(0)}",
                    "quote": m_pay.group(0),
                    "reason": "Detected payment keyword (rules mode)",
                    "confidence": 0.8,
                }
            )

        m_acc = _ACCOUNTS_RE.search(clause)
        if m_acc:
            candidates.append(
                {
                    "topic": "accounts",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": f"{m_acc.group(0)} excluded" if negated else f"Accounts: {m_acc.group(0)}",
                    "quote": m_acc.group(0),
                    "reason": "Detected accounts keyword (rules mode)",
                    "confidence": 0.8,
                }
            )

        m_int = _INTEGRATIONS_RE.search(clause)
        if m_int:
            candidates.append(
                {
                    "topic": "integrations",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": f"Integration with {m_int.group(0)} excluded" if negated else f"Integration: {m_int.group(0)}",
                    "quote": m_int.group(0),
                    "reason": "Detected integration keyword (rules mode)",
                    "confidence": 0.78,
                }
            )

        # 9. Content & Definition of Done
        m_cont = _CONTENT_RE.search(clause)
        if m_cont:
            candidates.append(
                {
                    "topic": "content",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Content: {m_cont.group(0)}",
                    "quote": m_cont.group(0),
                    "reason": "Detected content readiness phrase (rules mode)",
                    "confidence": 0.76,
                }
            )

        m_dod = _DOD_RE.search(clause)
        if m_dod:
            candidates.append(
                {
                    "topic": "definition_of_done",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Acceptance criteria: {m_dod.group(0)}",
                    "quote": m_dod.group(0),
                    "reason": "Detected completion criteria (rules mode)",
                    "confidence": 0.76,
                }
            )

        # 10. Features
        for m_feat in _FEATURES_RE.finditer(clause):
            feat_str = m_feat.group(0)
            candidates.append(
                {
                    "topic": "features",
                    "label": "excluded" if negated else ("unclear" if hedged else "confirmed"),
                    "text": f"{feat_str} excluded" if negated else f"Feature requested: {feat_str}",
                    "quote": feat_str,
                    "reason": "Detected feature keyword (rules mode)",
                    "confidence": 0.76,
                }
            )

        # 11. Audience
        m_aud = _AUDIENCE_RE.search(clause)
        if m_aud:
            candidates.append(
                {
                    "topic": "audience",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Target audience: {m_aud.group(0)}",
                    "quote": m_aud.group(0),
                    "reason": "Detected audience keyword (rules mode)",
                    "confidence": 0.74,
                }
            )

        # 12. Vague style / timing / budget terms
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

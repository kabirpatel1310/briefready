"""Deterministic lexicons, hedge/negation detectors, vague terms, and question templates."""

import re
from typing import Pattern

from app.models import TopicType, VagueTerm

HEDGE_PHRASES: tuple[str, ...] = (
    "maybe",
    "might",
    "perhaps",
    "possibly",
    "not sure",
    "if possible",
    "ideally",
    "something like",
    "we'll see",
    "we will see",
    "if budget allows",
    "probably",
    "hopefully",
    "flexible",
    "roughly",
    "around",
    "tbd",
    "optional",
    "would be nice",
    "nice to have",
    "not compulsory",
    "if time permits",
    "might be useful",
    "in the future",
    "future phase",
    "phase 2",
    "shayad",
    "ho sakta hai",
    "baad mein dekhenge",
    "baad mein dekh lenge",
    "dekh lenge",
    "ke aas paas",
    "aas paas",
    "lagbhag",
    "compulsory nahi",
    "zaroori nahi",
    "ho toh achha",
    "confirm nahi",
    "pakka nahi",
)

# "could" is a hedge in statements like "we could add X" or "could include",
# but NOT in polite request openers like "Could you redesign our logo?".
_HEDGE_WORD_PATTERNS: tuple[Pattern[str], ...] = tuple(
    re.compile(rf"(?<!\w){re.escape(phrase)}(?!\w)", re.IGNORECASE)
    for phrase in HEDGE_PHRASES
) + (
    re.compile(r"(?<!\w)could(?!\s+(?:you|u)\b)(?!\w)", re.IGNORECASE),
)

NEGATION_PATTERNS: tuple[Pattern[str], ...] = (
    re.compile(r"(?<!\w)no\s+[a-z0-9]", re.IGNORECASE),
    re.compile(r"(?<!\w)not\s+(?:a|an|any|needed|required|wanted|including|include|using|use|[a-z]+ing)\b", re.IGNORECASE),
    re.compile(r"(?<!\w)without\s+[a-z0-9]", re.IGNORECASE),
    re.compile(
        r"(?<!\w)(?:don't|do\s+not|doesn't|does\s+not|won't|will\s+not)\s+"
        r"(?:need|want|include|use|add|require|integrate|have|support|build|create|connect|allow|enable|make)\b",
        re.IGNORECASE,
    ),
    re.compile(r"(?<!\w)skip\s+[a-z0-9]", re.IGNORECASE),
    re.compile(r"(?<!\w)out\s+of\s+scope\b", re.IGNORECASE),
    re.compile(r"(?<!\w)exclud(?:e|ing|ed)\s+[a-z0-9]", re.IGNORECASE),
    re.compile(r"(?<!\w)no\s+need\s+for\b", re.IGNORECASE),
    re.compile(r"(?<!\w)no\s+longer\s+(?:need|want|require|include)\b", re.IGNORECASE),
    re.compile(r"(?<!\w)(?:remove|drop|cancel|forget|scrap|eliminate)\s+(?:the\s+|a\s+|an\s+|this\s+|that\s+|earlier\s+|previous\s+|initial\s+)?[a-z0-9]", re.IGNORECASE),
    re.compile(r"(?<!\w)(?:not\s+(?:needed|required)\s+anymore|isn'?t\s+needed\s+anymore)\b", re.IGNORECASE),
    re.compile(r"(?<!\w)(?:nahi\s+chahiye|ab\s+nahi\s+chahiye|mat\s+daalna|zaroorat\s+nahi|nahi\s+lagana|hata\s+do|hatado|nikal\s+do|cancel\s+kar\s+do)\b", re.IGNORECASE),
    re.compile(r"(?<!\w)bina\s+[a-z0-9]", re.IGNORECASE),
    re.compile(r"(?<!\w)(?:online\s+payments?|payments?|payment\s+gateway|login|accounts?|blog|cms|android|ios|iphone|web|admin\s+panel|contact\s+form|checkout|dark\s+mode)\s+nahi\b", re.IGNORECASE),
)

VAGUE_TERMS: dict[str, str] = {
    "modern": "Which reference websites or visual styles match what you mean by 'modern'?",
    "simple": "What features or pages should be kept vs left out to keep it simple?",
    "clean": "Can you share 1-2 examples of a clean layout you like?",
    "quickly": "What specific target date or launch window do you need?",
    "asap": "What is the exact target date you need delivery by?",
    "soon": "Which specific calendar date or week are you aiming for?",
    "nice": "What concrete visual references match the look you want?",
    "professional": "What tone, branding, or examples define 'professional' for your audience?",
    "user-friendly": "Which key user flows must be effortless on desktop or mobile?",
    "minimal": "Which exact elements should stay on screen and what should be omitted?",
    "fast": "Do you have a target launch date or page-load performance goal?",
    "good": "What measurable criteria will tell you the result is good?",
    "beautiful": "Which reference designs capture the aesthetic you have in mind?",
    "standard": "Which standard pages or features are you expecting to be included?",
    "basic": "What minimum set of pages or capabilities counts as complete?",
    "premium": "What visual cues, typography, or reference sites define 'premium' for you?",
    "flexible": "What is your comfortable budget range or upper cap?",
    "nothing fancy": "Can you share 1-2 examples of simple, understated styles you like?",
    "not too fancy": "Can you share 1-2 examples of simple, understated styles you like?",
    "jaldi": "What specific calendar target date or deadline do you need?",
}

_VAGUE_TERM_PATTERNS: list[tuple[str, Pattern[str], str]] = [
    (term, re.compile(rf"(?<!\w){re.escape(term)}(?!\w)", re.IGNORECASE), ask)
    for term, ask in VAGUE_TERMS.items()
]

QUESTION_TEMPLATES: dict[TopicType, dict[str, str]] = {
    "deliverable": {
        "text": "What exact deliverable are we building (website, web app, mobile app, or design)?",
        "why": "Deliverable type decides platform, effort, and all downstream scope.",
        "scope_impact": "changes: architecture, deliverables, cost",
    },
    "goal": {
        "text": "What should visitors or users be able to do once this is live?",
        "why": "Goal decides pages, features, and success criteria.",
        "scope_impact": "changes: pages, features, timeline",
    },
    "audience": {
        "text": "Who is the primary target audience for this project?",
        "why": "Audience shapes messaging, tone, and UX priorities.",
        "scope_impact": "changes: content, style, flows",
    },
    "pages": {
        "text": "Which specific pages or screens are needed in scope?",
        "why": "Page count drives content preparation, design effort, and budget.",
        "scope_impact": "changes: content, effort, cost",
    },
    "features": {
        "text": "Which concrete features or interactive workflows must be included?",
        "why": "Features determine build complexity, integrations, and deadline.",
        "scope_impact": "changes: budget, timeline, testing",
    },
    "content": {
        "text": "Who will provide the copy, images, and brand assets, and when will they be ready?",
        "why": "Missing content is the most common blocker for launch dates.",
        "scope_impact": "changes: deadline, copywriting cost",
    },
    "style": {
        "text": "Can you share 2-3 reference links or brand guidelines for the visual style?",
        "why": "Concrete references avoid rework during design review.",
        "scope_impact": "changes: design revisions, content layout",
    },
    "deadline": {
        "text": "What is your target launch date or hard deadline?",
        "why": "Deadline determines phasing and whether scope must be prioritised.",
        "scope_impact": "changes: scope phasing, resource allocation",
    },
    "budget": {
        "text": "What is your approved budget or target budget range?",
        "why": "Budget anchors feature trade-offs and realistic options.",
        "scope_impact": "changes: features, build tier",
    },
    "platform": {
        "text": "Which platforms or devices must be supported (Web, iOS, Android, desktop)?",
        "why": "Platform choice defines the tech stack and distribution effort.",
        "scope_impact": "changes: stack, cost, timeline",
    },
    "hosting": {
        "text": "Where will this be hosted, and do you already have a domain and hosting account?",
        "why": "Hosting affects deployment setup and recurring operational costs.",
        "scope_impact": "changes: deployment, recurring costs",
    },
    "maintenance": {
        "text": "Do you need ongoing maintenance or updates after launch?",
        "why": "Post-launch support needs to be scoped separately from the initial build.",
        "scope_impact": "changes: retainer, handover plan",
    },
    "payments": {
        "text": "Do you need online payments or checkout, and if so, which gateway?",
        "why": "Payments require account setup, compliance, and checkout flows.",
        "scope_impact": "changes: accounts, integrations, compliance",
    },
    "accounts": {
        "text": "Do users need login/accounts, roles, or a personal dashboard?",
        "why": "Authentication adds backend state, security, and password recovery flows.",
        "scope_impact": "changes: backend complexity, security, timeline",
    },
    "integrations": {
        "text": "Which third-party tools or APIs (CRM, analytics, email) must connect to it?",
        "why": "External integrations carry API limits and extra testing effort.",
        "scope_impact": "changes: architecture, timeline, cost",
    },
    "definition_of_done": {
        "text": "What must be verified for you to consider the project complete and approved?",
        "why": "Clear acceptance criteria prevent late scope creep at handover.",
        "scope_impact": "changes: acceptance sign-off, QA",
    },
    "exclusions": {
        "text": "Is there anything explicitly out of scope that we should note as excluded?",
        "why": "Explicit exclusions protect timeline and budget.",
        "scope_impact": "changes: scope boundaries",
    },
}


_NON_REJECTING_BUDGET_RE = re.compile(
    r"\bno\s+(?:strict\s+|fixed\s+)?budget\s+(?:constraints?|limits?|caps?|restrictions?|issues?)\b",
    re.IGNORECASE,
)

_VAGUE_TOPIC_OVERRIDES: dict[str, TopicType] = {
    "quickly": "deadline",
    "asap": "deadline",
    "soon": "deadline",
    "fast": "deadline",
    "jaldi": "deadline",
    "flexible": "budget",
}


def get_vague_term_topic(term: str) -> TopicType:
    """Map a vague term lexicon entry to its canonical topic."""
    return _VAGUE_TOPIC_OVERRIDES.get(term.strip().lower(), "style")


_NON_REJECTING_DEADLINE_RE = re.compile(
    r"\b(?:no\s+(?:fixed|strict|hard|set)\s+(?:deadline|timeline|launch\s+date|delivery\s+date)|"
    r"no\s+(?:rush|hurry)|not\s+urgent|whenever\s+(?:it(?:'s|\s+is)\s+)?ready)\b",
    re.IGNORECASE,
)


def is_non_rejecting_budget_phrase(text: str) -> bool:
    """Return True for phrases like 'no budget constraints' that describe budget rather than excluding a feature."""
    return bool(_NON_REJECTING_BUDGET_RE.search(text))


def is_non_rejecting_deadline_phrase(text: str) -> bool:
    """Return True for phrases like 'no fixed deadline' or 'no rush' that mean unclear deadline, not excluded."""
    return bool(_NON_REJECTING_DEADLINE_RE.search(text))


def find_hedge_match_spans(text: str) -> list[tuple[int, int, str]]:
    """Return sorted (start, end, matched_text) spans for hedge phrases in text."""
    spans: list[tuple[int, int, str]] = []
    for pattern in _HEDGE_WORD_PATTERNS:
        for hit in pattern.finditer(text):
            spans.append((hit.start(), hit.end(), hit.group(0)))
    spans.sort(key=lambda item: (item[0], item[1]))
    return spans


def find_hedge_matches(text: str) -> list[str]:
    """Return all matched hedge phrases in text (excluding polite 'could you' openers)."""
    return [txt for _s, _e, txt in find_hedge_match_spans(text)]


def has_hedge(text: str) -> bool:
    """Return True if text contains hedge wording."""
    return bool(find_hedge_match_spans(text))


def find_negation_match_spans(text: str) -> list[tuple[int, int, str]]:
    """Return sorted (start, end, matched_text) spans for negation patterns in text.

    Masks 'not sure' with equal-length spaces so returned offsets match text directly.
    """
    cleaned = re.sub(
        r"(?<!\w)not\s+sure(?!\w)",
        lambda m: " " * len(m.group(0)),
        text,
        flags=re.IGNORECASE,
    )
    spans: list[tuple[int, int, str]] = []
    for pattern in NEGATION_PATTERNS:
        for hit in pattern.finditer(cleaned):
            spans.append((hit.start(), hit.end(), text[hit.start() : hit.end()]))
    spans.sort(key=lambda item: (item[0], item[1]))
    return spans


def find_negation_matches(text: str) -> list[str]:
    """Return matched negation spans in text."""
    return [txt for _s, _e, txt in find_negation_match_spans(text)]


def has_negation(text: str) -> bool:
    """Return True if text contains an exclusion/negation pattern."""
    return bool(find_negation_match_spans(text))


def is_only_vague_term(quote: str) -> bool:
    """Return True if the quote itself is just a vague/subjective term."""
    stripped = re.sub(r"^[\W_]+|[\W_]+$", "", quote.strip().lower())
    return stripped in VAGUE_TERMS


def scan_vague_terms(text: str) -> list[VagueTerm]:
    """Scan original request_text for vague terms and return exact offsets."""
    found: list[VagueTerm] = []
    seen_spans: set[tuple[int, int]] = set()
    for _term_key, pattern, ask in _VAGUE_TERM_PATTERNS:
        for match in pattern.finditer(text):
            span = (match.start(), match.end())
            if span in seen_spans:
                continue
            seen_spans.add(span)
            found.append(
                VagueTerm(
                    term=text[match.start() : match.end()],
                    start=match.start(),
                    end=match.end(),
                    ask=ask,
                )
            )
    found.sort(key=lambda item: (item.start, item.end))
    return found

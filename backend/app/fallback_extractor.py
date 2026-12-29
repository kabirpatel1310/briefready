"""Deterministic rule-based candidate claim extractor covering all 17 topics for rules_only mode."""

import re
from typing import Any

from app.rules import (
    VAGUE_TERMS,
    find_hedge_matches,
    find_negation_matches,
    is_non_rejecting_budget_phrase,
)
from app.validator import _CLAUSE_SPLIT_RE, _hedge_applies_to_span, _negation_applies_to_span

_DELIVERABLE_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\b(?:web\s*app|mobile\s+applications?|mobile\s+app|android\s+app|ios\s+app|saas|app)\b", re.IGNORECASE), "An application is requested"),
    (re.compile(r"\b(?:landing\s+page|e-?commerce\s+(?:store|site|website)|online\s+(?:store|shop)|website|web\s+site|site|dashboard|portal|directory|portfolio)\b", re.IGNORECASE), "A website/web deliverable is requested"),
    (re.compile(r"\b(?:logo|brand\s+identity|branding|mockup|wireframe|prototype|ui/?ux\s+design)\b", re.IGNORECASE), "A design deliverable is requested"),
)

_PAGES_RE = re.compile(
    r"\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*[-\s]?\s*pages?\b"
    r"|\b(?:home\s*,?\s*about|pricing\s+page|faq\s+page|contact\s+page)\b",
    re.IGNORECASE,
)

_BUDGET_RE = re.compile(
    r"\b(?:(?:max(?:imum)?|min(?:imum)?|total|development|hosting)\s+)?budget\s*(?:is|of|:|from|between|around|about|approx(?:imately)?|under|up\s+to|at\s+least)?\s*"
    r"(?:₹|\$|€|£|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh))?\s*(?:to|and|-|–)\s*"
    r"(?:₹|\$|€|£|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh|rupees?|rs\.?|inr|usd))?"
    r"|\bbetween\s+(?:₹|\$|€|£|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh))?\s*(?:and|to|-|–)\s*(?:₹|\$|€|£|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh|rupees?|rs\.?|inr|usd))?"
    r"|(?:₹|\$|€|£|rs\.?|inr|usd)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh))?\s*(?:to|-|–)\s*(?:₹|\$|€|£|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh|rupees?|rs\.?|inr|usd))?"
    r"|\b\d[\d,]*(?:\.\d+)?\s*(?:k|thousand|hazaar|hazar|lakh)?\s*(?:to|-|–)\s*\d[\d,]*(?:\.\d+)?\s*(?:k|thousand|hazaar|hazar|lakh|rupees?|rs\.?|inr|usd)\b"
    r"|\b(?:max(?:imum)?|min(?:imum)?|total|development|hosting)\s+budget\s*(?:is|of|:|under|around|about|approx(?:imately)?|max|at\s+least)?\s*(?:₹|\$|€|£|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh|rupees?))?"
    r"|\bbudget\s*(?:is|of|:|under|around|about|approx(?:imately)?|max|up\s+to|at\s+least)?\s*(?:₹|\$|€|£|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh|rupees?))?"
    r"|\b(?:around|approx(?:imately)?|max(?:imum)?|min(?:imum)?|at\s+least|up\s+to)\s+(?:₹|\$|€|£|rs\.?|inr|usd)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh))?"
    r"|(?:₹|\$|€|£|rs\.?|inr|usd)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|thousand|hazaar|hazar|lakh))?"
    r"|\b\d[\d,]*\s*(?:k\s*(?:inr|usd|rs)?|inr|usd|thousand\s+rupees?|rupees?|hazaar|hazar|lakh)\b",
    re.IGNORECASE,
)

_DEADLINE_RE = re.compile(
    r"\b(?:\d{1,2}\s+(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)(?:\s+\d{4})?|"
    r"(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+\d{1,2}(?:,?\s+\d{4})?|"
    r"(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+\d{4}|"
    r"\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4}|"
    r"(?:in|within|next)\s+(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|fifteen|twenty|thirty|24|48|72)\s+(?:hours?|hrs?|days?|weeks?|months?)|"
    r"(?:deadline|timeline|delivery|complete(?:d)?|launch)\s*(?:is|of|:|in|within)?\s*(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|fifteen|twenty|thirty|24|48|72)\s+(?:hours?|hrs?|days?|weeks?|months?)|"
    r"(?:deadline|timeline|delivery|launch)?\s*(?:is|:)?\s*(?:\d+|ek|do|teen|chaar|char|paanch|panch|chhe|che|saat|sat|aath|das|pandrah|bees)\s+(?:days?|weeks?|months?|hafte|hafta|din|mahine|mahina|saal)(?:\s+(?:mein|tak|me|ke\s+andar))?|"
    r"agle\s+(?:hafte|mahine|somvar|shukravar|friday|monday|week|month)|"
    r"(?:by|before)\s+(?:tomorrow|tonight|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month))|"
    r"(?:before|by)\s+(?:the\s+)?end\s+of\s+(?:this|the)\s+(?:week|month|year)|"
    r"end\s+of\s+(?:this|the)\s+(?:month|week|year)|q[1-4]\s+\d{4})\b",
    re.IGNORECASE,
)

_PLATFORM_RE = re.compile(
    r"\b(?:android|ios|iphone|ipad|web|desktop|windows|macos|shopify|wordpress|wix|webflow|react|next\.?js|flutter|mobile\s+applications?|mobile\s+apps?)\b",
    re.IGNORECASE,
)
_HOSTING_RE = re.compile(
    r"\b(?:vercel|netlify|aws|render|cloudflare|godaddy|hostinger|cpanel|digitalocean|custom\s+domain|self-?hosted|self-?hosting|host(?:ed|ing)?\s+it\s+ourselves|our\s+own\s+(?:hosting|server)|own\s+hosting|hosting)\b",
    re.IGNORECASE,
)
_MAINTENANCE_RE = re.compile(
    r"\b(?:monthly\s+maintenance|ongoing\s+support|post-?launch\s+support|maintenance|retainer|amc)\b",
    re.IGNORECASE,
)
_PAYMENTS_RE = re.compile(
    r"\b(?:online\s+payments?|payment\s+processing|payment\s+system|payment\s+gateway|payment\s+integration|payments?|"
    r"upi\s+and\s+card\s+payments?|upi|credit\s+cards?|debit\s+cards?|card\s+payments?|net\s*banking|"
    r"cash\s+on\s+delivery|checkout|stripe|razorpay|paypal|(?<!newsletter\s)subscriptions?)\b",
    re.IGNORECASE,
)
_CHECKOUT_PHRASE_RE = re.compile(r"\b(?:checkout|order\s+checkout|online\s+ordering|guest\s+checkout)\b", re.IGNORECASE)
_ACCOUNTS_RE = re.compile(
    r"\b(?:user\s+login|user\s+accounts?|accounts?|email\s+login|email\s+sign[- ]?in|email\s+(?:and|or)\s+password|password\s+login|"
    r"google\s+login|social\s+login|apple\s+sign[- ]?in|logins?|login|sign\s*in|signup|auth|authentication|oauth|role-?based\s+access)\b",
    re.IGNORECASE,
)
_INTEGRATIONS_RE = re.compile(
    r"\b(?:salesforce|hubspot|zapier|slack|mailchimp|google\s+analytics|whatsapp\s+api|"
    r"google\s+maps?|maps|location\s+picker|external\s+apis?|third[- ]?party\s+apis?|rest\s+apis?|"
    r"crm|webhooks?|api\s+integrations?|integrations?)\b",
    re.IGNORECASE,
)
_CONTENT_RE = re.compile(
    r"\b(?:copy\s+and\s+photos|copy\s+is\s+ready|photos\s+(?:are\s+)?ready|photos|copywriting|copy|images|text\s+content|brand\s+guidelines|logo\s+is\s+ready|logo\s+ready|existing\s+logo|logo\s+provided|already\s+have\s+(?:our|a|the)?\s*(?:logo|copy|photos|content)|we\s+will\s+provide\s+[a-z\s]+)\b",
    re.IGNORECASE,
)
_EXISTING_ASSET_CLAUSE_RE = re.compile(
    r"\b(?:ready|existing|already\s+have|we\s+have|our\s+own|provided|supplied|will\s+provide|will\s+send)\b",
    re.IGNORECASE,
)
_DESIGN_ASSET_ONLY_RE = re.compile(r"^(?:logo|brand\s+identity|branding)$", re.IGNORECASE)
_FEATURES_RE = re.compile(
    r"\b(?:(?:[\w-]+\s+)?search(?:\s+(?:(?:and|with)\s+)?filters?)?|"
    r"contact\s+form|hero\s+section|dark\s+mode|blog|cms|filters?|booking\s+system|appointment\s+booking|booking|calendar|"
    r"frequently\s+asked\s+questions?|faqs?(?:\s+sections?)?|help\s+cent(?:er|re)|"
    r"browse\s+products|product\s+catalog(?:ue)?|downloadable\s+brochures?|track\s+(?:their\s+)?orders|order\s+tracking|"
    r"managing\s+products(?:\s+and\s+orders)?|"
    r"real[- ]?time\s+chat|realtime\s+chat|live\s+chat|"
    r"file\s+uploads?|image\s+uploads?|upload\s+(?:files?|documents?|images?)|"
    r"multilingual|multi[- ]?language|multiple\s+languages?|translations?|"
    r"ai\s+assistants?|ai\s+chatbots?|ai\s+features?|chatbots?|"
    r"newsletter(?:\s+subscriptions?)?|analytics|admin\s+(?:panel|dashboard)|notifications?|cart|wishlist|reviews?|"
    r"image\s+gallery|photo\s+gallery|gallery|testimonials?)\b",
    re.IGNORECASE,
)
_GOAL_RE = re.compile(
    r"\b(?:to\s+(?:sell|attract|collect|capture|showcase|book|track|manage|automate|increase|generate|grow|accept|receive|handle|promote|organize|schedule|help|support|educate|inform|connect|find|compare)\s+[\w][\w\s'’&/-]{2,55}|for\s+(?:tracking|managing|booking|selling|showcasing|collecting|organizing|scheduling)\s+[\w][\w\s'’&/-]{2,45})\b",
    re.IGNORECASE,
)
_GOAL_PREFIX_RE = re.compile(
    r"\b(?:project\s+)?goal\s*(?:is|=|:)\s*(?P<goal>[^.!?\n;]+)",
    re.IGNORECASE,
)
_GOAL_FEATURE_ACTION_RE = re.compile(
    r"\b(?:and|also|plus)\s+"
    r"(?:add|include|implement|build|create|provide|integrate|enable|support|offer|show|display|set\s+up)"
    r"\b(?:\s+[\w'’\-]+)*\s*$",
    re.IGNORECASE,
)
_SEARCH_QUALIFIER_STOPWORDS = frozenset(
    {
        "add",
        "and",
        "a",
        "an",
        "the",
        "with",
        "need",
        "want",
        "include",
        "implement",
        "build",
        "create",
        "support",
        "use",
        "feature",
        "can",
        "could",
        "should",
        "will",
        "must",
        "may",
        "might",
        "does",
        "do",
        "did",
        "to",
        "no",
        "not",
        "without",
    }
)
_DOD_RE = re.compile(
    r"\b(?:mobile[- ]?responsive|responsive\s+(?:design|layouts?)|accessibility|accessible|wcag(?:\s+\d+(?:\.\d+)?)?(?:\s+a{1,3})?|"
    r"seo\s+ready|lighthouse\s+\d+\+?|source\s+code\s+handover|gdpr\s+compliant|"
    r"https|ssl|2fa|mfa|two[- ]?factor|encryption|encrypted|security|secure)\b",
    re.IGNORECASE,
)
_CONCRETE_STYLE_CLAUSE_RE = re.compile(
    r"(?:#[0-9a-fA-F]{3,8}\b|"
    r"(?:dark\s+blue|light\s+blue|navy\s+blue|sky\s+blue|royal\s+blue|black\s+and\s+white|"
    r"blue\s+and\s+white|dark\s+blue\s+and\s+white|[a-z]+\s+and\s+[a-z]+\s+(?:colou?r\s*)?(?:scheme|palette|interface|theme))(?:\s+colou?r\s*(?:scheme|palette|theme))?|"
    r"(?:colou?r\s*(?:scheme|palette|theme)|dark\s+theme|light\s+theme|pastel\s+theme|monochrome)\b|"
    r"https?://\S+)",
    re.IGNORECASE,
)
_AUDIENCE_RE = re.compile(
    r"\bfor\s+(?:our\s+|my\s+|a\s+)?(?:small\s+businesses?|startups?|students?|tutors?|teachers?|patients?|customers?|shoppers?|users?|b2b\s+clients?|enterprise\s+clients?|parents?|freelancers?|developers?|designers?|buyers?)\b",
    re.IGNORECASE,
)


_TEMPLATE_QUESTION_PREFIX_RE = re.compile(
    r"^\s*(?:[-•*]\s*|\d+[.)]\s*)?\[Question\s+to\s+confirm\b[^\]]*\]\s*:?",
    re.IGNORECASE,
)
_LEGACY_QUESTION_CLAUSE_RE = re.compile(
    r"^\s*(?:[-•*]\s*|\d+[.)]\s*)?(?:\[\s?\]\s*)?(?:"
    r"discovery\s+questions?\b"
    r"|open\s+questions?\b"
    r"|questions?\s+for\s+(?:the\s+)?client\b"
    r"|questions?\s+to\s+ask\b"
    r"|confirm\s+with\s+(?:the\s+)?client\b"
    r"|not\s+confirmed\s+scope\b"
    r")"
    r"|^\s*[-*]\s*\[\s\]\s+"
    r"|\(\s*not\s+confirmed(?:\s+scope)?\s*\)",
    re.IGNORECASE,
)
_UNMARKED_DISCOVERY_QUESTION_RE = re.compile(
    r"^\s*(?:[-•*]\s*|\d+[.)]\s*)?(?:is|are|do|does|should|which)\b.+\b(?:needed|required|included|static|at\s+launch|need)\b",
    re.IGNORECASE,
)
_SENTENCE_SPLIT_RE = re.compile(r"(?<!\b[Rr]s)\.|[!?\n;—]+|(?<!\d)–(?!\s*(?:₹|\$|€|£)?\d)")
_COMMA_SPLIT_RE = re.compile(r"(?<!\d),(?!\d)")


def _iter_clauses_with_offsets(text: str) -> list[tuple[int, str, bool]]:
    """Split text into clauses keeping exact start offsets and flagging template/interrogative questions.

    Evaluates full sentences before splitting on commas so multi-clause questions
    like 'Is a CMS or blog needed, or are pages static?' are skipped as one question.
    """
    sentence_spans: list[tuple[int, int, str]] = []
    pos = 0
    for sep in _SENTENCE_SPLIT_RE.finditer(text):
        raw_slice = text[pos : sep.start()]
        lead = len(raw_slice) - len(raw_slice.lstrip())
        trail = len(raw_slice) - len(raw_slice.rstrip())
        s_start = pos + lead
        s_end = sep.start() - trail
        if s_end > s_start:
            sentence_spans.append((s_start, s_end, sep.group(0)))
        pos = sep.end()
    if pos < len(text):
        raw_slice = text[pos:]
        lead = len(raw_slice) - len(raw_slice.lstrip())
        trail = len(raw_slice) - len(raw_slice.rstrip())
        s_start = pos + lead
        s_end = len(text) - trail
        if s_end > s_start:
            sentence_spans.append((s_start, s_end, ""))

    spans: list[tuple[int, str, bool]] = []
    for s_start, s_end, delim in sentence_spans:
        sentence = text[s_start:s_end]
        is_q = bool(
            _TEMPLATE_QUESTION_PREFIX_RE.search(sentence)
            or _LEGACY_QUESTION_CLAUSE_RE.search(sentence)
            or (
                "?" in delim
                and _UNMARKED_DISCOVERY_QUESTION_RE.match(sentence)
            )
        )
        if is_q:
            spans.append((s_start, sentence, True))
            continue

        c_pos = s_start
        for c_sep in _COMMA_SPLIT_RE.finditer(sentence):
            abs_sep_start = s_start + c_sep.start()
            abs_sep_end = s_start + c_sep.end()
            sub_slice = text[c_pos:abs_sep_start]
            sub_lead = len(sub_slice) - len(sub_slice.lstrip())
            sub_trail = len(sub_slice) - len(sub_slice.rstrip())
            c_start = c_pos + sub_lead
            c_end = abs_sep_start - sub_trail
            if c_end > c_start:
                spans.append((c_start, text[c_start:c_end], False))
            c_pos = abs_sep_end
        if c_pos < s_end:
            sub_slice = text[c_pos:s_end]
            sub_lead = len(sub_slice) - len(sub_slice.lstrip())
            sub_trail = len(sub_slice) - len(sub_slice.rstrip())
            c_start = c_pos + sub_lead
            c_end = s_end - sub_trail
            if c_end > c_start:
                spans.append((c_start, text[c_start:c_end], False))
    return spans


def _span_negated(clause: str, rel_s: int, rel_e: int, topic: str) -> bool:
    """Return True only if negation in the clause grammatically scopes over this matched span."""
    return _negation_applies_to_span(clause, rel_s, rel_e, topic=topic)


def _is_existing_asset_mention(clause: str, matched: str) -> bool:
    return bool(_DESIGN_ASSET_ONLY_RE.match(matched.strip()) and _EXISTING_ASSET_CLAUSE_RE.search(clause))


def _trim_goal_before_feature(
    clause: str, start: int, end: int
) -> tuple[int, int, str]:
    for feature in _FEATURES_RE.finditer(clause, start, end):
        prefix = clause[start : feature.start()]
        boundaries = list(_GOAL_FEATURE_ACTION_RE.finditer(prefix))
        if not boundaries:
            continue
        end = start + boundaries[-1].start()
        while end > start and (clause[end - 1].isspace() or clause[end - 1] in ",;:-"):
            end -= 1
        break
    return start, end, clause[start:end]


_OPTIONAL_CLAUSE_RE = re.compile(
    r"\b(?:optional|nice\s+to\s+have|would\s+be\s+nice|not\s+compulsory|if\s+time\s+permits|"
    r"phase\s*2|ho\s+toh\s+achha|zaroori\s+nahi|compulsory\s+nahi)\b",
    re.IGNORECASE,
)


def extract_rules_claims(text: str) -> list[dict[str, Any]]:
    """Extract candidate claims deterministically from text for rules_only mode."""
    candidates: list[dict[str, Any]] = []
    clause_entries = _iter_clauses_with_offsets(text)
    clauses = [c for _s, c, is_q in clause_entries if not is_q]
    payments_explicitly_excluded = any(
        (m := _PAYMENTS_RE.search(c)) is not None
        and _span_negated(c, m.start(), m.end(), "payments")
        and not _CHECKOUT_PHRASE_RE.fullmatch(m.group(0).strip())
        for c in clauses
    ) or bool(
        re.search(
            r"\b(?:no|without|don'?t\s+need|do\s+not\s+want|skip)\s+(?:online\s+)?payments?\b"
            r"|\b(?:online\s+)?payments?\s+(?:nahi\s+chahiye|nahi|mat\s+daalna|zaroorat\s+nahi)\b",
            " ".join(clauses),
            re.IGNORECASE,
        )
    )

    in_template_line = False
    last_line_start = -1
    for clause_start, clause, is_question_clause in clause_entries:
        line_start = text.rfind("\n", 0, clause_start) + 1
        if line_start != last_line_start:
            last_line_start = line_start
            next_nl = text.find("\n", line_start)
            line_text = text[line_start : next_nl if next_nl != -1 else len(text)]
            in_template_line = bool(_TEMPLATE_QUESTION_PREFIX_RE.search(line_text))
        if is_question_clause or in_template_line:
            continue

        hedged = bool(find_hedge_matches(clause))
        optional_clause = bool(_OPTIONAL_CLAUSE_RE.search(clause))

        # 1. Deliverable (use span-local negation and span-local hedging so "with an optional blog" does not downgrade website)
        for pattern, desc in _DELIVERABLE_PATTERNS:
            m = pattern.search(clause)
            if m:
                if _is_existing_asset_mention(clause, m.group(0)):
                    continue
                is_neg = _span_negated(clause, m.start(), m.end(), "deliverable")
                is_hedged = _hedge_applies_to_span(clause, m.start(), m.end())
                if is_neg and re.match(r"^(?:mobile\s+app|mobile\s+application|android\s+app|ios\s+app)$", m.group(0).strip(), re.IGNORECASE):
                    break
                candidates.append(
                    {
                        "topic": "deliverable",
                        "label": "excluded" if is_neg else ("unclear" if (is_hedged or "something like" in clause.lower()) else "confirmed"),
                        "text": desc,
                        "quote": m.group(0),
                        "start": clause_start + m.start(),
                        "end": clause_start + m.end(),
                        "reason": "Detected deliverable keyword (rules mode)",
                        "confidence": 0.78,
                    }
                )
                break

        # 2. Goal
        prefix_goal = _GOAL_PREFIX_RE.search(clause)
        if prefix_goal:
            goal_start, goal_end = prefix_goal.span("goal")
            while goal_start < goal_end and clause[goal_start].isspace():
                goal_start += 1
            while goal_end > goal_start and clause[goal_end - 1].isspace():
                goal_end -= 1
            goal_matches = [
                _trim_goal_before_feature(clause, goal_start, goal_end)
            ]
        else:
            goal_matches = [
                _trim_goal_before_feature(clause, match.start(), match.end())
                for match in _GOAL_RE.finditer(clause)
            ]
        seen_goal_quotes: set[str] = set()
        for gs, ge, goal_quote in goal_matches:
            goal_key = goal_quote.casefold()
            if not goal_quote or goal_key in seen_goal_quotes:
                continue
            seen_goal_quotes.add(goal_key)
            is_neg = _span_negated(clause, gs, ge, "goal")
            candidates.append(
                {
                    "topic": "goal",
                    "label": "excluded" if is_neg else ("unclear" if hedged else "confirmed"),
                    "text": f"Goal: {goal_quote}",
                    "quote": goal_quote,
                    "start": clause_start + gs,
                    "end": clause_start + ge,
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
                    "start": clause_start + m_pages.start(),
                    "end": clause_start + m_pages.end(),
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
                    "start": clause_start,
                    "end": clause_start + len(clause),
                    "reason": "Pages mentioned with uncertainty (rules mode)",
                    "confidence": 0.7,
                }
            )

        # 4. Budget
        m_budget = _BUDGET_RE.search(clause)
        if m_budget:
            budget_quote = m_budget.group(0).strip()
            candidates.append(
                {
                    "topic": "budget",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Budget stated as {budget_quote}",
                    "quote": budget_quote,
                    "start": clause_start + m_budget.start(),
                    "end": clause_start + m_budget.start() + len(budget_quote),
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
                    "start": clause_start,
                    "end": clause_start + len(clause),
                    "reason": "Budget limit is open/unconstrained (rules mode)",
                    "confidence": 0.78,
                }
            )
        elif "budget" in clause.lower() and (
            "flexible" in clause.lower()
            or hedged
            or re.search(
                r"\b(?:undecided|not\s+(?:yet\s+)?(?:decided|finali[sz]ed|determined|fixed|sure|set)|"
                r"yet\s+to\s+be\s+(?:decided|determined|finali[sz]ed)|"
                r"haven'?t\s+(?:been\s+)?(?:decided|finali[sz]ed|set)|have\s+not\s+(?:been\s+)?(?:decided|finali[sz]ed|set)|"
                r"hasn'?t\s+(?:been\s+)?(?:decided|finali[sz]ed|set)|"
                r"will\s+be\s+discussed(?:\s+later)?|discuss\s+(?:the\s+)?budget\s+later|discussed\s+later|"
                r"to\s+be\s+(?:decided|confirmed|discussed|determined)|tbd|"
                r"abhi\s+(?:budget\s+)?(?:decide|fix|final)\s+nahi(?:\s+hua)?|"
                r"budget\s+abhi\s+(?:decide|fix|final)\s+nahi(?:\s+hua)?|"
                r"baad\s+mein\s+bataye?nge)\b",
                clause,
                re.IGNORECASE,
            )
        ):
            candidates.append(
                {
                    "topic": "budget",
                    "label": "unclear",
                    "text": "Budget is described as flexible/undecided",
                    "quote": clause,
                    "start": clause_start,
                    "end": clause_start + len(clause),
                    "reason": "Budget is not finalized (rules mode)",
                    "confidence": 0.76,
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
                    "start": clause_start + m_deadline.start(),
                    "end": clause_start + m_deadline.end(),
                    "reason": "Detected date reference (rules mode)",
                    "confidence": 0.82,
                }
            )
        elif (
            any(k in clause.lower() for k in ("deadline", "timeline", "launch", "schedule", "delivery"))
            and (
                "flexible" in clause.lower()
                or hedged
                or re.search(r"\b(?:no\s+fixed|not\s+fixed|no\s+strict|open|tbd|to\s+be\s+decided)\b", clause, re.IGNORECASE)
            )
        ) or re.search(
            r"\b(?:no\s+rush|no\s+hurry|not\s+urgent|whenever\s+(?:it(?:'s|\s+is)\s+)?ready|no\s+fixed\s+deadline)\b",
            clause,
            re.IGNORECASE,
        ):
            m_flex = re.search(
                r"\b(?:no\s+rush|no\s+hurry|not\s+urgent|whenever\s+(?:it(?:'s|\s+is)\s+)?ready|no\s+fixed\s+deadline|flexible)\b",
                clause,
                re.IGNORECASE,
            )
            candidates.append(
                {
                    "topic": "deadline",
                    "label": "unclear",
                    "text": "Deadline is described as flexible/uncertain",
                    "quote": m_flex.group(0) if m_flex else clause,
                    "start": clause_start + (m_flex.start() if m_flex else 0),
                    "end": clause_start + (m_flex.end() if m_flex else len(clause)),
                    "reason": "Deadline is not fixed (rules mode)",
                    "confidence": 0.78,
                }
            )

        # 6. Platform
        for m_platform in _PLATFORM_RE.finditer(clause):
            if "website" not in m_platform.group(0).lower():
                is_neg = _span_negated(clause, m_platform.start(), m_platform.end(), "platform")
                candidates.append(
                    {
                        "topic": "platform",
                        "label": "excluded" if is_neg else ("unclear" if hedged else "confirmed"),
                        "text": f"Platform: {m_platform.group(0)}",
                        "quote": m_platform.group(0),
                        "start": clause_start + m_platform.start(),
                        "end": clause_start + m_platform.end(),
                        "reason": "Detected platform keyword (rules mode)",
                        "confidence": 0.76,
                    }
                )

        # 7. Hosting & Maintenance
        for m_host in _HOSTING_RE.finditer(clause):
            is_neg = _span_negated(clause, m_host.start(), m_host.end(), "hosting")
            candidates.append(
                {
                    "topic": "hosting",
                    "label": "excluded" if is_neg else ("unclear" if hedged else "confirmed"),
                    "text": f"Hosting: {m_host.group(0)}",
                    "quote": m_host.group(0),
                    "start": clause_start + m_host.start(),
                    "end": clause_start + m_host.end(),
                    "reason": "Detected hosting keyword (rules mode)",
                    "confidence": 0.76,
                }
            )

        m_maint = _MAINTENANCE_RE.search(clause)
        if m_maint:
            is_neg = _span_negated(clause, m_maint.start(), m_maint.end(), "maintenance")
            candidates.append(
                {
                    "topic": "maintenance",
                    "label": "excluded" if is_neg else ("unclear" if hedged else "confirmed"),
                    "text": f"Maintenance: {m_maint.group(0)}",
                    "quote": m_maint.group(0),
                    "start": clause_start + m_maint.start(),
                    "end": clause_start + m_maint.end(),
                    "reason": "Detected maintenance keyword (rules mode)",
                    "confidence": 0.76,
                }
            )

        # 8. Payments, Accounts, Integrations
        for m_pay in _PAYMENTS_RE.finditer(clause):
            pay_txt = m_pay.group(0)
            is_neg = _span_negated(clause, m_pay.start(), m_pay.end(), "payments")
            if (
                payments_explicitly_excluded
                and not is_neg
                and _CHECKOUT_PHRASE_RE.fullmatch(pay_txt.strip())
            ):
                candidates.append(
                    {
                        "topic": "features",
                        "label": "unclear" if hedged else "confirmed",
                        "text": f"Feature requested: {pay_txt}",
                        "quote": pay_txt,
                        "start": clause_start + m_pay.start(),
                        "end": clause_start + m_pay.end(),
                        "reason": "Detected checkout feature while online payments excluded (rules mode)",
                        "confidence": 0.78,
                    }
                )
            else:
                candidates.append(
                    {
                        "topic": "payments",
                        "label": "excluded" if is_neg else ("unclear" if hedged else "confirmed"),
                        "text": (
                            f"{pay_txt} excluded"
                            if is_neg
                            else (f"Optional requirement: {pay_txt}" if optional_clause else f"Payments: {pay_txt}")
                        ),
                        "quote": pay_txt,
                        "start": clause_start + m_pay.start(),
                        "end": clause_start + m_pay.end(),
                        "reason": (
                            "Optional / not compulsory wording in clause (rules mode)"
                            if optional_clause and not is_neg
                            else "Detected payment keyword (rules mode)"
                        ),
                        "confidence": 0.72 if optional_clause else 0.8,
                    }
                )

        for m_acc in _ACCOUNTS_RE.finditer(clause):
            is_neg = _span_negated(clause, m_acc.start(), m_acc.end(), "accounts")
            candidates.append(
                {
                    "topic": "accounts",
                    "label": "excluded" if is_neg else ("unclear" if hedged else "confirmed"),
                    "text": (
                        f"{m_acc.group(0)} excluded"
                        if is_neg
                        else (f"Optional requirement: {m_acc.group(0)}" if optional_clause else f"Accounts: {m_acc.group(0)}")
                    ),
                    "quote": m_acc.group(0),
                    "start": clause_start + m_acc.start(),
                    "end": clause_start + m_acc.end(),
                    "reason": (
                        "Optional / not compulsory wording in clause (rules mode)"
                        if optional_clause and not is_neg
                        else "Detected accounts keyword (rules mode)"
                    ),
                    "confidence": 0.72 if optional_clause else 0.8,
                }
            )

        for m_int in _INTEGRATIONS_RE.finditer(clause):
            is_neg = _span_negated(clause, m_int.start(), m_int.end(), "integrations")
            candidates.append(
                {
                    "topic": "integrations",
                    "label": "excluded" if is_neg else ("unclear" if hedged else "confirmed"),
                    "text": (
                        f"Integration with {m_int.group(0)} excluded"
                        if is_neg
                        else (f"Optional requirement: {m_int.group(0)}" if optional_clause else f"Integration: {m_int.group(0)}")
                    ),
                    "quote": m_int.group(0),
                    "start": clause_start + m_int.start(),
                    "end": clause_start + m_int.end(),
                    "reason": (
                        "Optional / not compulsory wording in clause (rules mode)"
                        if optional_clause and not is_neg
                        else "Detected integration keyword (rules mode)"
                    ),
                    "confidence": 0.72 if optional_clause else 0.78,
                }
            )

        # 9. Content & Definition of Done
        for m_cont in _CONTENT_RE.finditer(clause):
            candidates.append(
                {
                    "topic": "content",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Content: {m_cont.group(0)}",
                    "quote": m_cont.group(0),
                    "start": clause_start + m_cont.start(),
                    "end": clause_start + m_cont.end(),
                    "reason": "Detected content readiness phrase (rules mode)",
                    "confidence": 0.76,
                }
            )

        for m_dod in _DOD_RE.finditer(clause):
            candidates.append(
                {
                    "topic": "definition_of_done",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"Acceptance criteria: {m_dod.group(0)}",
                    "quote": m_dod.group(0),
                    "start": clause_start + m_dod.start(),
                    "end": clause_start + m_dod.end(),
                    "reason": "Detected completion criteria (rules mode)",
                    "confidence": 0.76,
                }
            )

        # 10. Features
        for m_feat in _FEATURES_RE.finditer(clause):
            feat_s, feat_e = m_feat.span(0)
            feat_str = m_feat.group(0)
            feature_words = feat_str.split()
            if (
                len(feature_words) >= 2
                and feature_words[0].casefold() in _SEARCH_QUALIFIER_STOPWORDS
                and feature_words[1].casefold() == "search"
            ):
                trim_delta = len(feat_str) - len(feat_str[len(feature_words[0]) :].lstrip())
                feat_s += trim_delta
                feat_str = feat_str[trim_delta:].strip()
            is_neg = _span_negated(clause, feat_s, feat_e, "features")
            candidates.append(
                {
                    "topic": "features",
                    "label": "excluded" if is_neg else ("unclear" if hedged else "confirmed"),
                    "text": f"{feat_str} excluded" if is_neg else f"Feature requested: {feat_str}",
                    "quote": feat_str,
                    "start": clause_start + feat_s,
                    "end": clause_start + feat_e,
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
                    "start": clause_start + m_aud.start(),
                    "end": clause_start + m_aud.end(),
                    "reason": "Detected audience keyword (rules mode)",
                    "confidence": 0.74,
                }
            )

        # 12. Concrete visual style vs vague style/timing/budget terms
        m_concrete_style = _CONCRETE_STYLE_CLAUSE_RE.search(clause)
        if m_concrete_style:
            candidates.append(
                {
                    "topic": "style",
                    "label": "unclear" if hedged else "confirmed",
                    "text": f"UI/Style specified: {m_concrete_style.group(0)}",
                    "quote": m_concrete_style.group(0),
                    "start": clause_start + m_concrete_style.start(),
                    "end": clause_start + m_concrete_style.end(),
                    "reason": "Detected concrete colour/theme/reference style specification (rules mode)",
                    "confidence": 0.8,
                }
            )

        for term in VAGUE_TERMS:
            m_vague = re.search(rf"(?<!\w){re.escape(term)}(?!\w)", clause, re.IGNORECASE)
            if not m_vague:
                continue
            if term in ("quickly", "asap", "soon", "fast", "jaldi"):
                topic = "deadline"
            elif term == "flexible":
                low_clause = clause.lower()
                if any(k in low_clause for k in ("deadline", "timeline", "launch", "schedule", "delivery")):
                    topic = "deadline"
                else:
                    topic = "budget"
            else:
                if m_concrete_style is not None:
                    continue
                topic = "style"
            candidates.append(
                {
                    "topic": topic,
                    "label": "unclear",
                    "text": f"{topic.capitalize()} described as '{m_vague.group(0)}'",
                    "quote": m_vague.group(0),
                    "start": clause_start + m_vague.start(),
                    "end": clause_start + m_vague.end(),
                    "reason": "Vague term without concrete definition",
                    "confidence": 0.8,
                }
            )

    return candidates

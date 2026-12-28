"""Deterministic input-intent validation layer (Feature 2).

Runs BEFORE requirement extraction to distinguish legitimate project requests,
follow-ups, ambiguous project intents, greetings, arithmetic, unrelated prompts,
and nonsense/unintelligible inputs without external LLM dependencies.
"""

import ast
import operator
import re
from typing import Literal, Optional

from pydantic import BaseModel

IntentCategory = Literal[
    "valid_project",
    "project_clarification_or_update",
    "ambiguous_project",
    "greeting",
    "arithmetic",
    "unrelated_request",
    "nonsense",
    "empty_or_invalid",
]


class InputIntentResult(BaseModel):
    """Structured result of pre-extraction input intent validation."""

    category: IntentCategory
    accepted: bool
    reason: str
    assistant_message: Optional[str] = None
    computed_answer: Optional[str] = None
    suggested_prompt: Optional[str] = None


class IntentValidateRequest(BaseModel):
    """Request body for POST /intake/validate-intent."""

    request_text: str = ""
    has_existing_project: bool = False


_BIN_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_CLARIFICATION_PREFIX_RE = re.compile(
    r"^\s*(?:Clarification\s*[-–—]\s*\w+:|Additional\s+client\s+input\s*:|Update\s*:|Out\s+of\s+scope\s*:)",
    re.MULTILINE | re.IGNORECASE,
)

_STRONG_PROJECT_RE = re.compile(
    r"\b(?:"
    r"e-?commerce|websites?|web\s*sites?|web\s*apps?|mobile\s+apps?|android\s+apps?|ios\s+apps?|"
    r"apps?|applications?|landing\s+pages?|dashboards?|portals?|saas|softwares?|platforms?|systems?|"
    r"portfolios?|redesign|wireframes?|mockups?|prototypes?|ui/ux|chatbots?|cms|crm|erp|"
    r"shop|online\s+stores?|stores?|booking|appointments?|checkout|shopping\s+cart|cart|"
    r"online\s+payments?|payments?|payment\s+processing|payment\s+system|payment\s+gateway|"
    r"user\s+login|logins?|user\s+accounts?|accounts?|admin\s+panel|admin\s+dashboard|"
    r"contact\s+form|gallery|blog|search\s+filters?|notifications?|analytics|"
    r"ios|android|shopify|wordpress|webflow|react|next\.?js|flutter|vercel|netlify|aws|render|"
    r"hosting|domain|maintenance|responsive|seo|wcag|accessibility|integrations?|webhooks?|apis?|"
    r"budget|deadlines?|timelines?|deliverables?|requirements?|scope|project\s+goal|goal:|"
    r"target\s+audience|clients?|customers?|users?|banani|chahiye"
    r")\b|[₹$€£]",
    re.IGNORECASE,
)

_PROJECT_BUILD_VERB_RE = re.compile(
    r"\b(?:build|create|make|develop|design|launch|automate|integrate|track|manage|sell|showcase|schedule|collect|book)\b",
    re.IGNORECASE,
)

_AMBIGUOUS_PROJECT_RE = re.compile(
    r"^(?:i|we)?\s*(?:need|want|would\s+like|looking\s+for|planning|trying\s+to\s+(?:build|make|create))\s+"
    r"(?:an?|the)?\s*(?:app|application|website|web\s*app|site|tool|project|system|platform|software|solution)\s*[.!?]*$",
    re.IGNORECASE,
)

_GREETING_RE = re.compile(
    r"^(?:hi|hello|hey|helo|hii+|hola|namaste|yo|sup|greetings|"
    r"good\s+(?:morning|afternoon|evening|night)|"
    r"how\s+are\s+you(?:\s+doing)?|what'?s\s+up|thanks?|thank\s+you|bye|goodbye)[!.,?\s]*$",
    re.IGNORECASE,
)

_ARITH_PREFIX_RE = re.compile(
    r"^(?:(?:what\s+is|what'?s|calc(?:ulate)?|compute|solve|evaluate|find)\s+)?",
    re.IGNORECASE,
)
_ARITH_EXPR_RE = re.compile(
    r"^\s*[-+]?\d+(?:\.\d+)?(?:\s*[+\-*/x×÷%^]\s*[-+]?\d+(?:\.\d+)?)+(?:\s*=\s*\??|\s*\?)?\s*$",
    re.IGNORECASE,
)

_WORD_MATH_RE = re.compile(
    r"^(?:what\s+is|what'?s|calculate|compute)?\s*([-+]?\d+(?:\.\d+)?)\s+"
    r"(plus|minus|times|multiplied\s+by|divided\s+by|over|mod)\s+"
    r"([-+]?\d+(?:\.\d+)?)(?:\s*=\s*\??|\s*\?)?\s*$",
    re.IGNORECASE,
)

_UNRELATED_EXPLICIT_RE = re.compile(
    r"\b(?:"
    r"tell\s+me\s+a\s+joke|tell\s+(?:a\s+)?joke|crack\s+a\s+joke|"
    r"write\s+(?:me\s+)?a\s+poem|poem\s+about|write\s+(?:me\s+)?a\s+(?:story|essay|song|haiku|letter)|"
    r"sing\s+a\s+song|meaning\s+of\s+life|capital\s+of|"
    r"weather\s+(?:in|today|tomorrow|forecast)|who\s+(?:won|is\s+the\s+president|invented|discovered)|"
    r"what\s+is\s+(?:the\s+tallest|the\s+largest|the\s+speed\s+of|quantum|photosynthesis)|"
    r"recipe\s+for|how\s+to\s+cook|play\s+chess|horoscope|zodiac|trivia|riddle"
    r")\b",
    re.IGNORECASE,
)

_SHORT_KNOWN_ANSWERS: frozenset[str] = frozenset(
    {"none", "n/a", "tbd", "skip", "not sure", "not decided", "decide later", "web", "ios", "android", "vercel", "aws", "netlify", "stripe", "razorpay", "paypal", "upi"}
)

_KEYBOARD_ROWS = ("qwertyuiop", "asdfghjkl", "zxcvbnm")
_COMMON_SHORT_REAL_WORDS = frozenset(
    {"hi", "hey", "ok", "no", "yes", "app", "web", "crm", "erp", "pos", "lms", "api", "seo", "cms", "mvp", "ui", "ux", "ios"}
)


def _safe_eval_arithmetic(raw: str) -> Optional[tuple[str, str]]:
    """Safely evaluate basic arithmetic without eval(). Returns (expr_display, result_str)."""
    text = raw.strip()
    if len(text) > 80:
        return None

    m_word = _WORD_MATH_RE.match(text)
    if m_word:
        op_map = {
            "plus": "+",
            "minus": "-",
            "times": "*",
            "multiplied by": "*",
            "divided by": "/",
            "over": "/",
            "mod": "%",
        }
        a_str = m_word.group(1)
        word_op = " ".join(m_word.group(2).lower().split())
        b_str = m_word.group(3)
        sym = op_map.get(word_op)
        if not sym:
            return None
        expr_clean = f"{a_str} {sym} {b_str}"
    else:
        body = _ARITH_PREFIX_RE.sub("", text).strip()
        if not _ARITH_EXPR_RE.match(body):
            return None
        expr_clean = re.sub(r"(\s*=\s*\??|\s*\?)\s*$", "", body).strip()

    expr_display = re.sub(r"\s+", " ", expr_clean).strip()
    expr_py = (
        expr_clean.replace("×", "*")
        .replace("÷", "/")
        .replace("x", "*")
        .replace("X", "*")
        .replace("^", "**")
    )

    try:
        tree = ast.parse(expr_py, mode="eval")
    except SyntaxError:
        return None

    def _eval_node(node: ast.AST) -> float:
        if isinstance(node, ast.Expression):
            return _eval_node(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            val = float(node.value)
            if abs(val) > 1e9:
                raise ValueError("number too large")
            return val
        if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
            return _UNARY_OPS[type(node.op)](_eval_node(node.operand))
        if isinstance(node, ast.BinOp) and type(node.op) in _BIN_OPS:
            left = _eval_node(node.left)
            right = _eval_node(node.right)
            if isinstance(node.op, (ast.Div, ast.Mod)) and right == 0:
                raise ZeroDivisionError("division by zero")
            if isinstance(node.op, ast.Pow) and abs(right) > 20:
                raise ValueError("exponent too large")
            res = float(_BIN_OPS[type(node.op)](left, right))
            if abs(res) > 1e12:
                raise ValueError("result overflow")
            return res
        raise ValueError("unsupported AST node")

    try:
        result = _eval_node(tree)
    except Exception:
        return None

    if result.is_integer():
        result_str = str(int(result))
    else:
        result_str = f"{result:.6g}"
    return expr_display, result_str


def _looks_like_gibberish_token(tok: str) -> bool:
    low = tok.lower()
    if len(low) <= 2:
        return low not in _COMMON_SHORT_REAL_WORDS and not low.isdigit()
    if low in _COMMON_SHORT_REAL_WORDS or low.isdigit():
        return False
    # Repeated character run like "aaaaa", "zzzzz", "hhhaa"
    if len(set(low)) <= 2 and len(low) >= 4:
        return True
    # Keyboard walk >= 5 chars
    for row in _KEYBOARD_ROWS:
        if len(low) >= 5 and (low in row or low in row[::-1]):
            return True
    # Long token without any vowel (excluding numbers)
    letters = [c for c in low if c.isalpha()]
    if len(letters) >= 5 and not any(c in "aeiouy" for c in letters):
        return True
    # 5+ consecutive consonants in English/Hinglish text
    if re.search(r"[bcdfghjklmnpqrstvwxz]{5,}", low):
        return True
    return False


def _is_nonsense(text: str) -> bool:
    stripped = text.strip()
    if not stripped:
        return False
    # Only emojis / symbols / punctuation (no letters or digits)
    alnum_chars = re.findall(r"[^\W_]", stripped, flags=re.UNICODE)
    if not alnum_chars:
        return True
    words = re.findall(r"[A-Za-z0-9']+", stripped)
    if not words:
        return True
    if len(words) == 1 and words[0].lower() in _SHORT_KNOWN_ANSWERS:
        return False
    gibberish_count = sum(1 for w in words if _looks_like_gibberish_token(w))
    if len(words) == 1 and gibberish_count == 1:
        return True
    if len(words) >= 2 and (gibberish_count / len(words)) >= 0.6:
        return True
    return False


def classify_input_intent(
    raw_text: str,
    *,
    is_followup: bool = False,
) -> InputIntentResult:
    """Classify input intent deterministically before requirement extraction."""
    text = (raw_text or "").strip()
    if not text:
        return InputIntentResult(
            category="empty_or_invalid",
            accepted=False,
            reason="Input is empty or contains only whitespace.",
            assistant_message=(
                "Please enter a client request or project description before analyzing."
            ),
        )

    # Reject emojis-only / gibberish EVEN on follow-up before polluting scope
    if _is_nonsense(text):
        return InputIntentResult(
            category="nonsense",
            accepted=False,
            reason="Input appears to be random characters, symbols, or unintelligible text.",
            assistant_message=(
                "I couldn't recognise that as a project request. Tell us what you want to build "
                "(for example: 'Build a 5-page booking website for a dental clinic with budget ₹30,000')."
            ),
            suggested_prompt="Build a portfolio website for a photographer.",
        )

    has_clar_prefix = bool(_CLARIFICATION_PREFIX_RE.search(text))
    has_strong_project = bool(_STRONG_PROJECT_RE.search(text))
    has_build_verb = bool(_PROJECT_BUILD_VERB_RE.search(text))

    # Greeting check (check even on short inputs without build signals)
    if _GREETING_RE.match(text):
        return InputIntentResult(
            category="greeting",
            accepted=False,
            reason="Conversational greeting detected rather than project requirements.",
            assistant_message=(
                "Hi! Welcome to BriefReady. Describe the project or client requirements you'd "
                "like to turn into a structured brief."
            ),
            suggested_prompt="Build a 3-page bakery website. Budget ₹20,000. Launch by 1 March.",
        )

    # Deterministic arithmetic check
    arith = _safe_eval_arithmetic(text)
    if arith is not None and not has_strong_project:
        expr_display, answer = arith
        computed = f"{expr_display} = {answer}"
        return InputIntentResult(
            category="arithmetic",
            accepted=False,
            reason="Simple arithmetic expression detected instead of a project brief.",
            computed_answer=computed,
            assistant_message=(
                f"{computed}.\n\n"
                "BriefReady is designed to convert project requirements into structured briefs. "
                "Tell us what you want to build, and we'll help you organise the requirements."
            ),
            suggested_prompt="Build an online store with UPI payments and order tracking.",
        )

    # Structured clarifications / follow-ups with valid project context
    if is_followup or has_clar_prefix:
        # If there is an explicit unrelated/joke/poem inside follow-up with zero project signal, still guard
        if _UNRELATED_EXPLICIT_RE.search(text) and not has_strong_project and not has_clar_prefix:
            return InputIntentResult(
                category="unrelated_request",
                accepted=False,
                reason="Follow-up appears unrelated to project requirements.",
                assistant_message=(
                    "BriefReady only adds project requirements to your brief. Describe the feature, "
                    "constraint, or clarification answer you want included."
                ),
            )
        return InputIntentResult(
            category="project_clarification_or_update",
            accepted=True,
            reason="Clarification answer or follow-up update detected.",
        )

    # Explicit joke / poem / general trivia request
    if _UNRELATED_EXPLICIT_RE.search(text) and not has_strong_project:
        return InputIntentResult(
            category="unrelated_request",
            accepted=False,
            reason="General conversational or creative request is outside project-brief scope.",
            assistant_message=(
                "BriefReady is designed for project requirements and technical scoping rather than "
                "general questions, jokes, or creative writing. Describe what software, website, "
                "app, or design you want to build."
            ),
            suggested_prompt="Build a booking mobile app for a fitness studio.",
        )

    # Ambiguous but genuine project opener like "I need an app." or "Need a website."
    if _AMBIGUOUS_PROJECT_RE.match(text):
        return InputIntentResult(
            category="ambiguous_project",
            accepted=True,
            reason="Ambiguous initial project intent detected; needs core goal and audience clarification.",
            assistant_message="What kind of application are you planning to build, and who will use it?",
        )

    # Single bare word or short fragment with zero project signals -> unrelated vs valid short request
    words = re.findall(r"[A-Za-z0-9'-]+", text)
    if not has_strong_project:
        # Check general knowledge / non-project questions ("What is photosynthesis?", long unrelated essay)
        is_non_project_q = bool(
            re.match(r"^(?:what|who|where|when|why|how)\b.+\??$", text, re.IGNORECASE)
        )
        if is_non_project_q and not has_build_verb:
            return InputIntentResult(
                category="unrelated_request",
                accepted=False,
                reason="General question with no software/product requirement signals.",
                assistant_message=(
                    "BriefReady converts client project requirements into structured briefs rather than "
                    "answering general questions. Share what you want to build, key features, or constraints."
                ),
                suggested_prompt="Build a website for a dental clinic with appointment booking.",
            )
        if not has_build_verb:
            # Very short unrelated phrase or long off-topic paragraph without any build or scope cues
            if len(words) <= 4 or len(words) >= 12:
                return InputIntentResult(
                    category="unrelated_request",
                    accepted=False,
                    reason="Input lacks recognizable software, website, design, or project-scoping intent.",
                    assistant_message=(
                        "This text does not look like a client project request. Tell BriefReady what "
                        "website, app, design, or automation you want to scope."
                    ),
                    suggested_prompt="Build a portfolio website for a photographer.",
                )

    return InputIntentResult(
        category="valid_project",
        accepted=True,
        reason="Valid project requirement input.",
    )

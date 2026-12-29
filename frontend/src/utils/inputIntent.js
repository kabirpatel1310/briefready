/**
 * Pre-extraction deterministic input-intent classifier (mirrors backend/app/intent.py).
 * Rejects greetings, arithmetic, jokes/poems/weather, random letters, emoji-only,
 * and unrelated prose before creating snapshots, Decision Ledger events, or briefs.
 */

const PROJECT_KEYWORD_RE =
  /\b(build|make|create|develop|design|redesign|website|web\s*app|site|app|mobile|android|ios|saas|dashboard|portal|store|shop|ecommerce|e-commerce|marketplace|landing\s*page|blog|cms|crm|erp|api|backend|frontend|bot|chatbot|automation|workflow|script|integration|webhook|database|login|signup|auth|payment|checkout|upi|stripe|razorpay|booking|calendar|chat|upload|notification|admin|panel|feature|page|pages|budget|deadline|launch|client|project|software|tool|platform|prototype|mvp|banana|banani|chahiye|karna|karwa|paisa|hazaar|inr|usd|rupee|₹|\$)\b/i;

const ARITHMETIC_RE = /^\s*\(?\s*-?\d+(?:\.\d+)?\s*\)?(?:\s*([+\-*/x×÷^])\s*\(?\s*-?\d+(?:\.\d+)?\s*\)?)+\s*[?=]?\s*$/i;
const ARITHMETIC_PHRASE_RE = /^\s*(?:what(?:'s| is)\s+|calculate\s+|compute\s+|solve\s+)?\(?\s*(-?\d+(?:\.\d+)?)\s*\)?\s*([+\-*/x×÷])\s*\(?\s*(-?\d+(?:\.\d+)?)\s*\)?\s*[?=]?\s*$/i;

const GREETING_RE =
  /^\s*(hi+|hello+|hey+|helo+|hola|namaste|yo|sup|good\s+(?:morning|afternoon|evening|night)|how\s+are\s+you(?:\s+doing)?|what'?s\s+up|thanks|thank\s+you|bye|goodbye)[!.?,;\s]*$/i;

const UNRELATED_REQUEST_RE =
  /^\s*(?:tell\s+(?:me\s+)?a\s+joke|write\s+(?:me\s+)?a\s+(?:poem|story|essay|song|haiku|letter)|sing\s+a\s+song|what(?:'s| is)\s+the\s+weather|weather\s+(?:today|tomorrow|in\s+)|who\s+(?:is|was)\s+(?:the\s+president|pm|prime\s+minister|ceo)|capital\s+of\s+|recipe\s+for\s+|translate\s+this)/i;

const DEFAULT_SUGGESTED_PROMPT =
  "Build a 5-page booking website for a dental clinic with online appointment requests, mobile-friendly design, no blog, and launch in 4 weeks.";

function safeComputeArithmetic(raw) {
  const m = String(raw || "").match(ARITHMETIC_PHRASE_RE);
  if (!m) return null;
  const a = Number(m[1]);
  const op = m[2].toLowerCase();
  const b = Number(m[3]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  let result;
  if (op === "+") result = a + b;
  else if (op === "-") result = a - b;
  else if (op === "*" || op === "x" || op === "×") result = a * b;
  else if (op === "/" || op === "÷") {
    if (b === 0) return null;
    result = a / b;
  } else return null;
  const formatted = Number.isInteger(result) ? String(result) : String(Number(result.toFixed(6)));
  return { expr: `${m[1]} ${m[2]} ${m[3]}`, answer: formatted };
}

function isRandomLettersOrEmoji(trimmed) {
  // Emoji / symbol only (no letters or digits at all)
  if (!/[a-zA-Z0-9\u0900-\u097F]/.test(trimmed)) {
    return true;
  }
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    const word = tokens[0].toLowerCase().replace(/[^a-z]/g, "");
    if (word.length >= 6 && !/[aeiou]/.test(word)) return true;
    // Keyboard mash patterns
    if (/^(?:asdf|qwer|zxcv|hjkl|jkl|uiop|qwerty|asdfghjkl|zxcvbnm)+$/i.test(word)) return true;
    if (word.length >= 6 && /(.)\1{3,}/.test(word)) return true;
    if (word.length >= 8 && !PROJECT_KEYWORD_RE.test(trimmed)) {
      // Very low vowel ratio or long consonant run
      const consonantRun = /[bcdfghjklmnpqrstvwxyz]{5,}/i.test(word);
      if (consonantRun) return true;
    }
  }
  return false;
}

export function classifyInputIntentLocal(text, { isFollowup = false } = {}) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed) {
    return {
      category: "empty",
      accepted: false,
      reason: "Input is empty.",
      assistant_message: "Paste a client request or describe what you want to build to generate a structured brief.",
      computed_answer: null,
      suggested_prompt: DEFAULT_SUGGESTED_PROMPT,
    };
  }

  // Arithmetic check (applies even in short follow-ups if purely math)
  const math = safeComputeArithmetic(trimmed);
  if (math) {
    return {
      category: "arithmetic",
      accepted: false,
      reason: "Simple arithmetic expression detected instead of a project brief.",
      assistant_message: `${math.expr} = ${math.answer}.\n\nBriefReady turns project requirements into structured briefs. Tell us what you want to build and we will organize scope, gaps, and questions.`,
      computed_answer: math.answer,
      suggested_prompt: DEFAULT_SUGGESTED_PROMPT,
    };
  }
  if (ARITHMETIC_RE.test(trimmed)) {
    return {
      category: "arithmetic",
      accepted: false,
      reason: "Arithmetic expression detected instead of a project brief.",
      assistant_message: "That looks like a math expression rather than a project requirement. Describe what you want to build instead.",
      computed_answer: null,
      suggested_prompt: DEFAULT_SUGGESTED_PROMPT,
    };
  }

  if (GREETING_RE.test(trimmed)) {
    return {
      category: "greeting",
      accepted: false,
      reason: "Conversational greeting detected rather than project requirements.",
      assistant_message: "Hi! Welcome to BriefReady. Describe the project or paste a client message you want to turn into a structured brief.",
      computed_answer: null,
      suggested_prompt: DEFAULT_SUGGESTED_PROMPT,
    };
  }

  if (UNRELATED_REQUEST_RE.test(trimmed)) {
    return {
      category: "unrelated_request",
      accepted: false,
      reason: "General conversational or creative request is outside project-brief scope.",
      assistant_message: "BriefReady is designed for project requirements and scoping rather than jokes, poems, weather, or general trivia. Describe a project to get started.",
      computed_answer: null,
      suggested_prompt: DEFAULT_SUGGESTED_PROMPT,
    };
  }

  if (isRandomLettersOrEmoji(trimmed)) {
    return {
      category: "nonsense",
      accepted: false,
      reason: "Input appears to be random characters, symbols, or emoji-only text.",
      assistant_message: "I couldn't recognize that as a project request. Tell us what you want to build using a short description or sample prompt.",
      computed_answer: null,
      suggested_prompt: DEFAULT_SUGGESTED_PROMPT,
    };
  }

  // Follow-up clarifications in an active project can be brief ("No blog", "3 weeks", "₹20,000").
  if (isFollowup) {
    return {
      category: "valid_followup",
      accepted: true,
      reason: "Valid follow-up input for an active brief.",
      assistant_message: null,
      computed_answer: null,
      suggested_prompt: null,
    };
  }

  // Long unrelated prose (no project/build/scope keywords at all)
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  if (wordCount >= 18 && !PROJECT_KEYWORD_RE.test(trimmed)) {
    return {
      category: "unrelated_prose",
      accepted: false,
      reason: "Text does not appear to describe a software, website, or project requirement.",
      assistant_message: "This text doesn't look like a project brief or client requirement. Include what you want to build, key features, or constraints.",
      computed_answer: null,
      suggested_prompt: DEFAULT_SUGGESTED_PROMPT,
    };
  }

  return {
    category: "valid_project",
    accepted: true,
    reason: "Valid project requirement input.",
    assistant_message: null,
    computed_answer: null,
    suggested_prompt: null,
  };
}

export function isRejectedIntentResponse(data) {
  return Boolean(data && typeof data === "object" && data.intent && data.intent.accepted === false);
}

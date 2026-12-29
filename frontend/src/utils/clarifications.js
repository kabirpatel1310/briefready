import { isSkipOption } from "../data/questionOptions.js";
import { getQuestionTextForTopic } from "../data/questionText.js";

export const countCharacters = (text) => Array.from(String(text ?? "")).length;

export const MAX_COMBINED_CHARS = 5000;
export const MAX_REPLY_CHARS = 3000;
export const MAX_CLARIFICATION_QUESTIONS = 10;

const IMPORTANCE_RANK = {
  high: 0,
  medium: 1,
  low: 2,
};

export function normalizeTopicKey(topic) {
  return String(topic || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

export function getQuestionKey(question, index) {
  return question?.id ? String(question.id) : `q-${index}`;
}

export function sortQuestionsByPriority(questions) {
  if (!Array.isArray(questions)) return [];
  return [...questions].sort((a, b) => {
    const pa = typeof a?.priority === "number" ? a.priority : Number.MAX_SAFE_INTEGER;
    const pb = typeof b?.priority === "number" ? b.priority : Number.MAX_SAFE_INTEGER;
    return pa - pb;
  });
}

const SYNONYM_MAP = {
  cms: "blog_cms",
  blog: "blog_cms",
  blogs: "blog_cms",
  articles: "blog_cms",
  payment: "online_payments",
  payments: "online_payments",
  checkout: "online_payments",
  stripe: "online_payments",
  razorpay: "online_payments",
  upi: "online_payments",
  auth: "accounts",
  authentication: "accounts",
  login: "accounts",
  signin: "accounts",
  signup: "accounts",
  sso: "accounts",
  ios: "platforms",
  android: "platforms",
  platform: "platforms",
  timeline: "deadline",
  launch: "deadline",
  schedule: "deadline",
  cost: "budget",
  pricing: "budget",
  price: "budget",
};

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "do", "does", "did", "will",
  "should", "would", "can", "could", "to", "for", "of", "in", "on", "at",
  "with", "and", "or", "be", "this", "that", "it", "you", "your", "we",
  "need", "needed", "required", "include", "included", "want", "please", "any",
]);

/**
 * Produces a canonical signature to deduplicate paraphrased clarification questions
 * across topic, target field, and normalised question wording.
 */
export function canonicalQuestionSignature(question) {
  const rawTopic = normalizeTopicKey(question?.topic || question?.target_field || question?.field || "");
  const mappedTopic = SYNONYM_MAP[rawTopic] || rawTopic;
  const rawText = String(question?.text || question?.question || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .trim();
  const tokens = rawText
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w))
    .map((w) => SYNONYM_MAP[w] || w);
  const uniqueSorted = [...new Set(tokens)].sort().join(" ");
  if (mappedTopic) {
    // Also detect blog/cms phrasing inside general/features questions
    if (tokens.includes("blog_cms") && (mappedTopic === "features" || mappedTopic === "content")) {
      return "topic:blog_cms";
    }
    return `topic:${mappedTopic}`;
  }
  return `text:${uniqueSorted}`;
}

/**
 * Builds up to 10 prioritized questions covering every open topic:
 * missing (high -> medium -> low) followed by unclear claims.
 * Respects analysis.requirement_coverage (drops covered/excluded/suppressed topics,
 * keeps partially_covered and conflicting, prefers targeted_question) and deduplicates
 * paraphrased questions via canonicalQuestionSignature.
 */
export function buildOpenTopicQuestions(analysis) {
  const missingList = Array.isArray(analysis?.missing) ? analysis.missing : [];
  const claimsList = Array.isArray(analysis?.claims) ? analysis.claims : [];
  const responseQuestions = Array.isArray(analysis?.questions) ? analysis.questions : [];
  const coverageList = Array.isArray(analysis?.requirement_coverage) ? analysis.requirement_coverage : [];

  const coverageByTopic = new Map();
  const suppressedTopics = new Set();
  for (const cov of coverageList) {
    const key = normalizeTopicKey(cov?.topic);
    if (!key) continue;
    coverageByTopic.set(key, cov);
    const status = String(cov?.status || "").toLowerCase();
    if (cov?.suppress_question === true || status === "covered" || status === "excluded") {
      suppressedTopics.add(key);
    }
  }

  // Defense-in-depth: never reintroduce scalar questions for topics already confirmed or excluded
  // (unless requirement_coverage explicitly flags conflicting or partially_covered).
  const MULTI_ITEM_TOPICS = new Set(["features", "integrations", "platform"]);
  const excludedList = Array.isArray(analysis?.excluded) ? analysis.excluded : [];
  for (const c of claimsList) {
    const key = normalizeTopicKey(c?.topic);
    if (!key || MULTI_ITEM_TOPICS.has(key)) continue;
    if (String(c?.label || "").toLowerCase() !== "confirmed") continue;
    const covStatus = String(coverageByTopic.get(key)?.status || "").toLowerCase();
    if (covStatus === "conflicting" || covStatus === "partially_covered") continue;
    suppressedTopics.add(key);
  }
  for (const ex of excludedList) {
    const key = normalizeTopicKey(ex?.topic);
    if (!key || MULTI_ITEM_TOPICS.has(key)) continue;
    const covStatus = String(coverageByTopic.get(key)?.status || "").toLowerCase();
    if (covStatus === "conflicting") continue;
    suppressedTopics.add(key);
  }

  const responseQuestionByTopic = new Map();
  for (const q of responseQuestions) {
    const key = normalizeTopicKey(q?.topic);
    if (key && !responseQuestionByTopic.has(key)) {
      responseQuestionByTopic.set(key, q);
    }
  }

  const seen = new Map(); // topicKey -> { topicKey, rank, order }
  let order = 0;

  for (const m of missingList) {
    const topicKey = normalizeTopicKey(m?.topic);
    if (!topicKey || suppressedTopics.has(topicKey)) continue;
    const imp = String(m?.importance || "").trim().toLowerCase();
    const rank = Object.prototype.hasOwnProperty.call(IMPORTANCE_RANK, imp)
      ? IMPORTANCE_RANK[imp]
      : 3;

    const existing = seen.get(topicKey);
    if (!existing || rank < existing.rank) {
      seen.set(topicKey, { topicKey, rank, order: existing ? existing.order : order });
      order += 1;
    }
  }

  for (const c of claimsList) {
    if (String(c?.label || "").toLowerCase() !== "unclear") continue;
    const topicKey = normalizeTopicKey(c?.topic);
    if (!topicKey || suppressedTopics.has(topicKey)) continue;
    if (!seen.has(topicKey)) {
      seen.set(topicKey, { topicKey, rank: 4, order });
      order += 1;
    }
  }

  // Ensure partially_covered and conflicting coverage topics stay visible
  for (const cov of coverageList) {
    const topicKey = normalizeTopicKey(cov?.topic);
    if (!topicKey || suppressedTopics.has(topicKey)) continue;
    const status = String(cov?.status || "").toLowerCase();
    if ((status === "partially_covered" || status === "conflicting") && !seen.has(topicKey)) {
      seen.set(topicKey, { topicKey, rank: status === "conflicting" ? 0 : 2, order });
      order += 1;
    }
  }

  const sortedTopics = [...seen.values()].sort(
    (a, b) => a.rank - b.rank || a.order - b.order
  );

  const totalOpenTopics = sortedTopics.length;
  const coversAllOpenTopics = totalOpenTopics <= MAX_CLARIFICATION_QUESTIONS;
  const sortedResponseQuestions = sortQuestionsByPriority(responseQuestions);
  const chosenTopics = [];
  const chosenKeys = new Set();
  const chosenSignatures = new Set();

  function tryAddCandidate(topicKey, candidateQuestion) {
    if (!topicKey || suppressedTopics.has(topicKey) || chosenKeys.has(topicKey)) return false;
    const cov = coverageByTopic.get(topicKey);
    const text = cov?.targeted_question || candidateQuestion?.text || getQuestionTextForTopic(topicKey);
    const sig = canonicalQuestionSignature({ ...candidateQuestion, topic: topicKey, text });
    if (chosenSignatures.has(sig)) return false;
    chosenKeys.add(topicKey);
    chosenSignatures.add(sig);
    chosenTopics.push({ topicKey, targetedText: cov?.targeted_question || null });
    return true;
  }

  for (const q of sortedResponseQuestions) {
    if (chosenTopics.length >= MAX_CLARIFICATION_QUESTIONS) break;
    const topicKey = normalizeTopicKey(q?.topic);
    tryAddCandidate(topicKey, q);
  }

  for (const entry of sortedTopics) {
    if (chosenTopics.length >= MAX_CLARIFICATION_QUESTIONS) break;
    tryAddCandidate(entry.topicKey, responseQuestionByTopic.get(entry.topicKey));
  }

  const questions = chosenTopics.map((entry, idx) => {
    const matched = responseQuestionByTopic.get(entry.topicKey);
    const cov = coverageByTopic.get(entry.topicKey);
    return {
      id: matched?.id ? String(matched.id) : `open-${entry.topicKey}`,
      topic: entry.topicKey,
      priority: idx + 1,
      text: entry.targetedText || matched?.text || getQuestionTextForTopic(entry.topicKey),
      why: matched?.why || cov?.reason || "",
      blocks: matched?.blocks || [],
      scope_impact: matched?.scope_impact || "",
      coverage_status: cov?.status || null,
    };
  });

  return {
    questions,
    totalOpenTopics,
    coversAllOpenTopics,
  };
}

export function getSelectedArray(answers, key) {
  const raw = answers?.[key];
  if (Array.isArray(raw)) {
    return raw.filter((v) => typeof v === "string" && v.trim().length > 0);
  }
  if (typeof raw === "string" && raw.trim()) {
    return [raw.trim()];
  }
  return [];
}

export function getRealAnswers(question, index, answers) {
  const key = getQuestionKey(question, index);
  const selected = getSelectedArray(answers, key);
  return selected.filter((label) => !isSkipOption(question?.topic, label));
}

export function isQuestionAnswered(question, index, answers) {
  return getRealAnswers(question, index, answers).length > 0;
}

/**
 * Formats combined text matching the backend parser:
 *   Clarification - <topic>: <selected labels joined by '; '>
 */
export function buildCombinedText(originalText, questions, answers) {
  const base = String(originalText ?? "");
  const ordered = sortQuestionsByPriority(questions);
  const lines = [];

  for (let i = 0; i < ordered.length; i += 1) {
    const q = ordered[i];
    const real = getRealAnswers(q, i, answers);
    if (real.length === 0) continue;
    const topicKey = normalizeTopicKey(q?.topic);
    lines.push(`Clarification - ${topicKey}: ${real.join("; ")}`);
  }

  if (lines.length === 0) {
    return base;
  }

  return `${base}\n\nClarifications from the client:\n${lines.join("\n")}`;
}

export function hasAnyAnswer(questions, answers) {
  return questions.some((q, i) => isQuestionAnswered(q, i, answers));
}

export function shouldApplyAnswersOnSkip(questions, answers) {
  return Array.isArray(questions) && questions.length > 0 && hasAnyAnswer(questions, answers);
}

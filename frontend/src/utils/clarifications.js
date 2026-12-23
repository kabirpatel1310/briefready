import { isSkipOption } from "../data/questionOptions";
import { getQuestionTextForTopic } from "../data/questionText";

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

/**
 * Builds up to 10 prioritized questions covering every open topic:
 * missing (high -> medium -> low) followed by unclear claims.
 * Deduplicates by normalized topic key and reuses response question text/why when present.
 */
export function buildOpenTopicQuestions(analysis) {
  const missingList = Array.isArray(analysis?.missing) ? analysis.missing : [];
  const claimsList = Array.isArray(analysis?.claims) ? analysis.claims : [];
  const responseQuestions = Array.isArray(analysis?.questions) ? analysis.questions : [];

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
    if (!topicKey) continue;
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
    if (!topicKey) continue;
    if (!seen.has(topicKey)) {
      seen.set(topicKey, { topicKey, rank: 4, order });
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

  for (const q of sortedResponseQuestions) {
    const topicKey = normalizeTopicKey(q?.topic);
    if (!topicKey || chosenKeys.has(topicKey)) continue;
    chosenKeys.add(topicKey);
    chosenTopics.push({ topicKey });
    if (chosenTopics.length >= MAX_CLARIFICATION_QUESTIONS) break;
  }

  for (const entry of sortedTopics) {
    if (chosenTopics.length >= MAX_CLARIFICATION_QUESTIONS) break;
    if (chosenKeys.has(entry.topicKey)) continue;
    chosenKeys.add(entry.topicKey);
    chosenTopics.push(entry);
  }

  const questions = chosenTopics.map((entry, idx) => {
    const matched = responseQuestionByTopic.get(entry.topicKey);
    return {
      id: matched?.id ? String(matched.id) : `open-${entry.topicKey}`,
      topic: entry.topicKey,
      priority: idx + 1,
      text: matched?.text || getQuestionTextForTopic(entry.topicKey),
      why: matched?.why || "",
      blocks: matched?.blocks || [],
      scope_impact: matched?.scope_impact || "",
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

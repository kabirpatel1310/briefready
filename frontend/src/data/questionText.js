// Clear, client-facing fallback questions per topic.
// Used when the backend response does not already include a question for an open topic.

export const QUESTION_TEXT_BY_TOPIC = {
  deliverable: "What exact deliverable are we building?",
  goal: "What should visitors or users be able to do once this is live?",
  audience: "Who is the main audience for this project?",
  pages: "Roughly how many pages or screens do you need?",
  features: "Which features or workflows need to be included?",
  content: "Who will provide the text, images, and other content?",
  style: "What visual style or mood are you aiming for?",
  deadline: "When do you need this launched?",
  budget: "What budget range are you working with?",
  platform: "Which platforms or devices should this support?",
  hosting: "Who will host and deploy the finished project?",
  maintenance: "Do you need ongoing maintenance after launch?",
  payments: "How should customers pay, if payments are needed?",
  accounts: "Will users or customers need to create accounts and log in?",
  integrations: "Which third-party tools or services should this connect to?",
  definition_of_done: "How will we know the project is finished and ready to sign off?",
  exclusions: "Is there anything that should explicitly be left out of scope?",
};

export function getQuestionTextForTopic(topic) {
  const key = String(topic || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (key && QUESTION_TEXT_BY_TOPIC[key]) {
    return QUESTION_TEXT_BY_TOPIC[key];
  }
  const readable = key.replace(/_/g, " ") || "this item";
  return `What should we confirm about ${readable}?`;
}

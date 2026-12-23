// Placeholder options. Edit freely. Ranges are in INR.

const opt = (label, { exclusive = false, skip = false } = {}) => ({
  label,
  exclusive,
  skip,
});

const SKIP = { exclusive: true, skip: true };
const EXCL = { exclusive: true, skip: false };

export const QUESTION_OPTIONS = {
  deliverable: {
    multi: true,
    options: [
      opt("Website"),
      opt("Web app"),
      opt("Mobile app"),
      opt("Design only"),
      opt("Not sure", SKIP),
    ],
  },
  goal: {
    multi: true,
    options: [
      opt("Sell products online"),
      opt("Show information or portfolio"),
      opt("Collect enquiries or bookings"),
      opt("Something else (clarify with client)", SKIP),
      opt("Not sure", SKIP),
    ],
  },
  audience: {
    multi: true,
    options: [
      opt("General public"),
      opt("Local customers"),
      opt("Business clients"),
      opt("Internal team"),
      opt("Not sure", SKIP),
    ],
  },
  pages: {
    multi: false,
    options: [
      opt("1 page"),
      opt("2 to 5 pages"),
      opt("6 to 10 pages"),
      opt("More than 10 pages"),
      opt("Not sure", SKIP),
    ],
  },
  features: {
    multi: true,
    options: [
      opt("Product listing and cart"),
      opt("Contact form only"),
      opt("User login"),
      opt("Search and filters"),
      opt("Not sure", SKIP),
    ],
  },
  content: {
    multi: false,
    options: [
      opt("Client provides all content"),
      opt("We write the content"),
      opt("Mix of both"),
      opt("Not sure", SKIP),
    ],
  },
  style: {
    multi: false,
    options: [
      opt("Minimal and clean"),
      opt("Bold and colourful"),
      opt("Reference site not supplied yet", SKIP),
      opt("Not sure", SKIP),
    ],
  },
  deadline: {
    multi: false,
    options: [
      opt("Within 2 weeks"),
      opt("Within 1 month"),
      opt("More than 1 month"),
      opt("Not decided", SKIP),
    ],
  },
  budget: {
    multi: false,
    options: [
      opt("Under ₹25,000"),
      opt("₹25,000 to ₹1,00,000"),
      opt("Above ₹1,00,000"),
      opt("Not decided", SKIP),
    ],
  },
  platform: {
    multi: true,
    options: [
      opt("Android"),
      opt("iOS"),
      opt("Web"),
      opt("Cross-platform"),
      opt("Desktop only"),
      opt("Not sure", SKIP),
    ],
  },
  hosting: {
    multi: false,
    options: [
      opt("Client hosts it"),
      opt("We host it"),
      opt("Not decided", SKIP),
    ],
  },
  maintenance: {
    multi: false,
    options: [
      opt("No maintenance", EXCL),
      opt("Monthly updates"),
      opt("Decide later", SKIP),
    ],
  },
  payments: {
    multi: true,
    options: [
      opt("Card payments"),
      opt("Cash on delivery only"),
      opt("No payments", EXCL),
      opt("Not sure", SKIP),
    ],
  },
  accounts: {
    multi: false,
    options: [
      opt("Customers log in"),
      opt("No customer accounts", EXCL),
      opt("Not sure", SKIP),
    ],
  },
  integrations: {
    multi: true,
    options: [
      opt("Payment gateway"),
      opt("Email or CRM"),
      opt("None", EXCL),
      opt("Not sure", SKIP),
    ],
  },
  definition_of_done: {
    multi: true,
    options: [
      opt("Client signs off the design"),
      opt("Working site live"),
      opt("Client trained to edit"),
      opt("Not sure", SKIP),
    ],
  },
  exclusions: {
    multi: true,
    options: [
      opt("Exclusions not specified yet", SKIP),
      opt("No exclusions", EXCL),
      opt("Not sure", SKIP),
    ],
  },
  default: {
    multi: false,
    options: [
      opt("Yes"),
      opt("No", EXCL),
      opt("Not sure", SKIP),
    ],
  },
};

export function getQuestionConfig(topic, requestType) {
  const key = String(topic || "").trim().toLowerCase();
  if (key === "platform" && requestType === "website") {
    return { multi: true, options: [opt("Desktop browser"), opt("Mobile browser"), opt("Tablet browser"), opt("Not sure", SKIP)] };
  }
  if (key && QUESTION_OPTIONS[key]) {
    return QUESTION_OPTIONS[key];
  }
  return QUESTION_OPTIONS.default;
}

export function getOptionsForTopic(topic) {
  return getQuestionConfig(topic).options;
}

export function isMultiTopic(topic) {
  return Boolean(getQuestionConfig(topic).multi);
}

export function findOptionMeta(topic, label) {
  const options = getOptionsForTopic(topic);
  return options.find((item) => item.label === label) || null;
}

export function isSkipOption(topic, label) {
  const meta = findOptionMeta(topic, label);
  if (meta) return Boolean(meta.skip);
  const text = String(label || "").trim();
  return text === "Not sure" || text === "Not decided";
}

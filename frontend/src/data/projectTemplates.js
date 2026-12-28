/**
 * Optional, data-driven project-type clarification templates for BriefReady.
 *
 * IMPORTANT: Templates provide optional prompts and review reminders only.
 * They NEVER auto-confirm, invent, or silently exclude requirements.
 */

export const PROJECT_TEMPLATES = [
  {
    id: "website",
    label: "Website",
    summary: "Marketing sites, portfolios, landing pages, and content websites.",
    sampleStarter:
      "We need a company website with Home, About, Services, and Contact pages. Content is still being finalized. Not sure if we need a blog yet.",
    groups: [
      {
        title: "Pages & content",
        prompts: [
          "Which exact pages are needed at launch (e.g., Home, About, Pricing, Contact)?",
          "Will the client supply final copy, images, and brand assets?",
          "Is a CMS or blog needed, or are pages static?",
        ],
      },
      {
        title: "Launch & constraints",
        prompts: [
          "Is there a fixed launch date or target window?",
          "Are there SEO, analytics, or accessibility requirements?",
          "Who owns domain, hosting, and post-launch updates?",
        ],
      },
    ],
  },
  {
    id: "ecommerce",
    label: "E-commerce",
    summary: "Online stores, catalogs, carts, checkout, and order management.",
    sampleStarter:
      "Build an online store to sell around 40 products. Need product pages and a cart. Online payments and shipping rules are not decided yet.",
    groups: [
      {
        title: "Catalog & checkout",
        prompts: [
          "How many products and variants (size/color/bundle) are expected?",
          "Are online payments included at launch, or is it inquiry/COD only?",
          "What tax, discount, shipping, or return rules apply?",
        ],
      },
      {
        title: "Operations",
        prompts: [
          "Do staff need an admin dashboard for inventory and orders?",
          "Are customer accounts required or is guest checkout allowed?",
        ],
      },
    ],
  },
  {
    id: "mobile_app",
    label: "Mobile App",
    summary: "iOS, Android, or cross-platform mobile applications.",
    sampleStarter:
      "We want a mobile app for Android first, maybe iOS later. Users should sign up and track daily tasks. Push notifications are nice to have.",
    groups: [
      {
        title: "Platforms & release",
        prompts: [
          "Which platforms are required at launch: Android, iOS, or both?",
          "Who owns the Google Play / Apple App Store developer accounts?",
          "Should the app work offline or require an active connection?",
        ],
      },
      {
        title: "Core flows",
        prompts: [
          "Which sign-in methods are needed (email, phone OTP, Google/Apple)?",
          "Are push notifications, camera/GPS, or in-app payments in scope?",
        ],
      },
    ],
  },
  {
    id: "saas",
    label: "SaaS",
    summary: "Subscription web apps, dashboards, workspaces, and multi-user tools.",
    sampleStarter:
      "Build a web dashboard where teams can manage client tasks and upload files. Roles and billing plans are still undecided.",
    groups: [
      {
        title: "Users & permissions",
        prompts: [
          "What user roles exist (e.g., owner, admin, member, viewer)?",
          "Is the app single-workspace or multi-tenant per organization?",
          "Are SSO, audit logs, or invite flows needed at launch?",
        ],
      },
      {
        title: "Billing & data",
        prompts: [
          "Are subscription plans, free trials, or invoicing needed in v1?",
          "What import/export or reporting formats are expected?",
        ],
      },
    ],
  },
  {
    id: "ai_app",
    label: "AI Application",
    summary: "LLM assistants, document Q&A, classification, or workflow copilots.",
    sampleStarter:
      "We want an internal assistant that answers questions from our uploaded PDF guides. Accuracy expectations and data privacy rules need discussion.",
    groups: [
      {
        title: "Data & privacy",
        prompts: [
          "What source documents or data feeds will the AI read?",
          "Is any user input confidential, regulated, or disallowed from external APIs?",
          "Who reviews or approves AI-generated outputs before users act on them?",
        ],
      },
      {
        title: "Quality & fallback",
        prompts: [
          "How should the app behave when the AI is unsure or the provider is down?",
          "Are citations or source quotes required with every answer?",
        ],
      },
    ],
  },
  {
    id: "automation",
    label: "Automation",
    summary: "Integrations, webhooks, scheduled jobs, and back-office workflows.",
    sampleStarter:
      "Automate sending new form leads into our spreadsheet and notifying the team on Slack. Error handling and duplicate checks are not specified.",
    groups: [
      {
        title: "Triggers & systems",
        prompts: [
          "Which exact tools/APIs are connected and who provides credentials?",
          "What event or schedule triggers the workflow?",
          "How should duplicate records or partial failures be handled?",
        ],
      },
      {
        title: "Monitoring",
        prompts: [
          "Who gets alerted if a run fails?",
          "Are manual retry or dry-run modes required?",
        ],
      },
    ],
  },
  {
    id: "general",
    label: "General Software",
    summary: "Custom tools, internal utilities, prototypes, or mixed-scope projects.",
    sampleStarter:
      "We need a custom tool to replace a manual spreadsheet process. Timeline is flexible and we are open to suggestions on the best approach.",
    groups: [
      {
        title: "Scope boundaries",
        prompts: [
          "What is the single most important outcome required for v1?",
          "What is explicitly out of scope for this phase?",
          "Who will review and approve the final scope before build starts?",
        ],
      },
      {
        title: "Constraints & handover",
        prompts: [
          "Are there budget, timeline, or technology constraints?",
          "What documentation, training, or handover artifacts are expected?",
        ],
      },
    ],
  },
];

export function getProjectTemplate(id) {
  return PROJECT_TEMPLATES.find((t) => t.id === id) || null;
}

export function buildTemplatePromptSnippet(template, prompt) {
  return `[Question to confirm — ${template.label}]: ${prompt}`;
}

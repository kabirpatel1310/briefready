// Deterministic Requirement-to-Delivery Traceability Matrix & Delivery Readiness builder.
// CORE RULE: Never fabricate client quotes, effort numbers, or executed test results.
// Acceptance criteria and suggested tests are always labeled as generated suggestions ("not_run").

const CATEGORY_LABELS = {
  deliverable: "Deliverable",
  pages: "Scope / Pages",
  features: "Feature",
  platform: "Platform",
  accounts: "Auth / Accounts",
  payments: "Payments",
  online_payments: "Payments",
  integrations: "Integration",
  deadline: "Schedule",
  budget: "Budget",
  style: "Design / Style",
  content: "Content",
  hosting: "Hosting",
  goal: "Goal",
  audience: "Audience",
  definition_of_done: "Quality / DoD",
};

function normText(v) {
  return String(v ?? "").trim().toLowerCase();
}

function normKey(v) {
  return normText(v).replace(/[\s-]+/g, "_");
}

function categoryLabelFor(rawTopic) {
  const key = normKey(rawTopic);
  return CATEGORY_LABELS[key] || (rawTopic ? String(rawTopic).replace(/_/g, " ") : "Requirement");
}

function suggestedCriteriaAndTests(category, title, value) {
  const combined = normText(`${category} ${title} ${value}`);

  if (/contact\s*form|inquiry\s*form|enquiry\s*form/.test(combined)) {
    return {
      criteria: [
        "Required fields (name, email, message) are visible and labeled.",
        "Client-side and server-side validation reject missing or malformed inputs.",
        "Successful submission displays a clear confirmation state.",
      ],
      tests: [
        "Submit valid form data and confirm success message.",
        "Submit with a required field blank and confirm validation error.",
        "Submit with an invalid email format and confirm rejection.",
        "Simulate submission failure and confirm user-friendly error message.",
      ],
    };
  }

  if (/login|auth|sign[\s-]?in|account|google\s+login|sso/.test(combined)) {
    return {
      criteria: [
        "Users can sign in using the specified authentication method.",
        "Invalid credentials or cancelled flows return a safe error without leaking account details.",
        "Authenticated sessions can be signed out cleanly.",
      ],
      tests: [
        "Sign in with valid credentials / provider and verify access.",
        "Reject invalid credentials with generic error message.",
        "Verify protected routes require authentication.",
        "Verify sign-out invalidates the session.",
      ],
    };
  }

  if (/payment|stripe|razorpay|upi|checkout|billing/.test(combined)) {
    return {
      criteria: [
        "Payment flow uses the agreed provider and displays exact amount before confirmation.",
        "Success, failure, and cancellation states are handled without duplicate charges.",
        "Order/payment status updates only after verified confirmation.",
      ],
      tests: [
        "Complete a sandbox payment and verify confirmed state.",
        "Cancel or fail a payment and verify no false confirmation is recorded.",
        "Verify currency and amount display match the agreed scope.",
      ],
    };
  }

  if (/blog|cms|content\s+management/.test(combined)) {
    return {
      criteria: [
        "Authorized editors can create, edit, and publish content items.",
        "Published entries render cleanly on desktop and mobile layouts.",
      ],
      tests: [
        "Create and publish a draft entry and verify it appears publicly.",
        "Edit an existing entry and verify updated content renders.",
        "Confirm empty/unauthenticated edits are blocked.",
      ],
    };
  }

  if (/admin|dashboard|portal/.test(combined)) {
    return {
      criteria: [
        "Only authorized roles can access administrative views.",
        "Key records can be viewed and managed with clear loading and empty states.",
      ],
      tests: [
        "Verify unauthenticated users cannot view admin routes.",
        "Verify empty-state rendering when no records exist.",
        "Verify CRUD/status action reflects immediately after reload.",
      ],
    };
  }

  if (/budget|₹|\$|inr|usd|eur/.test(combined)) {
    return {
      criteria: [
        "Proposal and scope stay within the client-stated budget ceiling or explicitly flag changes.",
        "Any scope expansion documents client-confirmed budget impact before approval.",
      ],
      tests: [
        "Verify exported brief displays the exact client-stated budget constraint.",
      ],
    };
  }

  if (/deadline|launch|schedule|week|january|february|march|april|may|june|july|august|september|october|november|december|\d{4}/.test(combined)) {
    return {
      criteria: [
        "Delivery milestones align with the confirmed target date/window.",
        "Schedule changes are captured in a versioned change packet before approval.",
      ],
      tests: [
        "Verify exported brief and receipt match the confirmed target date.",
      ],
    };
  }

  if (/page/.test(combined)) {
    return {
      criteria: [
        "All agreed pages are present, navigable, and responsive at mobile and desktop widths.",
        "Final copy/media ownership is confirmed prior to launch.",
      ],
      tests: [
        "Verify every page route loads without console or 404 errors.",
        "Verify layout has no horizontal overflow at 320px and 1440px.",
      ],
    };
  }

  if (/map|api|integration|webhook|whatsapp|email/.test(combined)) {
    return {
      criteria: [
        "External integration handles credentials via server-side configuration only.",
        "Timeouts or upstream failures show a graceful fallback state.",
      ],
      tests: [
        "Verify happy-path integration response with valid credentials/sandbox.",
        "Simulate timeout/error and verify graceful fallback.",
      ],
    };
  }

  if (/deliverable|website|site|app|mobile|saas|logo/.test(combined)) {
    return {
      criteria: [
        `Deliverable matches the confirmed scope: ${title || value}.`,
        "Core flows are usable, accessible, and responsive across target viewports.",
      ],
      tests: [
        "Verify primary user flow completes without uncaught errors.",
        "Verify responsive layout at 320px, 768px, and 1440px.",
      ],
    };
  }

  return {
    criteria: [
      `Implemented behavior matches client-stated requirement: ${title || value}.`,
      "Acceptance edge cases are reviewed with the client before sign-off.",
    ],
    tests: [
      "Verify happy-path behavior matches confirmed description.",
      "Verify invalid/empty input handling where applicable.",
    ],
  };
}

function findLinkedDependencies(itemText, categoryKey, dependencyGraph) {
  const nodes = Array.isArray(dependencyGraph?.nodes) ? dependencyGraph.nodes : [];
  const edges = Array.isArray(dependencyGraph?.edges) ? dependencyGraph.edges : [];
  if (!nodes.length) return { dependencies: [], blockedCount: 0 };

  const needle = normText(itemText);
  const matchingNodeIds = new Set();
  for (const n of nodes) {
    const label = normText(n.label || n.title || n.name);
    const id = normText(n.id);
    const topic = normKey(n.topic || n.category);
    if (
      (label && needle && (needle.includes(label) || label.includes(needle))) ||
      (id && needle && needle.includes(id.replace(/_/g, " "))) ||
      (categoryKey && topic && topic === categoryKey && categoryKey !== "features")
    ) {
      matchingNodeIds.add(n.id);
    }
  }

  if (!matchingNodeIds.size) return { dependencies: [], blockedCount: 0 };

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const depLabels = new Set();
  let blockedCount = 0;

  for (const e of edges) {
    const src = e.source ?? e.from;
    const dst = e.target ?? e.to;
    if (matchingNodeIds.has(dst) && src && src !== dst) {
      const n = nodeById.get(src);
      depLabels.add(n?.label || n?.title || src);
      if (e.kind === "requires" || e.type === "requires" || e.blocking) blockedCount += 1;
    } else if (matchingNodeIds.has(src) && dst && dst !== src) {
      const n = nodeById.get(dst);
      depLabels.add(`→ ${n?.label || n?.title || dst}`);
    }
  }

  return { dependencies: [...depLabels].slice(0, 6), blockedCount };
}

function findOwner(itemText, responsibilities) {
  if (!Array.isArray(responsibilities) || !responsibilities.length) return null;
  const needle = normText(itemText);
  const hit = responsibilities.find((r) => {
    const desc = normText(r?.description);
    return desc && needle && (desc.includes(needle) || needle.includes(desc));
  });
  return hit ? { assigned_to: hit.assigned_to || "unassigned", status: hit.status || "pending" } : null;
}

function stableRequirementId(categoryKey, title) {
  const cat = normKey(categoryKey || "req")
    .replace(/[^a-z0-9]+/g, "")
    .toUpperCase()
    .slice(0, 4) || "REQU";
  const body = normText(title)
    .replace(/^[^:]+:\s*/, "")
    .replace(/[^a-z0-9]+/g, "");
  // Deterministic FNV-1a 32-bit hash: order-independent, survives reorder/add/remove/restore/reload.
  let h = 0x811c9dc5;
  const key = `${normKey(categoryKey || "req")}:${body}`;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const code = (h >>> 0).toString(36).toUpperCase().padStart(5, "0").slice(-5);
  return `REQ-${cat}-${code}`;
}

export function buildTraceabilityMatrix({
  snapshot = null,
  brief = null,
  dependencyGraph = null,
  responsibilities = [],
  questions = [],
  unresolvedConflictFields = [],
  approved = false,
  versionNumber = 1,
} = {}) {
  const source = snapshot && typeof snapshot === "object" ? snapshot : brief || {};
  const fields = Array.isArray(source.fields) ? source.fields : [];
  const checklist = Array.isArray(source.checklist) ? source.checklist : [];
  const manualChecklist = Array.isArray(source.manual_checklist) ? source.manual_checklist : [];

  const rows = [];
  const seenTitles = new Set();

  const pushRow = ({
    title,
    category,
    value,
    status,
    sourceType,
    quote,
    edited,
    priority,
  }) => {
    const cleanTitle = String(title || "").trim();
    if (!cleanTitle) return;
    const dedupe = normText(`${normKey(category)}:${cleanTitle}`);
    if (seenTitles.has(dedupe)) return;
    seenTitles.add(dedupe);

    const id = stableRequirementId(category, cleanTitle);
    const generated = suggestedCriteriaAndTests(category, cleanTitle, value);
    const { dependencies, blockedCount } = findLinkedDependencies(
      `${cleanTitle} ${value || ""}`,
      normKey(category),
      dependencyGraph
    );
    const owner = findOwner(`${cleanTitle} ${value || ""}`, responsibilities);

    rows.push({
      id,
      title: cleanTitle,
      value: value ?? "",
      category: categoryLabelFor(category),
      categoryKey: normKey(category),
      status,
      sourceType, // "client_quote" | "user_edited" | "missing"
      quote: edited ? null : quote || null,
      edited: Boolean(edited),
      priority: priority || "medium",
      dependencies,
      blockedCount,
      acceptanceCriteria: generated.criteria,
      suggestedTests: generated.tests,
      testStatus: "not_run", // Never claim executed unless actually run
      criteriaProvenance: "generated_suggestion",
      owner: owner?.assigned_to || "Unassigned",
      verificationStatus: owner?.status === "completed" ? "marked_complete" : "pending_review",
    });
  };

  for (const f of fields) {
    const val = String(f?.value ?? "").trim();
    if (!val || f?.status === "missing") continue;
    const isConfirmed = f.status === "confirmed";
    const isEdited = Boolean(f.edited) || f.status === "manual";
    if (!isConfirmed && !isEdited) continue;
    pushRow({
      title: `${f.name}: ${val}`,
      category: f.name,
      value: val,
      status: isEdited ? "user_edited" : "confirmed",
      sourceType: isEdited ? "user_edited" : "client_quote",
      quote: f.quote || null,
      edited: isEdited,
      priority: ["deliverable", "deadline", "budget", "payments", "accounts"].includes(normKey(f.name))
        ? "high"
        : "medium",
    });
  }

  for (const item of [...checklist, ...manualChecklist]) {
    const label = String(item?.item || item?.title || "").trim();
    if (!label) continue;
    // Avoid duplicating deliverable/page entries already covered by fields with the exact same value
    const duplicateValue = rows.some((r) => normText(r.value) === normText(label));
    if (duplicateValue) continue;
    const isManual = item?.status === "manual" || Boolean(item?.edited);
    pushRow({
      title: label,
      category: "features",
      value: label,
      status: isManual ? "user_edited" : "confirmed",
      sourceType: isManual ? "user_edited" : "client_quote",
      quote: item?.quote || null,
      edited: isManual,
      priority: "medium",
    });
  }

  const verifiedCount = rows.filter((r) => r.verificationStatus === "marked_complete").length;
  const withQuoteCount = rows.filter((r) => Boolean(r.quote)).length;
  const blockedDependencies = rows.reduce((sum, r) => sum + r.blockedCount, 0);
  const openQuestions = Array.isArray(questions) ? questions.length : (Array.isArray(source.questions) ? source.questions.length : 0);
  const openConflicts = Array.isArray(unresolvedConflictFields) ? unresolvedConflictFields.length : 0;

  return {
    versionNumber,
    approved: Boolean(approved),
    rows,
    metrics: {
      confirmedRequirements: rows.length,
      withClientQuote: withQuoteCount,
      withAcceptanceCriteria: rows.length, // Every generated row has suggested criteria (labeled suggested)
      withSuggestedTests: rows.length,
      verifiedRequirements: verifiedCount,
      unresolvedQuestions: openQuestions,
      openConflicts,
      blockedDependencies,
      approvalStatus: approved ? "Approved" : "Draft",
    },
  };
}

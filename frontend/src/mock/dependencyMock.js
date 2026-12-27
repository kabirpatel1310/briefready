const node = (id, label, kind, state, quote = null, implied_by = null) => ({ id, label, kind, state, quote, implied_by });
const edge = (from, to, relation, effect, level, why) => ({ from, to, relation, effect, level, why });

// Sample for: "We need an Android and iOS app with login and payments."
export const dependencyMock = {
  dependency_graph: {
    nodes: [
      node("platform", "Platforms", "decision", "confirmed", "Android and iOS app"),
      node("auth", "Login method", "decision", "missing"),
      node("provider", "Payment provider", "decision", "missing"),
      node("login", "Login", "feature", "confirmed", "login"),
      node("payments", "Payments", "feature", "confirmed", "payments"),
      node("users", "User database", "consequence", "implied", null, "login"),
      node("secure", "Secure payment handling", "consequence", "implied", null, "payments"),
    ],
    edges: [
      edge("auth", "login", "blocks", "complexity", "medium", "Login cannot be designed until the method is chosen."),
      edge("provider", "payments", "blocks", "cost", "high", "Fees and integration work depend on the provider."),
      edge("platform", "payments", "affects", "timeline", "medium", "App store payment rules may apply on each platform."),
      edge("login", "users", "requires", "cost", "medium", "Accounts need somewhere to be stored."),
      edge("payments", "secure", "requires", "complexity", "high", "Payment data needs secure handling."),
    ],
  },
  critical_path: [
    { topic: "Payment provider", unblocks: ["Payments", "Secure payment handling"], score: 2 },
    { topic: "Login method", unblocks: ["Login", "User database"], score: 2 },
  ],
  risks: [{ id: "r1", severity: "high", title: "Payment provider not chosen", why: "Cost and integration effort cannot be estimated yet.", quotes: ["payments"] }],
};
const STAGES = [
  {
    index: '01 · UNDERSTAND',
    accent: 'text-primary',
    title: 'Separate fact from adjectives',
    body: 'Extracts concrete deliverables while flagging subjective words like "modern" or "quickly" for clarification.',
  },
  {
    index: '02 · VERIFY',
    accent: 'text-unclear',
    title: 'Link every claim to a quote',
    body: "Click any highlighted phrase in the client's original wording to inspect its classification and reasoning.",
  },
  {
    index: '03 · BUILD THE BRIEF',
    accent: 'text-secondary',
    title: 'Send prioritized P1/P2 questions',
    body: 'Lock in agreed scope, keep missing fields marked To be confirmed, and resolve blockers before quoting.',
  },
];

export function HowItWorksStrip() {
  return (
    <section
      id="how-it-works"
      aria-label="How BriefReady works"
      className="max-w-[1360px] w-full mx-auto px-gutter-md md:px-page-margin pb-16"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-xl">
        {STAGES.map((stage) => (
          <div key={stage.index} className="border-t border-outline pt-5 flex flex-col gap-2">
            <span className={`font-mono text-mono-sm font-bold ${stage.accent}`}>
              {stage.index}
            </span>
            <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
              {stage.title}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant text-pretty">
              {stage.body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

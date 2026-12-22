import { useRef } from "react";
import { Ban, CheckCircle2, HelpCircle, MinusCircle } from "lucide-react";
import ClaimCard, { CATEGORY_STYLES } from "./ClaimCard";

const TAB_CONFIG = [
  { id: "confirmed", label: "Confirmed", Icon: CheckCircle2 },
  { id: "unclear", label: "Unclear", Icon: HelpCircle },
  { id: "missing", label: "Missing decisions", Icon: MinusCircle },
  { id: "excluded", label: "Excluded", Icon: Ban },
];

function formatMissingTopic(topic) {
  const words = String(topic || "").replace(/_/g, " ").trim();
  if (!words) return "Unspecified decision";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export default function AnalysisTabs({
  confirmed,
  unclear,
  missing,
  excluded,
  activeTab,
  onSelectTab,
  focusedId,
  cardRefs,
  onSelectClaimCard,
}) {
  const tabRefs = useRef({});

  const itemsByTab = {
    confirmed,
    unclear,
    missing,
    excluded,
  };

  const totalItems =
    confirmed.length + unclear.length + missing.length + excluded.length;

  function handleTabKeyDown(e, index) {
    let nextIndex = null;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % TAB_CONFIG.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + TAB_CONFIG.length) % TAB_CONFIG.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = TAB_CONFIG.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const targetTab = TAB_CONFIG[nextIndex].id;
      onSelectTab(targetTab);
      tabRefs.current[targetTab]?.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelectTab(TAB_CONFIG[index].id);
    }
  }

  if (totalItems === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center text-sm text-slate-600">
        No items in the analysis yet.
      </div>
    );
  }

  const activeItems = itemsByTab[activeTab] || [];
  const activeMeta = TAB_CONFIG.find((t) => t.id === activeTab) || TAB_CONFIG[0];

  return (
    <div className="space-y-4">
      {/* Dark strip ensures the 3px white selected outline + offset is visible on all 4 tabs, including black Excluded */}
      <div className="overflow-x-auto rounded-2xl bg-slate-900 p-2.5 sm:p-3">
        <div
          role="tablist"
          aria-label="Analysis categories"
          className="inline-flex min-w-full items-center gap-2.5 sm:flex sm:flex-wrap"
        >
          {TAB_CONFIG.map((tab, idx) => {
            const count = itemsByTab[tab.id].length;
            const isSelected = activeTab === tab.id;
            const style = CATEGORY_STYLES[tab.id];
            const Icon = tab.Icon;

            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`analysis-tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={isSelected}
                aria-controls={`analysis-panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                style={{
                  backgroundColor: style.bg,
                  color: style.text,
                  border: style.border,
                  outline: isSelected ? "3px solid #FFFFFF" : "none",
                  outlineOffset: isSelected ? "2px" : "0px",
                }}
                className="relative inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition-transform hover:brightness-105 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
                <span
                  style={{
                    backgroundColor: style.chipBg,
                    color: style.chipText,
                  }}
                  className="rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums"
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Only selected tab panel is visible */}
      <div
        id={`analysis-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`analysis-tab-${activeTab}`}
        tabIndex={0}
        className="focus:outline-none"
      >
        {activeItems.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-600">
            No {activeMeta.label.toLowerCase()} items in this analysis.
          </p>
        ) : activeTab === "missing" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {missing.map((m, idx) => (
              <ClaimCard
                key={`${m.topic}-${idx}`}
                item={{
                  topic: m.topic,
                  text: `Missing: ${formatMissingTopic(m.topic)}`,
                  importance: m.importance,
                  reason: m.reason,
                  quote: undefined,
                }}
                status="missing"
                isFocused={false}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeItems.map((item) => (
              <ClaimCard
                key={item.id}
                item={item}
                status={activeTab}
                isFocused={focusedId === item.id}
                cardRef={(el) => {
                  cardRefs.current[item.id] = el;
                }}
                onSelect={onSelectClaimCard}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

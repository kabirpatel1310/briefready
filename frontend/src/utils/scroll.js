export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function getScrollBehavior() {
  return prefersReducedMotion() ? "auto" : "smooth";
}

export function scrollToElement(el, block = "center") {
  if (!el || typeof el.scrollIntoView !== "function") return;
  el.scrollIntoView({ behavior: getScrollBehavior(), block });
}

export function scrollToAndFocusHeading(elementId) {
  requestAnimationFrame(() => {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
    if (typeof el.focus === "function") {
      el.focus({ preventScroll: true });
    }
  });
}

export function scrollToSectionAndFocus(sectionOrId, headingId) {
  requestAnimationFrame(() => {
    const section =
      typeof sectionOrId === "string"
        ? document.getElementById(sectionOrId)
        : sectionOrId;
    const heading = headingId ? document.getElementById(headingId) : null;

    if (section && typeof section.scrollIntoView === "function") {
      section.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
    } else if (heading && typeof heading.scrollIntoView === "function") {
      heading.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
    }

    if (heading && typeof heading.focus === "function") {
      heading.focus({ preventScroll: true });
    }
  });
}

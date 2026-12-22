let activeScrollCancel = null;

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

function getTargetScrollTop(el) {
  const pill = el.querySelector?.("[data-section-pill]");
  const header = document.querySelector("header");
  const headerHeight = header ? header.getBoundingClientRect().height : 0;

  if (pill) {
    const pillRect = pill.getBoundingClientRect();
    return Math.max(0, pillRect.top + window.scrollY - headerHeight - 24);
  }

  const rect = el.getBoundingClientRect();
  const cssMargin = parseFloat(window.getComputedStyle(el).scrollMarginTop) || 0;
  const headerOffset = header ? headerHeight + 24 : 0;
  const marginTop = Math.max(cssMargin, headerOffset);
  return Math.max(0, rect.top + window.scrollY - marginTop);
}

export function smoothScrollToElement(el, onDone) {
  if (!el || typeof window === "undefined") {
    onDone?.();
    return;
  }

  if (activeScrollCancel) {
    activeScrollCancel();
    activeScrollCancel = null;
  }

  const finalTop = getTargetScrollTop(el);

  if (prefersReducedMotion()) {
    window.scrollTo({ top: finalTop, behavior: "instant" });
    onDone?.();
    return;
  }

  const startTop = window.scrollY;
  const distance = finalTop - startTop;
  if (Math.abs(distance) < 2) {
    window.scrollTo({ top: finalTop, behavior: "instant" });
    onDone?.();
    return;
  }

  const duration = Math.min(650, Math.max(320, Math.abs(distance) * 0.08 + 260));
  const startTime = performance.now();
  let rafId = 0;
  let cancelled = false;

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener("wheel", cancelOnUserInput);
    window.removeEventListener("touchstart", cancelOnUserInput);
    window.removeEventListener("keydown", cancelOnUserInput);
    if (activeScrollCancel === cancel) {
      activeScrollCancel = null;
    }
  };

  const cancel = () => {
    cancelled = true;
    cleanup();
  };

  function cancelOnUserInput() {
    cancel();
  }

  activeScrollCancel = cancel;
  window.addEventListener("wheel", cancelOnUserInput, { passive: true });
  window.addEventListener("touchstart", cancelOnUserInput, { passive: true });
  window.addEventListener("keydown", cancelOnUserInput, { passive: true });

  function step(now) {
    if (cancelled) return;
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / duration);
    // Ease-out cubic
    const eased = 1 - Math.pow(1 - t, 3);
    const liveTarget = getTargetScrollTop(el);
    const nextY = startTop + (liveTarget - startTop) * eased;
    window.scrollTo({ top: nextY, behavior: "instant" });

    if (t < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      window.scrollTo({ top: getTargetScrollTop(el), behavior: "instant" });
      cleanup();
      onDone?.();
    }
  }

  rafId = requestAnimationFrame(step);
}

export function scrollToElement(el, block = "center") {
  if (!el || typeof el.scrollIntoView !== "function") return;
  el.scrollIntoView({ behavior: getScrollBehavior(), block });
}

export function scrollToAndFocusHeading(elementId) {
  requestAnimationFrame(() => {
    const el = document.getElementById(elementId);
    if (!el) return;
    smoothScrollToElement(el, () => {
      if (typeof el.focus === "function") {
        el.focus({ preventScroll: true });
      }
    });
  });
}

export function scrollToSectionAndFocus(sectionOrId, headingId) {
  requestAnimationFrame(() => {
    const section =
      typeof sectionOrId === "string"
        ? document.getElementById(sectionOrId)
        : sectionOrId;
    const heading = headingId ? document.getElementById(headingId) : null;
    const target = section || heading;

    if (target) {
      smoothScrollToElement(target, () => {
        if (heading && typeof heading.focus === "function") {
          heading.focus({ preventScroll: true });
        }
      });
    } else if (heading && typeof heading.focus === "function") {
      heading.focus({ preventScroll: true });
    }
  });
}

export function scrollToComposer() {
  const composer =
    document.getElementById("request-composer") ||
    document.getElementById("client-request-input");
  const input = document.getElementById("client-request-input");

  if (composer) {
    smoothScrollToElement(composer, () => {
      if (input && typeof input.focus === "function") {
        input.focus({ preventScroll: true });
      }
    });
  } else if (input && typeof input.focus === "function") {
    input.focus({ preventScroll: true });
  }
}

export function scrollToHeroTop() {
  const heroBox = document.getElementById("hero-box");
  const input = document.getElementById("client-request-input");
  const focusInput = () => {
    if (input && typeof input.focus === "function") {
      input.focus({ preventScroll: true });
    }
  };

  if (!heroBox || typeof window === "undefined") {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "instant" : "smooth" });
    focusInput();
    return;
  }

  if (activeScrollCancel) {
    activeScrollCancel();
    activeScrollCancel = null;
  }

  const getHeroTargetY = () => {
    const header = document.querySelector("header");
    const headerHeight = header ? header.getBoundingClientRect().height : 0;
    const boxTop = heroBox.getBoundingClientRect().top + window.scrollY;
    return Math.max(0, boxTop - headerHeight - 24);
  };

  const finalTop = getHeroTargetY();

  if (prefersReducedMotion()) {
    window.scrollTo({ top: finalTop, behavior: "instant" });
    focusInput();
    return;
  }

  const startTop = window.scrollY;
  const distance = finalTop - startTop;
  if (Math.abs(distance) < 2) {
    window.scrollTo({ top: finalTop, behavior: "instant" });
    focusInput();
    return;
  }

  const duration = Math.min(650, Math.max(320, Math.abs(distance) * 0.08 + 260));
  const startTime = performance.now();
  let rafId = 0;
  let cancelled = false;

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener("wheel", cancelOnUserInput);
    window.removeEventListener("touchstart", cancelOnUserInput);
    window.removeEventListener("keydown", cancelOnUserInput);
    if (activeScrollCancel === cancel) {
      activeScrollCancel = null;
    }
  };

  const cancel = () => {
    cancelled = true;
    cleanup();
  };

  function cancelOnUserInput() {
    cancel();
  }

  activeScrollCancel = cancel;
  window.addEventListener("wheel", cancelOnUserInput, { passive: true });
  window.addEventListener("touchstart", cancelOnUserInput, { passive: true });
  window.addEventListener("keydown", cancelOnUserInput, { passive: true });

  function step(now) {
    if (cancelled) return;
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const liveTarget = getHeroTargetY();
    const nextY = startTop + (liveTarget - startTop) * eased;
    window.scrollTo({ top: nextY, behavior: "instant" });

    if (t < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      window.scrollTo({ top: getHeroTargetY(), behavior: "instant" });
      cleanup();
      focusInput();
    }
  }

  rafId = requestAnimationFrame(step);
}

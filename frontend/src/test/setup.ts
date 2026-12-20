import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Allow async workflows to complete the 600ms minimum prism display + 400ms cross-fade
configure({ asyncUtilTimeout: 3000 });

// Mock matchMedia for Framer Motion / reduced-motion checks in jsdom
if (typeof window !== 'undefined' && !window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

// Mock scrollIntoView and scrollTo in jsdom
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}
if (typeof window !== 'undefined') {
  window.scrollTo = () => {};
}

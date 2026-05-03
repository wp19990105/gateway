import "@testing-library/jest-dom/vitest";

Object.defineProperty(window, "matchMedia", {
  value: (q: string) => ({
    matches: false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

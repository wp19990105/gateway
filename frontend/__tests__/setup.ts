import "@testing-library/jest-dom/vitest";

Object.defineProperty(window, "matchMedia", {
  value: (q: string) => ({
    matches: false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});

globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom 未实现伪元素的 getComputedStyle，Ant Design 组件会触发 "Not implemented" 警告
// 用空 CSSStyleDeclaration 替代，完全绕过 jsdom 的内部日志
window.getComputedStyle = () => ({} as CSSStyleDeclaration);

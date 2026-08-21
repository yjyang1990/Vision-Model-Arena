import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

class ResizeObserverMock implements ResizeObserver {
  disconnect() {}
  observe() {}
  unobserve() {}
}

globalThis.ResizeObserver = ResizeObserverMock;

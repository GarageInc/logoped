import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPACT_QUERY, isCompactViewport, useCompact } from './compact';

const desktopMatchMedia = window.matchMedia;

afterEach(() => {
  window.matchMedia = desktopMatchMedia;
});

describe('узкий экран', () => {
  it('считает телефон компактным по ширине окна', () => {
    window.matchMedia = ((query: string) =>
      ({
        matches: query === COMPACT_QUERY,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })) as typeof window.matchMedia;
    expect(isCompactViewport()).toBe(true);
    const { result } = renderHook(() => useCompact());
    expect(result.current).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { PRACTICE } from './practiceItems';

describe('упражнения', () => {
  it('держит четыре коротких блока для стола и занятия', () => {
    expect(PRACTICE.map((item) => item.id)).toEqual(['breath', 'sounds', 'words', 'twisters']);
    expect(PRACTICE.every((item) => item.items.length > 0)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { PRACTICE } from './practiceItems';
import { poseFor } from './practicePose';

describe('упражнения', () => {
  it('держит блоки для стола и занятия, у каждого шага есть пример', () => {
    expect(PRACTICE.map((item) => item.id)).toEqual([
      'breath',
      'lips',
      'tongue',
      'jaw',
      'cheeks',
      'sounds',
      'words',
      'voice',
      'twisters',
    ]);
    expect(PRACTICE.every((item) => item.items.length > 0 && item.items.every((step) => step.text && step.cue))).toBe(true);
  });

  it('улыбка шире трубочки, лопатка высовывает язык', () => {
    const smile = poseFor('lips', 'smile', 0.2);
    const tube = poseFor('lips', 'tube', 0.2);
    const spatula = poseFor('tongue', 'spatula', 0.2);
    expect(smile.smile).toBeGreaterThan(tube.smile);
    expect(tube.tube).toBeGreaterThan(smile.tube);
    expect(spatula.tongueOut).toBeGreaterThan(0.5);
  });
});

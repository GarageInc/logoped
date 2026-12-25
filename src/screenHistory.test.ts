import { afterEach, describe, expect, it } from 'vitest';
import { defaultScreenSnap, pushScreenSnap, readScreenSnap, replaceScreenSnap, startScreenHistory } from './screenHistory';

afterEach(() => {
  window.history.replaceState({}, '', '/');
});

describe('история экранов', () => {
  it('без записи отдаёт стартовый стол', () => {
    startScreenHistory();
    expect(readScreenSnap().lesson).toBe(false);
    expect(readScreenSnap().compactActive).toBe('cabinet');
    expect(readScreenSnap().openIds).toEqual(['cabinet']);
  });

  it('запоминает следующий экран и читает его после шага назад', () => {
    startScreenHistory();
    const first = readScreenSnap();
    pushScreenSnap({ lesson: true, compactActive: 'call' });
    expect(readScreenSnap().lesson).toBe(true);
    window.history.replaceState({ mamaScreen: first }, '', '/');
    expect(readScreenSnap().lesson).toBe(false);
  });

  it('ссылка занятия стартует с экрана урока', () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    expect(defaultScreenSnap().lesson).toBe(true);
  });

  it('замена не плодит лишний шаг', () => {
    startScreenHistory();
    replaceScreenSnap({ startOpen: true });
    expect(readScreenSnap().startOpen).toBe(true);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const trackEvent = vi.fn();
const backendConfigured = vi.fn();

vi.mock('./backend', () => ({
  backendConfigured: () => backendConfigured(),
  trackEvent: (...args: unknown[]) => trackEvent(...args),
}));

const { track, trackVisit, visitorKey } = await import('./analytics');

beforeEach(() => {
  backendConfigured.mockReturnValue(true);
  trackEvent.mockResolvedValue(true);
});

describe('аналитика', () => {
  it('первый визит пишет visit_new, повторный visit_return', () => {
    trackVisit();
    const key = visitorKey();
    expect(trackEvent).toHaveBeenCalledWith({ visitorKey: key, event: 'visit_new' });
    trackVisit();
    expect(trackEvent).toHaveBeenLastCalledWith({ visitorKey: key, event: 'visit_return' });
  });

  it('без хранилища событие не уходит', () => {
    backendConfigured.mockReturnValue(false);
    track('open_nannies');
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('в событие не кладёт имя и телефон', () => {
    track('submit_booking');
    const payload = trackEvent.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toEqual({ visitorKey: expect.any(String), event: 'submit_booking' });
    expect(JSON.stringify(payload)).not.toMatch(/телефон|имя|@/i);
  });

  it('ошибку записи события не глотает молча', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    trackEvent.mockResolvedValue(false);
    track('open_call');
    await Promise.resolve();
    expect(warn).toHaveBeenCalledWith('Событие сайта сейчас не записалось.');
    warn.mockRestore();
  });
});

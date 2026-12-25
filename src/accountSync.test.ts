import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberHistory } from './profileStore';

vi.mock('./accountApi', () => ({
  currentAccount: vi.fn(),
  loadCloudCabinet: vi.fn(),
  saveCloudCabinet: vi.fn(),
}));

const accountApi = await import('./accountApi');
const { resetAccountSync, startAccountSync } = await import('./accountSync');

beforeEach(() => {
  localStorage.clear();
  resetAccountSync();
  vi.mocked(accountApi.currentAccount).mockResolvedValue({ id: 'user-1', email: 'mama@example.com' });
  vi.mocked(accountApi.loadCloudCabinet).mockResolvedValue(null);
  vi.mocked(accountApi.saveCloudCabinet).mockResolvedValue(true);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('синхронизация аккаунта', () => {
  it('после входа сразу пишет историю в аккаунт', async () => {
    startAccountSync();
    await vi.runAllTimersAsync();
    expect(accountApi.saveCloudCabinet).toHaveBeenCalled();
  });

  it('новая запись в истории снова уходит в аккаунт', async () => {
    startAccountSync();
    await vi.runAllTimersAsync();
    vi.mocked(accountApi.saveCloudCabinet).mockClear();
    rememberHistory({ kind: 'note', title: 'Блокнот', detail: 'Задание: звук Р', ref: 'notes' });
    await vi.advanceTimersByTimeAsync(400);
    expect(accountApi.saveCloudCabinet).toHaveBeenCalled();
  });
});

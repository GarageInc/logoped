import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMPACT_QUERY } from './compact';
import { FakePeer } from './test/fakePeer';
import { mockCamera, mockCameraDenied } from './test/media';

const desktopMatchMedia = window.matchMedia;

vi.mock('peerjs', () => ({ default: FakePeer }));

vi.mock('./backend', () => ({
  backendConfigured: () => false,
  fetchChatMessages: vi.fn(),
  sendChatMessage: vi.fn(),
  chatSenderKey: () => 'senderkey1',
}));

vi.mock('./analytics', () => ({
  track: vi.fn(),
}));

const { CallPanel } = await import('./Call');

beforeEach(() => {
  mockCamera();
  window.history.replaceState({}, '', '/');
  sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
  window.matchMedia = desktopMatchMedia;
  sessionStorage.clear();
});

async function fillName(user: ReturnType<typeof userEvent.setup>, name = 'Мама') {
  await user.type(screen.getByLabelText('Имя на занятии'), name);
}

async function previewCamera(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Проверить камеру' }));
  expect(await screen.findByRole('button', { name: 'Войти' })).toBeInTheDocument();
}

describe('созвон', () => {
  it('камера не включается до проверки', () => {
    const { getUserMedia } = mockCamera();
    render(<CallPanel />);
    expect(screen.getByRole('heading', { name: 'Созвон с логопедом' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Открыть Zoom' })).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('без имени не проверяет камеру', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await user.click(screen.getByRole('button', { name: 'Проверить камеру' }));
    expect(screen.getByText('Напишите, как вас показать на занятии.')).toBeInTheDocument();
  });

  it('чужой код комнаты не принимает', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await fillName(user);
    await user.type(screen.getByLabelText('Код комнаты'), 'not-a-room');
    await user.click(screen.getByRole('button', { name: 'Проверить камеру' }));
    expect(screen.getByText('Нужен код комнаты вида MamaKabinet-...')).toBeInTheDocument();
  });

  it('ссылка занятия не спрашивает роль и код', () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    render(<CallPanel invite />);
    expect(screen.getByRole('heading', { name: 'Вас ждут на занятии' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Я логопед')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Код комнаты')).not.toBeInTheDocument();
  });

  it('если камера не открылась, показывает запасной Zoom', async () => {
    mockCameraDenied();
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup();
    render(<CallPanel invite />);
    await fillName(user);
    await user.click(screen.getByRole('button', { name: 'Проверить камеру' }));
    expect(await screen.findByText(/Разрешите камеру и микрофон/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Открыть Zoom' })).toBeInTheDocument();
  });

  it('чужая ссылка Zoom не открывается', async () => {
    mockCameraDenied();
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<CallPanel invite />);
    await fillName(user);
    await user.click(screen.getByRole('button', { name: 'Проверить камеру' }));
    await screen.findByRole('button', { name: 'Открыть Zoom' });
    await user.type(screen.getByLabelText('Ссылка Zoom'), 'https://example.com/meet');
    await user.click(screen.getByRole('button', { name: 'Открыть Zoom' }));
    expect(screen.getByText('Вставьте ссылку вида https://zoom.us/j/...')).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });

  it('логопед создаёт комнату и останавливает камеру после завершения', async () => {
    const { stream, getUserMedia } = mockCamera();
    const user = userEvent.setup();
    render(<CallPanel />);
    await user.click(screen.getByLabelText('Я логопед'));
    await fillName(user, 'Логопед');
    await user.click(screen.getByRole('button', { name: 'Создать комнату' }));
    await previewCamera(user);
    expect(getUserMedia).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText('Ждём ученика')).toBeInTheDocument();
    expect(screen.getByLabelText('Чат занятия')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Упражнения' }));
    expect(screen.getByLabelText('Упражнения')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Сменить камеру' }));
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'Завершить' }));
    expect(stream.audio.stop).toHaveBeenCalled();
    expect(stream.video.stop).toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Созвон с логопедом' })).toBeInTheDocument();
  });

  it('если прямой созвон не соединился, через 20 секунд показывает Zoom', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<CallPanel invite />);
    await fillName(user);
    await previewCamera(user);
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText(/Звоним логопеду|Ждём логопеда/)).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(20000);
    expect(screen.getByText(/Прямой созвон пока не соединился/)).toBeInTheDocument();
  });

  it('на телефоне чат занятия открывается шторкой', async () => {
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
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup();
    render(<CallPanel invite />);
    await fillName(user);
    await previewCamera(user);
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText(/Звоним логопеду|Ждём логопеда/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Чат занятия')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Чат' }));
    expect(screen.getByLabelText('Чат занятия')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Закрыть чат' }));
    expect(screen.queryByLabelText('Чат занятия')).not.toBeInTheDocument();
  });
});

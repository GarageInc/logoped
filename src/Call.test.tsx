import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakePeer } from './test/fakePeer';
import { mockCamera, mockCameraDenied } from './test/media';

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
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

async function fillName(user: ReturnType<typeof userEvent.setup>, name = 'Мама') {
  await user.type(screen.getByLabelText('Имя на занятии'), name);
}

describe('созвон', () => {
  it('камера не включается до входа', () => {
    const { getUserMedia } = mockCamera();
    render(<CallPanel />);
    expect(screen.getByText('Видеосвязь с логопедом')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Открыть Zoom' })).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('без имени не входит', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await user.click(screen.getByRole('button', { name: 'Войти в созвон' }));
    expect(screen.getByText('Напишите, как вас показать на занятии.')).toBeInTheDocument();
  });

  it('чужой код комнаты не принимает', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await fillName(user);
    await user.type(screen.getByLabelText('Код комнаты'), 'not-a-room');
    await user.click(screen.getByRole('button', { name: 'Войти в созвон' }));
    expect(screen.getByText('Нужен код комнаты вида MamaKabinet-...')).toBeInTheDocument();
  });

  it('если камера не открылась, показывает запасной Zoom', async () => {
    mockCameraDenied();
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup();
    render(<CallPanel />);
    await fillName(user);
    await user.click(screen.getByRole('button', { name: 'Войти в созвон' }));
    expect(await screen.findByText(/Разрешите камеру и микрофон/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Открыть Zoom' })).toBeInTheDocument();
  });

  it('чужая ссылка Zoom не открывается', async () => {
    mockCameraDenied();
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<CallPanel />);
    await fillName(user);
    await user.click(screen.getByRole('button', { name: 'Войти в созвон' }));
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
    await user.click(screen.getByRole('button', { name: 'Войти в созвон' }));
    expect(getUserMedia).toHaveBeenCalled();
    expect(await screen.findByText(/Комната открыта/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Завершить' }));
    expect(stream.audio.stop).toHaveBeenCalled();
    expect(stream.video.stop).toHaveBeenCalled();
    expect(await screen.findByText('Видеосвязь с логопедом')).toBeInTheDocument();
  });

  it('если прямой созвон не соединился, через 20 секунд показывает Zoom', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<CallPanel />);
    await fillName(user);
    await user.click(screen.getByRole('button', { name: 'Войти в созвон' }));
    expect(await screen.findByText(/Звоним логопеду|Ждём логопеда/)).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(20000);
    expect(screen.getByText(/Прямой созвон пока не соединился/)).toBeInTheDocument();
  });
});

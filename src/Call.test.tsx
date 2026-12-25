import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMPACT_QUERY } from './compact';
import { FakeMediaConnection, FakePeer } from './test/fakePeer';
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
  FakePeer.instances = [];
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
  await user.type(screen.getByLabelText('Как вас зовут'), name);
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
    await user.click(screen.getByLabelText('У меня есть код комнаты'));
    await fillName(user);
    await user.type(screen.getByLabelText('Код комнаты'), 'not-a-room');
    await user.click(screen.getByRole('button', { name: 'Проверить камеру' }));
    expect(screen.getByText('Нужен код комнаты вида MamaKabinet-...')).toBeInTheDocument();
  });

  it('ссылка занятия не спрашивает роль и код', () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    render(<CallPanel invite />);
    expect(screen.getByRole('heading', { name: 'Вас ждут на занятии' })).toBeInTheDocument();
    expect(screen.getByLabelText('Как вас зовут')).toBeInTheDocument();
    expect(screen.queryByLabelText('Я логопед')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Код комнаты')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Создать комнату' })).not.toBeInTheDocument();
  });

  it('повторно открытый созвон показывает уже введённое имя', async () => {
    const user = userEvent.setup();
    const first = render(<CallPanel />);
    await fillName(user);
    first.unmount();
    render(<CallPanel />);
    expect(screen.getByLabelText('Как вас зовут')).toHaveValue('Мама');
  });

  it('из кабинета созвон сначала просит только имя', () => {
    render(<CallPanel />);
    expect(screen.getByLabelText('Как вас зовут')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Создать комнату' })).toBeInTheDocument();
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
    expect(screen.getByLabelText(/Пример:/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Губы' }));
    expect(screen.getByRole('heading', { name: 'Губы' })).toBeInTheDocument();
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
    expect(await screen.findByText(/Прямой созвон пока не соединился/)).toBeInTheDocument();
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

  it('логопед держит двух учеников на одном занятии', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await user.click(screen.getByLabelText('Я логопед'));
    await fillName(user, 'Логопед');
    await user.click(screen.getByRole('button', { name: 'Создать комнату' }));
    await previewCamera(user);
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText('Ждём ученика')).toBeInTheDocument();
    const host = FakePeer.instances.find((peer) => peer.id.startsWith('MamaKabinet-'));
    expect(host).toBeTruthy();
    const first = new FakeMediaConnection('guest-one');
    const second = new FakeMediaConnection('guest-two');
    host?.emit('call', first);
    first.emit('stream', { id: 'stream-one' });
    expect(await screen.findByText('Собеседник на связи.')).toBeInTheDocument();
    host?.emit('call', second);
    second.emit('stream', { id: 'stream-two' });
    expect(await screen.findByText('На занятии 3 человека.')).toBeInTheDocument();
    expect(document.querySelectorAll('.video-grid figure')).toHaveLength(3);
  });

  it('если поток уже пришёл, плитка всё равно показывает собеседника', async () => {
    const user = userEvent.setup();
    render(<CallPanel />);
    await user.click(screen.getByLabelText('Я логопед'));
    await fillName(user, 'Логопед');
    await user.click(screen.getByRole('button', { name: 'Создать комнату' }));
    await previewCamera(user);
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText('Ждём ученика')).toBeInTheDocument();
    const host = FakePeer.instances.find((peer) => peer.id.startsWith('MamaKabinet-'));
    const incoming = new FakeMediaConnection('guest-late');
    incoming.remoteStream = { id: 'already-there' };
    host?.emit('call', incoming);
    expect(await screen.findByText('Собеседник на связи.')).toBeInTheDocument();
  });

  it('ученик с меньшим id звонит второму ученику', async () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup();
    render(<CallPanel invite />);
    await fillName(user);
    await previewCamera(user);
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText(/Звоним логопеду|Ждём логопеда/)).toBeInTheDocument();
    const guest = FakePeer.instances.find((peer) => peer.id.startsWith('guest-'));
    expect(guest).toBeTruthy();
    const hostConn = guest?.connections['MamaKabinet-abc12']?.[0];
    hostConn?.emit('open');
    hostConn?.emit('data', {
      kind: 'roster',
      peers: [
        { id: guest!.id, name: 'Мама' },
        { id: 'MamaKabinet-abc12', name: 'Логопед' },
        { id: 'zzz-guest', name: 'Папа' },
      ],
    });
    expect(guest?.calls).toContain('zzz-guest');
  });
});

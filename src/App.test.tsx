import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakePeer } from './test/fakePeer';

vi.mock('peerjs', () => ({ default: FakePeer }));

vi.mock('./backend', () => ({
  backendConfigured: () => false,
  fetchCheckedNannies: vi.fn().mockResolvedValue(null),
  fetchChatMessages: vi.fn(),
  sendChatMessage: vi.fn(),
  submitBooking: vi.fn(),
  submitNanny: vi.fn(),
  submitNannyRequest: vi.fn(),
  chatSenderKey: () => 'senderkey1',
  makeNannyId: () => 'nanny-posted',
}));

vi.mock('./analytics', () => ({
  track: vi.fn(),
  trackVisit: vi.fn(),
}));

const { default: App } = await import('./App');

afterEach(() => {
  window.history.replaceState({}, '', '/');
  vi.useRealTimers();
});

describe('запуск кабинета', () => {
  it('на старте видно, зачем сервис, и есть поддержка', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText('Помощь мамам')).toBeInTheDocument();
    expect(screen.getByText(/Мы сами логопеды/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Запустить' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Поддержка' }));
    expect(screen.getByRole('link', { name: /Telegram/ })).toHaveAttribute('href', 'https://t.me/idea_elina');
    expect(screen.getByRole('link', { name: /Instagram/ })).toHaveAttribute(
      'href',
      'https://www.instagram.com/elina_idea/',
    );
  });

  it('ссылка занятия просит войти в комнату', () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    render(<App />);
    expect(screen.getByText('Вас ждут в комнате MamaKabinet-abc12')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Войти на занятие' })).toBeInTheDocument();
  });

  it('ссылка чата просит войти в чат', () => {
    window.history.replaceState({}, '', '/?chat=MamaChat-abc12');
    render(<App />);
    expect(screen.getByText('Вас ждут в чате MamaChat-abc12')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Войти в чат' })).toBeInTheDocument();
  });

  it('после запуска открывается стол с двумя дверями', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Запустить' }));
    expect(screen.getByText('Загрузка кабинета')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Найти няню' }, { timeout: 2000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Открыть созвон' })).toBeInTheDocument();
  });
});

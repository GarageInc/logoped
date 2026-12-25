import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPACT_QUERY } from './compact';
import { FakePeer } from './test/fakePeer';

vi.mock('peerjs', () => ({ default: FakePeer }));

vi.mock('./backend', () => ({
  backendConfigured: () => false,
  fetchCheckedNannies: vi.fn().mockResolvedValue(null),
  fetchVerifiedStaff: vi.fn().mockResolvedValue([]),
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

vi.mock('./accountApi', () => ({
  accountsConfigured: () => false,
  currentAccount: vi.fn().mockResolvedValue(null),
  loadCloudCabinet: vi.fn().mockResolvedValue(null),
  saveCloudCabinet: vi.fn().mockResolvedValue(true),
  signInAccount: vi.fn(),
  signUpAccount: vi.fn(),
  signOutAccount: vi.fn(),
}));

const { default: App } = await import('./App');

const desktopMatchMedia = window.matchMedia;

afterEach(() => {
  window.history.replaceState({}, '', '/');
  window.matchMedia = desktopMatchMedia;
  vi.useRealTimers();
});

describe('запуск кабинета', () => {
  it('при входе сразу открывается кабинет, без кнопки запуска', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Запустить' })).not.toBeInTheDocument();
    expect(screen.queryByText('Загрузка кабинета')).not.toBeInTheDocument();
    expect(screen.getByText('Помощь мамам')).toBeInTheDocument();
    expect(screen.getByText(/Мы сами логопеды/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Найти помощь' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Пуск' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Поддержка и предложения' }));
    expect(screen.getByRole('link', { name: /Telegram/ })).toHaveAttribute('href', 'https://t.me/idea_elina');
    expect(screen.getByRole('link', { name: /Instagram/ })).toHaveAttribute(
      'href',
      'https://www.instagram.com/elina_idea/',
    );
  });

  it('ссылка занятия сразу открывает короткий вход', () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Вас ждут на занятии' })).toBeInTheDocument();
    expect(screen.getByLabelText('Как вас зовут')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Проверить камеру' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Запустить' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Пуск' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Я логопед')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Код комнаты')).not.toBeInTheDocument();
  });

  it('после входа с рабочего стола созвон открывается отдельным экраном', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('button', { name: 'Открыть созвон' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Открыть созвон' }));
    expect(screen.getByRole('heading', { name: 'Созвон с логопедом' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Пуск' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'На главную' }));
    expect(await screen.findByRole('button', { name: 'Пуск' })).toBeInTheDocument();
  });

  it('назад и вперёд браузера возвращают экран созвона и рабочий стол', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Открыть созвон' }));
    expect(screen.getByRole('heading', { name: 'Созвон с логопедом' })).toBeInTheDocument();
    expect((window.history.state as { mamaScreen?: { lesson?: boolean } }).mamaScreen?.lesson).toBe(true);
    window.history.back();
    expect(await screen.findByRole('button', { name: 'Пуск' })).toBeInTheDocument();
    window.history.forward();
    expect(await screen.findByRole('heading', { name: 'Созвон с логопедом' })).toBeInTheDocument();
  });

  it('Esc с экрана созвона возвращает рабочий стол', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Открыть созвон' }));
    expect(screen.getByRole('heading', { name: 'Созвон с логопедом' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('button', { name: 'Пуск' })).toBeInTheDocument();
  });

  it('ссылка чата сразу открывает чат', () => {
    window.history.replaceState({}, '', '/?chat=MamaChat-abc12');
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Запустить' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Чат на сайте' })).toBeInTheDocument();
    expect(screen.getByLabelText('Код комнаты')).toHaveValue('MamaChat-abc12');
    expect(screen.getByRole('button', { name: 'Войти в чат' })).toBeInTheDocument();
  });

  it('при входе открывается стол с двумя дверями', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Найти помощь' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Открыть созвон' })).toBeInTheDocument();
  });

  it('на телефоне внизу главные программы, карточку няни открывают из списка', async () => {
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
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('navigation', { name: 'Главные программы' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Запустить' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Пуск' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Няни' }));
    expect(await screen.findByRole('button', { name: /Анна/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Анна' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Анна/ }));
    expect(screen.getByRole('heading', { name: 'Анна' })).toBeInTheDocument();
    window.history.back();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Анна/ })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Анна' })).not.toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Ещё' }));
    expect(screen.getByRole('dialog', { name: 'Ещё программы' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Telegram/ })).toHaveAttribute('href', 'https://t.me/idea_elina');
    await user.click(screen.getByRole('button', { name: 'Запись' }));
    expect(screen.getByRole('heading', { name: 'Запись на занятие' })).toBeInTheDocument();
  });

  it('на телефоне личный кабинет открывается из Ещё и показывает историю', async () => {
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
    localStorage.setItem('logoped-booking', 'Заявка: Мама');
    localStorage.setItem('logoped-notes', 'Задание: звук Р');
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('navigation', { name: 'Главные программы' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ещё' }));
    await user.click(screen.getByRole('button', { name: 'Моё' }));
    const panel = document.getElementById('mobile-profile');
    expect(panel?.hidden).toBe(false);
    expect(panel).toHaveTextContent('Запись к логопеду');
    expect(panel).toHaveTextContent('Блокнот');
  });

  it('личный кабинет открывается с рабочего стола и хранит карточку в браузере', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('button', { name: 'Моё' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Моё' }));
    expect(screen.getByRole('heading', { name: 'Личный кабинет' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Имя'), 'Мама');
    await user.click(screen.getByRole('button', { name: 'Сохранить карточку' }));
    expect(localStorage.getItem('mama-profile')).toContain('Мама');
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberHistory } from './profileStore';

vi.mock('./accountApi', () => ({
  accountsConfigured: () => true,
  currentAccount: vi.fn().mockResolvedValue(null),
  loadCloudCabinet: vi.fn().mockResolvedValue(null),
  saveCloudCabinet: vi.fn().mockResolvedValue(true),
  signInAccount: vi.fn().mockResolvedValue({ ok: true }),
  signUpAccount: vi.fn().mockResolvedValue({ ok: true, needsConfirm: false }),
  signOutAccount: vi.fn().mockResolvedValue(undefined),
}));

const { ProfilePanel } = await import('./Profile');
const accountApi = await import('./accountApi');

beforeEach(() => {
  localStorage.clear();
  vi.mocked(accountApi.currentAccount).mockResolvedValue(null);
});

describe('окно личного кабинета', () => {
  it('сохраняет карточку без входа', async () => {
    const user = userEvent.setup();
    render(<ProfilePanel />);
    expect(screen.getByRole('heading', { name: 'Личный кабинет' })).toBeInTheDocument();
    expect(screen.getByText(/Без входа всё лежит в этом браузере/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Логопед')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Город')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Имя'), 'Элина');
    await user.click(screen.getByRole('button', { name: 'Сохранить карточку' }));
    expect(await screen.findByText('Карточка сохранена в этом браузере.')).toBeInTheDocument();
    expect(localStorage.getItem('mama-profile')).toContain('Элина');
  });

  it('повторно открытая карточка показывает имя, почту без пароля', async () => {
    const user = userEvent.setup();
    const first = render(<ProfilePanel />);
    await user.type(screen.getByLabelText('Имя'), 'Элина');
    await user.type(screen.getByLabelText('Почта'), 'mama@example.com');
    await user.type(screen.getByLabelText('Пароль'), 'secret-pass');
    first.unmount();
    render(<ProfilePanel />);
    expect(screen.getByLabelText('Имя')).toHaveValue('Элина');
    expect(localStorage.getItem('mama-drafts')).toContain('Элина');
    expect(screen.getByLabelText('Почта')).toHaveValue('mama@example.com');
    expect(screen.getByLabelText('Пароль')).toHaveValue('');
  });

  it('показывает уже записанную историю', () => {
    rememberHistory({
      kind: 'booking',
      title: 'Запись к логопеду',
      detail: 'Заявка: Мама',
      ref: 'booking',
    });
    render(<ProfilePanel />);
    expect(screen.getByText('Запись к логопеду')).toBeInTheDocument();
    expect(screen.getByText('Заявка: Мама')).toBeInTheDocument();
  });

  it('открывается, когда в браузере уже есть блокнот и запись', () => {
    localStorage.setItem('logoped-booking', 'Заявка: Мама');
    localStorage.setItem('logoped-notes', 'Задание: звук Р');
    render(<ProfilePanel />);
    expect(screen.getByRole('heading', { name: 'Личный кабинет' })).toBeInTheDocument();
    expect(screen.getByText('Запись к логопеду')).toBeInTheDocument();
    expect(screen.getByText('Блокнот')).toBeInTheDocument();
  });

  it('после входа переносит историю в аккаунт', async () => {
    const user = userEvent.setup();
    vi.mocked(accountApi.currentAccount)
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ id: 'user-1', email: 'mama@example.com' });
    render(<ProfilePanel />);
    await user.type(screen.getByLabelText('Почта'), 'mama@example.com');
    await user.type(screen.getByLabelText('Пароль'), 'secret-pass');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText('Вы вошли. История из этого браузера перенесена в аккаунт.')).toBeInTheDocument();
    expect(accountApi.saveCloudCabinet).toHaveBeenCalled();
  });
});

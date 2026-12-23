import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { rememberHistory } from './profileStore';
import { ProfilePanel } from './Profile';

beforeEach(() => {
  localStorage.clear();
});

describe('окно личного кабинета', () => {
  it('сохраняет карточку без регистрации', async () => {
    const user = userEvent.setup();
    render(<ProfilePanel />);
    expect(screen.getByRole('heading', { name: 'Личный кабинет' })).toBeInTheDocument();
    expect(screen.getByText(/Регистрации пока нет/)).toBeInTheDocument();
    await user.click(screen.getByLabelText('Логопед'));
    await user.type(screen.getByLabelText('Имя'), 'Элина');
    await user.click(screen.getByRole('button', { name: 'Сохранить карточку' }));
    expect(screen.getByText('Карточка сохранена в этом браузере.')).toBeInTheDocument();
    expect(localStorage.getItem('mama-profile')).toContain('Элина');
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
});

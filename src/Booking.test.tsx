import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const shared = { value: false };
const submitBooking = vi.fn();
const track = vi.fn();

vi.mock('./backend', () => ({
  backendConfigured: () => shared.value,
  submitBooking: (...args: unknown[]) => submitBooking(...args),
}));

vi.mock('./analytics', () => ({
  track: (...args: unknown[]) => track(...args),
}));

const { BookingPanel } = await import('./Booking');

beforeEach(() => {
  shared.value = false;
  submitBooking.mockResolvedValue(false);
});

describe('запись к логопеду', () => {
  it('без имени и контакта не сохраняет', async () => {
    const user = userEvent.setup();
    render(<BookingPanel />);
    expect(screen.queryByLabelText('Город')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Сохранить заявку' }));
    expect(screen.getByText('Укажите имя и как с вами связаться.')).toBeInTheDocument();
    expect(localStorage.getItem('logoped-booking')).toBeNull();
  });

  it('без облака запись остаётся в браузере', async () => {
    const user = userEvent.setup();
    render(<BookingPanel />);
    await user.type(screen.getByLabelText('Имя'), 'Мама');
    await user.type(screen.getByLabelText('Телефон или Telegram'), 'tg:@mama');
    await user.click(screen.getByRole('button', { name: 'Сохранить заявку' }));
    expect(localStorage.getItem('logoped-booking')).toContain('Мама');
    expect(localStorage.getItem('mama-profile')).toContain('Запись к логопеду');
    expect(screen.getByText(/Город: Казань/)).toBeInTheDocument();
  });

  it('повторно открытая запись показывает уже введённые имя и контакт', async () => {
    const user = userEvent.setup();
    const first = render(<BookingPanel />);
    await user.type(screen.getByLabelText('Имя'), 'Мама');
    await user.type(screen.getByLabelText('Телефон или Telegram'), 'tg:@mama');
    first.unmount();
    render(<BookingPanel />);
    expect(screen.getByLabelText('Имя')).toHaveValue('Мама');
    expect(screen.getByLabelText('Телефон или Telegram')).toHaveValue('tg:@mama');
  });

  it('повторно открытая запись показывает город, время и что беспокоит', async () => {
    const user = userEvent.setup();
    const first = render(<BookingPanel />);
    await user.click(screen.getByRole('button', { name: 'Остальное можно заполнить позже' }));
    await user.clear(screen.getByLabelText('Город'));
    await user.type(screen.getByLabelText('Город'), 'Москва');
    await user.type(screen.getByLabelText('Когда удобно'), 'будни вечером');
    await user.type(screen.getByLabelText('Что беспокоит'), 'звук Р');
    first.unmount();
    render(<BookingPanel />);
    await user.click(screen.getByRole('button', { name: 'Остальное можно заполнить позже' }));
    expect(screen.getByLabelText('Город')).toHaveValue('Москва');
    expect(screen.getByLabelText('Когда удобно')).toHaveValue('будни вечером');
    expect(screen.getByLabelText('Что беспокоит')).toHaveValue('звук Р');
  });

  it('с облаком запись уходит команде', async () => {
    shared.value = true;
    submitBooking.mockResolvedValue(true);
    const user = userEvent.setup();
    render(<BookingPanel />);
    await user.type(screen.getByLabelText('Имя'), 'Мама');
    await user.type(screen.getByLabelText('Телефон или Telegram'), 'tg:@mama');
    await user.click(screen.getByRole('button', { name: 'Отправить заявку' }));
    expect(submitBooking).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Мама', contact: 'tg:@mama', city: 'Казань' }),
    );
    expect(await screen.findByText(/Заявку отправили команде/)).toBeInTheDocument();
    expect(track).toHaveBeenCalledWith('submit_booking');
  });
});

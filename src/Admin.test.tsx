import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const adminConfigured = vi.fn();
const adminWhoami = vi.fn();
const adminSignIn = vi.fn();
const adminSignOut = vi.fn();
const adminListRequests = vi.fn();
const adminListBookings = vi.fn();
const adminListNannies = vi.fn();
const adminListChatRooms = vi.fn();
const adminListChatMessages = vi.fn();
const adminListVisitors = vi.fn();
const adminSetNannyChecked = vi.fn();
const adminListStaff = vi.fn();
const adminSaveStaff = vi.fn();
const adminSetStaffVerified = vi.fn();
const adminOverview = vi.fn();
const adminListEvents = vi.fn();

vi.mock('./adminApi', () => ({
  adminConfigured: () => adminConfigured(),
  adminWhoami: () => adminWhoami(),
  adminSignIn: (...args: unknown[]) => adminSignIn(...args),
  adminSignOut: () => adminSignOut(),
  adminListRequests: () => adminListRequests(),
  adminListBookings: () => adminListBookings(),
  adminListNannies: () => adminListNannies(),
  adminListChatRooms: () => adminListChatRooms(),
  adminListChatMessages: (...args: unknown[]) => adminListChatMessages(...args),
  adminListVisitors: () => adminListVisitors(),
  adminSetNannyChecked: (...args: unknown[]) => adminSetNannyChecked(...args),
  adminListStaff: () => adminListStaff(),
  adminSaveStaff: (...args: unknown[]) => adminSaveStaff(...args),
  adminSetStaffVerified: (...args: unknown[]) => adminSetStaffVerified(...args),
  adminOverview: () => adminOverview(),
  adminListEvents: () => adminListEvents(),
}));

vi.mock('./backend', () => ({
  makeStaffId: () => 'staff-abcdef12',
}));

const { default: AdminApp } = await import('./Admin');

beforeEach(() => {
  adminConfigured.mockReturnValue(true);
  adminWhoami.mockResolvedValue(null);
  adminSignIn.mockResolvedValue({ ok: false, reason: 'auth' });
  adminSignOut.mockResolvedValue(undefined);
  adminListRequests.mockResolvedValue([]);
  adminListBookings.mockResolvedValue([]);
  adminListNannies.mockResolvedValue([]);
  adminListChatRooms.mockResolvedValue([]);
  adminListChatMessages.mockResolvedValue([]);
  adminListVisitors.mockResolvedValue([]);
  adminSetNannyChecked.mockResolvedValue(true);
  adminListStaff.mockResolvedValue([
    {
      id: 'staff-1',
      name: 'Ирина',
      role: 'therapist',
      city: 'Казань',
      about: 'ведёт занятия',
      contact: 'tg:@irina',
      verified: false,
      createdAt: '2026-12-23T10:00:00.000Z',
    },
  ]);
  adminSaveStaff.mockResolvedValue(true);
  adminSetStaffVerified.mockResolvedValue(true);
  adminOverview.mockResolvedValue({
    nannyRequests: 0,
    bookings: 0,
    nanniesWaiting: 0,
    nanniesChecked: 0,
    chatRooms: 0,
    visitors: 0,
    visitorsNew: 0,
    visitorsReturn: 0,
    callJoins: 0,
    callDrops: 0,
  });
  adminListEvents.mockResolvedValue([]);
});

describe('админка', () => {
  it('без входа показывает только форму', async () => {
    render(<AdminApp />);
    expect(await screen.findByRole('heading', { name: 'Вход для команды' })).toBeInTheDocument();
    expect(screen.queryByText('Сводка')).not.toBeInTheDocument();
    expect(document.title).toBe('Админка: Мамин кабинет');
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  });

  it('повторно открытый вход показывает почту и пустой пароль', async () => {
    const user = userEvent.setup();
    const first = render(<AdminApp />);
    await user.type(await screen.findByLabelText('Почта'), 'team@example.com');
    await user.type(screen.getByLabelText('Пароль'), 'secret-pass');
    first.unmount();
    render(<AdminApp />);
    expect(await screen.findByLabelText('Почта')).toHaveValue('team@example.com');
    expect(screen.getByLabelText('Пароль')).toHaveValue('');
  });

  it('пустые поля не отправляет', async () => {
    const user = userEvent.setup();
    render(<AdminApp />);
    await user.click(await screen.findByRole('button', { name: 'Войти' }));
    expect(screen.getByText('Напишите почту и пароль.')).toBeInTheDocument();
    expect(adminSignIn).not.toHaveBeenCalled();
  });

  it('чужой пароль не пускает к заявкам', async () => {
    const user = userEvent.setup();
    render(<AdminApp />);
    await user.type(await screen.findByLabelText('Почта'), 'guest@example.com');
    await user.type(screen.getByLabelText('Пароль'), 'wrong-pass');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText('Неверная почта или пароль.')).toBeInTheDocument();
    expect(screen.queryByText('Мама Тест')).not.toBeInTheDocument();
  });

  it('вход не из списка админов закрывает данные', async () => {
    adminSignIn.mockResolvedValue({ ok: false, reason: 'denied' });
    const user = userEvent.setup();
    render(<AdminApp />);
    await user.type(await screen.findByLabelText('Почта'), 'user@example.com');
    await user.type(screen.getByLabelText('Пароль'), 'secret-pass');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText('Этот вход не для админки.')).toBeInTheDocument();
  });

  it('после входа показывает заявку и даёт отметить анкету', async () => {
    adminSignIn.mockResolvedValue({ ok: true, email: 'admin@example.com' });
    adminOverview.mockResolvedValue({
      nannyRequests: 1,
      bookings: 0,
      nanniesWaiting: 1,
      nanniesChecked: 0,
      chatRooms: 1,
      visitors: 2,
      visitorsNew: 1,
      visitorsReturn: 1,
      callJoins: 3,
      callDrops: 1,
    });
    adminListEvents.mockResolvedValue([{ event: 'open_nannies', visitorKey: 'abc', createdAt: '2026-12-23T10:00:00.000Z' }]);
    adminListChatRooms.mockResolvedValue([{ room: 'MamaChat-abc12', messages: 2, lastAt: '2026-12-23T10:00:00.000Z' }]);
    adminListVisitors.mockResolvedValue([
      { visitorKey: 'visitor-secret', firstSeen: '2026-12-23T09:00:00.000Z', lastSeen: '2026-12-23T10:00:00.000Z', visits: 2, events: 5 },
    ]);
    adminListRequests.mockResolvedValue([
      {
        id: 'r1',
        nannyId: 'demo-anna',
        nannyName: 'Анна',
        city: 'Казань',
        district: 'Вахитовский',
        momName: 'Мама Тест',
        contact: 'tg:@mama',
        note: 'вечер',
        createdAt: '2026-12-23T10:00:00.000Z',
        status: 'sent',
        need: 'sit',

      },
    ]);
    adminListNannies.mockResolvedValue([
      {
        id: 'nanny-1',
        name: 'Светлана',
        city: 'Казань',
        district: 'Советский',
        ages: ['1-3'],
        schedule: ['day'],
        rate: 450,
        about: 'ждёт проверки',
        checked: false,
        contact: 'tg:@nanny',
        createdAt: '2026-12-23T10:00:00.000Z',
        kind: 'both',
        available: true,
        bindCode: 'МК-TEST01',

      },
    ]);
    const user = userEvent.setup();
    render(<AdminApp />);
    await user.type(await screen.findByLabelText('Почта'), 'admin@example.com');
    await user.type(screen.getByLabelText('Пароль'), 'secret-pass');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(await screen.findByText('Проверьте анкеты нянь: 1')).toBeInTheDocument();
    expect(screen.getByText('Свяжитесь с мамами по заявкам няням: 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Заявки няням' }));
    expect(await screen.findByText('Мама Тест')).toBeInTheDocument();
    expect(screen.getByText('tg:@mama')).toBeInTheDocument();
    expect(screen.getByText('Статус: Ушла специалисту')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Анкеты нянь' }));
    expect(await screen.findByText('Светлана')).toBeInTheDocument();
    expect(screen.getByText('Няня-логопед')).toBeInTheDocument();
    expect(screen.getByText('Код для бота: МК-TEST01')).toBeInTheDocument();
    expect(screen.getByText(/1-3 года/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Поставить бейдж и показать в поиске' }));
    expect(adminSetNannyChecked).toHaveBeenCalledWith('nanny-1', true);
    await user.click(screen.getByRole('button', { name: 'Персонал' }));
    expect(await screen.findByText('Ирина')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Имя'), 'Новый логопед');
    await user.click(screen.getByRole('button', { name: 'Сводка' }));
    await user.click(screen.getByRole('button', { name: 'Персонал' }));
    expect(await screen.findByLabelText('Имя')).toHaveValue('Новый логопед');
    await user.click(screen.getByRole('button', { name: 'Поставить бейдж проверки' }));
    expect(adminSetStaffVerified).toHaveBeenCalledWith('staff-1', true);
    await user.click(screen.getByRole('button', { name: 'Переписка' }));
    expect(await screen.findByText('Чат кабинета')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Посетители' }));
    expect(await screen.findByText('Вернувшийся посетитель')).toBeInTheDocument();
    expect(screen.queryByText('visitor-secret')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Что делали на сайте' }));
    expect(await screen.findByText('Открыли поиск няни')).toBeInTheDocument();
    window.history.back();
    expect(await screen.findByText('Вернувшийся посетитель')).toBeInTheDocument();
  });
});

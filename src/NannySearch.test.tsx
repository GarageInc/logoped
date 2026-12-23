import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMPACT_QUERY } from './compact';

const shared = { value: false };
const fetchCheckedNannies = vi.fn();
const submitNanny = vi.fn();
const submitNannyRequest = vi.fn();

vi.mock('./backend', () => ({
  backendConfigured: () => shared.value,
  fetchCheckedNannies: (...args: unknown[]) => fetchCheckedNannies(...args),
  submitNanny: (...args: unknown[]) => submitNanny(...args),
  submitNannyRequest: (...args: unknown[]) => submitNannyRequest(...args),
  makeNannyId: () => 'nanny-posted',
}));

vi.mock('./analytics', () => ({
  track: vi.fn(),
}));

const { NanniesPanel } = await import('./NannySearch');

const desktopMatchMedia = window.matchMedia;

function mockCompactScreen() {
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
}

beforeEach(() => {
  shared.value = false;
  fetchCheckedNannies.mockResolvedValue(null);
  submitNanny.mockResolvedValue(false);
  submitNannyRequest.mockResolvedValue(false);
});

afterEach(() => {
  window.matchMedia = desktopMatchMedia;
});

describe('панель нянь', () => {
  it('показывает примеры и не отдаёт контакт', async () => {
    render(<NanniesPanel />);
    expect(await screen.findByRole('heading', { name: 'Анна' })).toBeInTheDocument();
    expect(screen.getAllByText('пример анкеты').length).toBeGreaterThan(0);
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
  });

  it('фильтр по району оставляет нужную анкету', async () => {
    const user = userEvent.setup();
    render(<NanniesPanel />);
    await screen.findByRole('heading', { name: 'Анна' });
    await user.selectOptions(screen.getByLabelText('Район'), 'Советский');
    expect(screen.getByRole('heading', { name: 'Мария' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Анна' })).not.toBeInTheDocument();
  });

  it('заявка без контакта не сохраняется', async () => {
    const user = userEvent.setup();
    render(<NanniesPanel />);
    await screen.findByRole('heading', { name: 'Анна' });
    await user.type(screen.getByLabelText('Ваше имя'), 'Мама');
    await user.click(screen.getByRole('button', { name: 'Сохранить текст заявки' }));
    expect(screen.getByText('Укажите имя, город и как с вами связаться.')).toBeInTheDocument();
    expect(localStorage.getItem('mama-nanny-request-demo-anna')).toBeNull();
  });

  it('без облака заявка остаётся в браузере', async () => {
    const user = userEvent.setup();
    render(<NanniesPanel />);
    await screen.findByRole('heading', { name: 'Анна' });
    await user.type(screen.getByLabelText('Ваше имя'), 'Мама');
    await user.type(screen.getByLabelText('Телефон или Telegram'), 'tg:@mama');
    await user.click(screen.getByRole('button', { name: 'Сохранить текст заявки' }));
    expect(localStorage.getItem('mama-nanny-request-demo-anna')).toContain('Мама');
    expect(screen.getByText(/Няня: Анна/)).toBeInTheDocument();
    expect(submitNannyRequest).not.toHaveBeenCalled();
  });

  it('с облаком заявка уходит команде, а не няне', async () => {
    shared.value = true;
    submitNannyRequest.mockResolvedValue(true);
    const user = userEvent.setup();
    render(<NanniesPanel />);
    await screen.findByRole('heading', { name: 'Анна' });
    await user.type(screen.getByLabelText('Ваше имя'), 'Мама');
    await user.type(screen.getByLabelText('Телефон или Telegram'), 'tg:@mama');
    await user.click(screen.getByRole('button', { name: 'Отправить заявку' }));
    expect(submitNannyRequest).toHaveBeenCalledWith(
      expect.objectContaining({ nannyId: 'demo-anna', city: 'Казань', contact: 'tg:@mama' }),
    );
    expect(await screen.findByText(/Заявку отправили команде/)).toBeInTheDocument();
    expect(screen.queryByText(/няня уже получила/i)).not.toBeInTheDocument();
  });

  it('новая анкета не появляется в поиске', async () => {
    const user = userEvent.setup();
    render(<NanniesPanel />);
    await screen.findByRole('heading', { name: 'Анна' });
    await user.click(screen.getByRole('button', { name: 'Оставить анкету' }));
    await user.type(screen.getByLabelText('Имя'), 'Светлана');
    await user.type(screen.getByLabelText('Телефон или Telegram'), 'tg:@nanny');
    await user.type(screen.getByLabelText('О себе'), 'Сижу с детьми после сада.');
    await user.click(screen.getByRole('button', { name: 'Сохранить анкету' }));
    expect(await screen.findByText(/В поиск она попадёт после проверки/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Найти няню' }));
    expect(screen.queryByRole('heading', { name: 'Светлана' })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('mama-nannies') ?? '[]')[0]).toMatchObject({
      name: 'Светлана',
      checked: false,
    });
  });

  it('проверенная анкета из облака встаёт перед примерами', async () => {
    shared.value = true;
    fetchCheckedNannies.mockResolvedValue([
      {
        id: 'live-1',
        name: 'Живая',
        city: 'Казань',
        district: 'Вахитовский',
        ages: ['1-3'],
        schedule: ['day'],
        rate: 430,
        experienceYears: 2,
        duties: ['сад'],
        about: 'проверена',
        demo: false,
        checked: true,
      },
    ]);
    render(<NanniesPanel />);
    expect(await screen.findByRole('heading', { name: 'Живая' })).toBeInTheDocument();
    expect(screen.getAllByText('Проверена').length).toBeGreaterThan(0);
    expect(screen.getAllByText('пример анкеты').length).toBeGreaterThan(0);
  });

  it('на телефоне сначала список, карточку открывают нажатием', async () => {
    mockCompactScreen();
    const user = userEvent.setup();
    render(<NanniesPanel />);
    expect(await screen.findByRole('button', { name: /Анна/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Анна' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Район')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Фильтры' }));
    expect(screen.getByLabelText('Район')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Анна/ }));
    expect(screen.getByRole('heading', { name: 'Анна' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'К списку' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'К списку' }));
    expect(screen.queryByRole('heading', { name: 'Анна' })).not.toBeInTheDocument();
  });
});

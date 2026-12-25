import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakePeer } from './test/fakePeer';

const shared = { value: false };

vi.mock('peerjs', () => ({ default: FakePeer }));

vi.mock('./backend', () => ({
  backendConfigured: () => shared.value,
  fetchChatMessages: vi.fn().mockResolvedValue([]),
  sendChatMessage: vi.fn().mockResolvedValue(true),
  chatSenderKey: () => 'senderkey1',
}));

vi.mock('./analytics', () => ({
  track: vi.fn(),
}));

const { ChatPanel } = await import('./Chat');

beforeEach(() => {
  shared.value = false;
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  window.history.replaceState({}, '', '/');
});

describe('чат', () => {
  it('повторно открытый чат показывает уже введённое имя', async () => {
    const user = userEvent.setup();
    const first = render(<ChatPanel />);
    await user.type(screen.getByLabelText('Имя в чате'), 'Мама');
    first.unmount();
    render(<ChatPanel />);
    expect(screen.getByLabelText('Имя в чате')).toHaveValue('Мама');
  });

  it('без имени не входит', async () => {
    const user = userEvent.setup();
    render(<ChatPanel />);
    await user.click(screen.getByRole('button', { name: 'Создать комнату' }));
    await user.click(screen.getByRole('button', { name: 'Войти в чат' }));
    expect(screen.getByText('Напишите, как вас показать в чате.')).toBeInTheDocument();
  });

  it('чужой код не принимает, когда есть общее хранилище', async () => {
    shared.value = true;
    const user = userEvent.setup();
    render(<ChatPanel />);
    await user.type(screen.getByLabelText('Имя в чате'), 'Мама');
    await user.click(screen.getByLabelText('Я захожу по ссылке'));
    await user.type(screen.getByLabelText('Код комнаты'), 'bad');
    await user.click(screen.getByRole('button', { name: 'Войти в чат' }));
    expect(screen.getByText('Нужен код комнаты вида MamaChat-... или MamaKabinet-...')).toBeInTheDocument();
  });

  it('комнату занятия второй раз не занимает', async () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const user = userEvent.setup();
    render(<ChatPanel />);
    await user.type(screen.getByLabelText('Имя в чате'), 'Мама');
    await user.click(screen.getByLabelText('Я создаю комнату'));
    await user.click(screen.getByRole('button', { name: 'Войти в чат' }));
    expect(await screen.findByText('занятие')).toBeInTheDocument();
    expect(await screen.findByText(/Подключаемся к чату|Ждём собеседника|Подключаем чат/)).toBeInTheDocument();
  });

  it('сообщение и реакция сохраняются в браузере', async () => {
    window.history.replaceState({}, '', '/?chat=MamaChat-abc12');
    const user = userEvent.setup();
    render(<ChatPanel />);
    await user.type(screen.getByLabelText('Имя в чате'), 'Мама');
    await user.click(screen.getByRole('button', { name: 'Войти в чат' }));
    expect(await screen.findByLabelText('Сообщение')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Сообщение'), 'привет');
    await user.click(screen.getByRole('button', { name: 'Отправить' }));
    expect(await screen.findByText('привет')).toBeInTheDocument();
    await user.click(within(screen.getByRole('group', { name: 'Реакции' })).getByRole('button', { name: '👍' }));
    expect(await screen.findByText('реакция 👍')).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem('mama-chat-MamaChat-abc12') ?? '[]') as Array<{ text: string }>;
    expect(saved.map((item) => item.text)).toEqual(['привет', 'реакция 👍']);
  });

  it('после повторного входа видна сохранённая история', async () => {
    window.history.replaceState({}, '', '/?chat=MamaChat-abc12');
    localStorage.setItem(
      'mama-chat-MamaChat-abc12',
      JSON.stringify([{ id: 'hist1', name: 'Мама', text: 'вчерашнее', at: 1_700_000_000_000 }]),
    );
    const user = userEvent.setup();
    render(<ChatPanel />);
    await user.type(screen.getByLabelText('Имя в чате'), 'Мама');
    await user.click(screen.getByRole('button', { name: 'Войти в чат' }));
    expect(await screen.findByText('вчерашнее')).toBeInTheDocument();
  });
});

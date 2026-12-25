import { describe, expect, it, vi } from 'vitest';
import { handleTelegramUpdate, matchesNeed, normalizeBindCode, notifySpecialist, pingSiteRequest } from './careBot.js';

function memoryBot() {
  const sessions = new Map();
  const sent = [];
  const requests = new Map();
  const profiles = new Map();
  const rpc = vi.fn(async (action, payload) => {
    if (action === 'load_session') {
      return sessions.get(payload.chat_id) || { chat_id: payload.chat_id, role: '', step: 'start', draft: {} };
    }
    if (action === 'save_session') {
      sessions.set(payload.chat_id, payload);
      return { ok: true };
    }
    if (action === 'search') {
      const items = [
        {
          id: 'nanny-liveboth01',
          name: 'Ирина',
          city: 'Казань',
          district: 'Вахитовский',
          rate: 500,
          about: 'сидит и ведёт занятие',
          kind: 'both',
          checked: true,
        },
      ].filter((item) => matchesNeed(item.kind, payload.need) && (!payload.district || item.district === payload.district));
      return { items };
    }
    if (action === 'create_request') {
      const id = '11111111-1111-4111-8111-111111111111';
      requests.set(id, { ...payload, id, status: 'new' });
      return {
        ok: true,
        id,
        status: 'new',
        specialist_chat_id: '200',
        specialist_name: 'Ирина',
        kind: 'both',
        need: payload.need,
        mom_name: payload.mom_name,
        city: payload.city,
        district: 'Вахитовский',
      };
    }
    if (action === 'mark_request_sent') {
      return { ok: true };
    }
    if (action === 'submit_profile') {
      profiles.set(payload.chat_id, payload);
      return { ok: true, id: 'nanny-newprofile1' };
    }
    if (action === 'bind_specialist') {
      return { ok: payload.contact === 'МК-TEST01' };
    }
    if (action === 'specialist_by_chat') {
      const profile = profiles.get(payload.chat_id);
      if (!profile) return { found: false };
      return { found: true, name: profile.name, kind: profile.kind, checked: false, available: true };
    }
    if (action === 'answer_request') {
      const row = requests.get(payload.id);
      if (!row) return { ok: false };
      if (payload.answer === 'take') {
        return {
          ok: true,
          status: 'taken',
          parent_chat_id: row.chat_id,
          parent_contact: 'telegram',
          mom_name: row.mom_name,
          room: 'MamaKabinet-abcd1234',
          need: row.need,
        };
      }
      if (payload.answer === 'decline') {
        return { ok: true, status: 'declined', parent_chat_id: row.chat_id, mom_name: row.mom_name };
      }
      return { ok: true, status: 'clarify', parent_chat_id: row.chat_id, note: payload.note };
    }
    if (action === 'parent_reply') {
      return {
        ok: true,
        id: '11111111-1111-4111-8111-111111111111',
        specialist_chat_id: '200',
        text: payload.text,
      };
    }
    return { ok: false };
  });

  return {
    sent,
    deps: {
      rpc,
      ready: true,
      publicUrl: 'https://mamin-kabinet.pages.dev/',
      send: async (chatId, text, markup) => {
        sent.push({ chatId: String(chatId), text, markup });
        return true;
      },
      answer: async () => {},
    },
  };
}

describe('бот помощи', () => {
  it('на старте предлагает поиск или анкету', async () => {
    const bot = memoryBot();
    await handleTelegramUpdate({ message: { chat: { id: 100 }, from: { first_name: 'Мама' }, text: '/start' } }, bot.deps);
    expect(bot.sent[0].text).toContain('найти помощь');
    expect(JSON.stringify(bot.sent[0].markup)).toContain('Ищу помощь');
    expect(JSON.stringify(bot.sent[0].markup)).toContain('role:parent');
    expect(JSON.stringify(bot.sent[0].markup)).toContain('role:specialist');
  });

  it('родитель находит проверенного человека и не видит контакт до ответа', async () => {
    const bot = memoryBot();
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:parent', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 100 }, from: { first_name: 'Мама' }, text: 'Оля' } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'need:both', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '3', data: 'age:3-7', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '4', data: 'district:Вахитовский', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } }, bot.deps);
    const card = bot.sent.find((item) => item.text.includes('Ирина'));
    expect(card?.text).toContain('Проверена');
    expect(card?.text).not.toMatch(/telegram|телефон|@/i);
    await handleTelegramUpdate(
      { callback_query: { id: '5', data: 'pick:nanny-liveboth01', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } },
      bot.deps,
    );
    const ping = bot.sent.find((item) => item.chatId === '200');
    expect(ping?.text).toContain('Новая заявка');
    expect(ping?.text).toContain('Оля');
    expect(ping?.text).toContain('Контакт родителя придёт после кнопки Беру');
    expect(ping?.text).not.toContain('telegram');
    expect(bot.deps.rpc).toHaveBeenCalledWith('mark_request_sent', { id: '11111111-1111-4111-8111-111111111111' });
    expect(bot.sent.some((item) => item.chatId === '100' && item.text.includes('Заявку передали специалисту'))).toBe(true);
  });

  it('специалист заполняет анкету кнопками', async () => {
    const bot = memoryBot();
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:specialist', from: { first_name: 'Ира' }, message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'profile:new', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 200 }, text: 'Ирина' } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '3', data: 'kind:both', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '4', data: 'district:Советский', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '5', data: 'sage:3-7', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '6', data: 'sage:done', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 200 }, text: 'Сижу с детьми и веду занятие.' } }, bot.deps);
    expect(bot.deps.rpc).toHaveBeenCalledWith(
      'submit_profile',
      expect.objectContaining({ name: 'Ирина', kind: 'both', district: 'Советский', chat_id: '200' }),
    );
    expect(bot.sent.at(-1).text).toContain('на проверку');
  });

  it('после Беру родителю приходит ссылка занятия, специалисту контакт', async () => {
    const bot = memoryBot();
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:parent', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 100 }, text: 'Оля' } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'need:lesson', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '3', data: 'age:3-7', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '4', data: 'district:Вахитовский', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '5', data: 'pick:nanny-liveboth01', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate(
      { callback_query: { id: '6', data: 'take:11111111-1111-4111-8111-111111111111', message: { chat: { id: 200 } } } },
      bot.deps,
    );
    expect(bot.sent.some((item) => item.chatId === '200' && item.text.includes('Контакт родителя: родитель пишет в этом боте'))).toBe(true);
    expect(bot.sent.some((item) => item.chatId === '100' && item.text.includes('https://mamin-kabinet.pages.dev/?room=MamaKabinet-abcd1234'))).toBe(
      true,
    );
  });

  it('не шлёт заявку без чата специалиста', async () => {
    const send = vi.fn();
    expect(await notifySpecialist({ send }, { ok: true, id: '1' })).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('если Telegram не принял заявку, родителю не пишут что специалист её получил', async () => {
    const bot = memoryBot();
    bot.deps.send = async (chatId, text, markup) => {
      bot.sent.push({ chatId: String(chatId), text, markup });
      return String(chatId) !== '200';
    };
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:parent', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 100 }, text: 'Оля' } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'need:sit', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '3', data: 'age:3-7', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '4', data: 'district:Вахитовский', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '5', data: 'pick:nanny-liveboth01', message: { chat: { id: 100 } } } }, bot.deps);
    expect(bot.sent.some((item) => item.chatId === '100' && item.text.includes('Заявку взяла команда'))).toBe(true);
    expect(bot.sent.some((item) => item.chatId === '100' && item.text.includes('Заявку передали специалисту'))).toBe(false);
    expect(bot.deps.rpc).not.toHaveBeenCalledWith('mark_request_sent', expect.anything());
  });

  it('Не могу пишет родителю в боте', async () => {
    const bot = memoryBot();
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:parent', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 100 }, text: 'Оля' } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'need:sit', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '3', data: 'age:3-7', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '4', data: 'district:Вахитовский', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '5', data: 'pick:nanny-liveboth01', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate(
      { callback_query: { id: '6', data: 'no:11111111-1111-4111-8111-111111111111', message: { chat: { id: 200 } } } },
      bot.deps,
    );
    expect(bot.sent.some((item) => item.chatId === '100' && item.text.includes('не может взять заявку'))).toBe(true);
  });

  it('чужой контакт telegram к анкете не привязывает', async () => {
    const bot = memoryBot();
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:specialist', message: { chat: { id: 300 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'profile:bind', message: { chat: { id: 300 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 300 }, text: 'telegram' } }, bot.deps);
    expect(bot.sent.at(-1).text).toContain('Такой код не нашла');
    await handleTelegramUpdate({ message: { chat: { id: 300 }, text: 'MK-TEST01' } }, bot.deps);
    expect(bot.sent.at(-1).text).toContain('Анкету привязали');
  });

  it('анкету с сайта привязывает код', async () => {
    const bot = memoryBot();
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:specialist', message: { chat: { id: 300 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'profile:bind', message: { chat: { id: 300 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 300 }, text: 'МК-TEST01' } }, bot.deps);
    expect(bot.sent.at(-1).text).toContain('Анкету привязали');
  });

  it('заявка с сайта уходит специалисту без свободного текста родителя', async () => {
    const bot = memoryBot();
    bot.deps.rpc = vi.fn(async (action, payload) => {
      if (action === 'site_request_ping') {
        return {
          ok: true,
          id: '11111111-1111-4111-8111-111111111111',
          specialist_chat_id: '200',
          mom_name: payload.mom_name,
          city: 'Казань',
          district: 'Вахитовский',
          need: 'sit',
        };
      }
      if (action === 'mark_request_sent') return { ok: true };
      return { ok: false };
    });
    expect(await pingSiteRequest(bot.deps, 'nanny-liveboth01', { mom_name: 'Оля', contact: '7900' })).toBe(true);
    expect(bot.sent[0].text).toContain('Оля');
    expect(bot.sent[0].text).not.toMatch(/7900|телефон/i);
    expect(bot.deps.rpc).toHaveBeenCalledWith('mark_request_sent', { id: '11111111-1111-4111-8111-111111111111' });
  });

  it('латинский код анкеты приводит к виду МК', () => {
    expect(normalizeBindCode('mk-test01')).toBe('МК-TEST01');
  });

  it('если вопрос не дошёл до родителя, специалисту не пишут что он ушёл', async () => {
    const bot = memoryBot();
    bot.deps.send = async (chatId, text, markup) => {
      bot.sent.push({ chatId: String(chatId), text, markup });
      return String(chatId) !== '100';
    };
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:parent', from: { first_name: 'Мама' }, message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 100 }, text: 'Оля' } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'need:sit', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '3', data: 'age:3-7', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '4', data: 'district:Вахитовский', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '5', data: 'pick:nanny-liveboth01', message: { chat: { id: 100 } } } }, bot.deps);
    await handleTelegramUpdate(
      { callback_query: { id: '6', data: 'ask:11111111-1111-4111-8111-111111111111', message: { chat: { id: 200 } } } },
      bot.deps,
    );
    await handleTelegramUpdate({ message: { chat: { id: 200 }, text: 'Когда удобно?' } }, bot.deps);
    expect(bot.sent.some((item) => item.chatId === '200' && item.text.includes('Вопрос взяла команда'))).toBe(true);
    expect(bot.sent.some((item) => item.chatId === '200' && item.text.includes('Вопрос ушёл родителю'))).toBe(false);
  });

  it('у заполненной анкеты остаётся кнопка привязки с сайта', async () => {
    const bot = memoryBot();
    await handleTelegramUpdate({ callback_query: { id: '1', data: 'role:specialist', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '2', data: 'profile:new', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 200 }, text: 'Ирина' } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '3', data: 'kind:both', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '4', data: 'district:Советский', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '5', data: 'sage:3-7', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '6', data: 'sage:done', message: { chat: { id: 200 } } } }, bot.deps);
    await handleTelegramUpdate({ message: { chat: { id: 200 }, text: 'Сижу с детьми и веду занятие.' } }, bot.deps);
    await handleTelegramUpdate({ callback_query: { id: '7', data: 'role:specialist', message: { chat: { id: 200 } } } }, bot.deps);
    expect(JSON.stringify(bot.sent.at(-1).markup)).toContain('profile:bind');
  });
});

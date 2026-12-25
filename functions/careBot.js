const KIND_LABEL = {
  nanny: 'Няня',
  therapist: 'Логопед',
  both: 'Няня-логопед',
};

const AGE_LABEL = {
  '0-1': 'до 1 года',
  '1-3': '1-3 года',
  '3-7': '3-7 лет',
  '7+': 'школьник',
};

const NEED_LABEL = {
  sit: 'Сидеть с ребёнком',
  lesson: 'Занятие',
  both: 'И сидеть, и занятие',
};

const DISTRICTS = ['Вахитовский', 'Советский', 'Приволжский', 'Ново-Савиновский', 'Кировский', 'Московский'];

function keyboard(rows) {
  return { inline_keyboard: rows.map((row) => row.map((item) => ({ text: item.text, callback_data: item.data }))) };
}

function chunk(items, size) {
  const rows = [];
  for (let index = 0; index < items.length; index += size) rows.push(items.slice(index, index + size));
  return rows;
}

export function kindLabel(kind) {
  return KIND_LABEL[kind] || KIND_LABEL.nanny;
}

export function matchesNeed(kind, need) {
  if (!need) return true;
  if (need === 'both') return kind === 'both';
  if (need === 'sit') return kind === 'nanny' || kind === 'both';
  if (need === 'lesson') return kind === 'therapist' || kind === 'both';
  return true;
}

function startKeyboard() {
  return keyboard([
    [{ text: 'Ищу помощь', data: 'role:parent' }],
    [{ text: 'Я специалист', data: 'role:specialist' }],
  ]);
}

function parentNeedKeyboard() {
  return keyboard([
    [{ text: NEED_LABEL.sit, data: 'need:sit' }],
    [{ text: NEED_LABEL.lesson, data: 'need:lesson' }],
    [{ text: NEED_LABEL.both, data: 'need:both' }],
  ]);
}

function ageKeyboard() {
  return keyboard(chunk(Object.entries(AGE_LABEL).map(([id, text]) => ({ text, data: `age:${id}` })), 2));
}

function districtKeyboard() {
  return keyboard([
    ...chunk(DISTRICTS.map((item) => ({ text: item, data: `district:${item}` })), 2),
    [{ text: 'Весь город', data: 'district:' }],
  ]);
}

function specialistKindKeyboard() {
  return keyboard([
    [{ text: KIND_LABEL.nanny, data: 'kind:nanny' }],
    [{ text: KIND_LABEL.therapist, data: 'kind:therapist' }],
    [{ text: KIND_LABEL.both, data: 'kind:both' }],
  ]);
}

function specialistMenu(profile) {
  const rows = [];
  if (!profile.found) rows.push([{ text: 'Заполнить анкету', data: 'profile:new' }]);
  rows.push([{ text: 'Привязать анкету с сайта', data: 'profile:bind' }]);
  if (profile.found) rows.push([{ text: profile.available ? 'Занята на этой неделе' : 'Свободна', data: 'avail:toggle' }]);
  return keyboard(rows);
}

export function normalizeBindCode(text) {
  let value = String(text || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  value = value.replace(/^MK-?/, 'МК-').replace(/^МК(?!-)/, 'МК-');
  if (!value.startsWith('МК-') && /^[A-Z0-9]{6,12}$/.test(value)) value = `МК-${value}`;
  return value.slice(0, 16);
}

function cardText(item) {
  return [
    `${item.name} · ${kindLabel(item.kind)}`,
    'Проверена',
    `${item.city}, ${item.district}`,
    `${item.rate} ₽/час`,
    item.about,
  ].join('\n');
}

function requestKeyboard(id) {
  return keyboard([
    [
      { text: 'Беру', data: `take:${id}` },
      { text: 'Не могу', data: `no:${id}` },
    ],
    [{ text: 'Уточнить', data: `ask:${id}` }],
  ]);
}

async function reply(deps, chatId, text, markup) {
  await deps.send(chatId, text, markup);
}

export async function notifySpecialist(deps, ping) {
  if (!ping?.ok || !ping.specialist_chat_id) return false;
  const text = [
    'Новая заявка',
    `${ping.mom_name || 'Родитель'}, ${ping.city || ''}, ${ping.district || ''}`.replace(/, ,/g, ','),
    NEED_LABEL[ping.need] || NEED_LABEL.sit,
    'Когда удобно, напишет родитель.',
    'Контакт родителя придёт после кнопки Беру.',
  ].join('\n');
  const delivered = await deps.send(ping.specialist_chat_id, text, requestKeyboard(ping.id));
  if (delivered === false) return false;
  if (deps.rpc && ping.id) await deps.rpc('mark_request_sent', { id: ping.id });
  return true;
}

export async function pingSiteRequest(deps, nannyId, match = {}) {
  if (!deps.ready || !deps.rpc || !nannyId) return false;
  const ping = await deps.rpc('site_request_ping', {
    nanny_id: nannyId,
    mom_name: match.mom_name || '',
    contact: match.contact || '',
  });
  return notifySpecialist(deps, ping);
}

async function save(deps, session) {
  await deps.rpc('save_session', session);
}

async function showStart(deps, chatId, name) {
  await save(deps, { chat_id: chatId, role: '', step: 'role', draft: { name } });
  await reply(
    deps,
    chatId,
    `${name ? `${name}, здравствуйте.` : 'Здравствуйте.'} Я бот Маминого кабинета. Можно найти помощь или оставить анкету специалиста.`,
    startKeyboard(),
  );
}

async function showMatches(deps, chatId, session) {
  const result = await deps.rpc('search', {
    city: session.draft.city || 'Казань',
    district: session.draft.district || '',
    age: session.draft.age || '',
    need: session.draft.need || 'sit',
  });
  const items = Array.isArray(result?.items) ? result.items : [];
  if (!items.length) {
    await save(deps, { ...session, step: 'need' });
    await reply(
      deps,
      chatId,
      'По этим условиям свободных проверенных людей сейчас нет. Можно выбрать другую задачу или написать в поддержку @idea_elina.',
      parentNeedKeyboard(),
    );
    return;
  }
  await save(deps, { ...session, step: 'pick', draft: { ...session.draft, items } });
  await reply(deps, chatId, 'Вот кто сейчас свободен и уже проверен.');
  for (const item of items) {
    await reply(deps, chatId, cardText(item), keyboard([[{ text: 'Хочу этого человека', data: `pick:${item.id}` }]]));
  }
}

async function handleParentText(deps, chatId, session, text) {
  if (session.step === 'clarify_wait') {
    const replyResult = await deps.rpc('parent_reply', { chat_id: chatId, text });
    if (!replyResult?.ok) {
      await reply(deps, chatId, 'Сейчас нет вопроса от специалиста. Можно снова нажать Ищу помощь.', startKeyboard());
      return;
    }
    let delivered = false;
    if (replyResult.specialist_chat_id) {
      delivered =
        (await deps.send(
          replyResult.specialist_chat_id,
          `Родитель уточнил: ${replyResult.text}`,
          requestKeyboard(replyResult.id),
        )) !== false;
      if (delivered) await deps.rpc('mark_request_sent', { id: replyResult.id });
    }
    await save(deps, { ...session, step: 'pick' });
    await reply(
      deps,
      chatId,
      delivered ? 'Передала уточнение специалисту.' : 'Уточнение взяла команда. Специалисту его передадут после проверки связи.',
    );
    return;
  }
  if (session.step === 'parent_name') {
    const name = text.slice(0, 80);
    await save(deps, { ...session, step: 'need', draft: { ...session.draft, name } });
    await reply(deps, chatId, 'Что нужно?', parentNeedKeyboard());
  }
}

async function handleSpecialistText(deps, chatId, session, text) {
  if (session.step === 'ask_name') {
    await save(deps, { ...session, step: 'ask_kind', draft: { ...session.draft, name: text.slice(0, 80) } });
    await reply(deps, chatId, 'Кто вы?', specialistKindKeyboard());
    return;
  }
  if (session.step === 'ask_about') {
    const draft = { ...session.draft, about: text.slice(0, 2000), chat_id: chatId, contact: session.draft.contact || `bot:${chatId}` };
    const saved = await deps.rpc('submit_profile', draft);
    if (!saved?.ok) {
      await reply(deps, chatId, 'Не получилось сохранить анкету. Напишите о себе ещё раз одним сообщением.');
      return;
    }
    await save(deps, { ...session, role: 'specialist', step: 'ready', draft: { ...draft, id: saved?.id } });
    await reply(
      deps,
      chatId,
      'Анкету отправили на проверку. В поиск она попадёт после проверки. Когда вас проверят, можно включить Свободна.',
      specialistMenu({ found: true, available: true }),
    );
    return;
  }
  if (session.step === 'ask_clarify') {
    const result = await deps.rpc('answer_request', {
      id: session.draft.request_id,
      chat_id: chatId,
      answer: 'clarify',
      note: text.slice(0, 500),
    });
    if (result?.ok && result.parent_chat_id) {
      const delivered =
        (await deps.send(result.parent_chat_id, `Специалист просит уточнить: ${text.slice(0, 500)}\nНапишите ответ сюда.`)) !== false;
      if (delivered) {
        await deps.rpc('save_session', {
          chat_id: result.parent_chat_id,
          role: 'parent',
          step: 'clarify_wait',
          draft: { request_id: session.draft.request_id },
        });
        await save(deps, { ...session, step: 'ready', draft: {} });
        await reply(deps, chatId, 'Вопрос ушёл родителю.');
        return;
      }
      await save(deps, { ...session, step: 'ready', draft: {} });
      await reply(deps, chatId, 'Вопрос взяла команда. Родителю его передадут после проверки связи.');
      return;
    }
    await save(deps, { ...session, step: 'ready', draft: {} });
    await reply(
      deps,
      chatId,
      result?.ok
        ? 'Родитель оставил заявку на сайте. Чтобы уточнить детали, нажмите Беру, тогда откроется контакт.'
        : 'Не получилось отправить вопрос.',
    );
    return;
  }
  if (session.step === 'bind_contact') {
    const tries = Number(session.draft.bind_tries || 0) + 1;
    const bound = await deps.rpc('bind_specialist', { chat_id: chatId, contact: normalizeBindCode(text) });
    if (bound?.ok) {
      await save(deps, { ...session, step: 'ready', draft: {} });
      await reply(deps, chatId, 'Анкету привязали к этому чату.', specialistMenu({ found: true, available: true }));
      return;
    }
    if (tries >= 5) {
      await save(deps, { ...session, step: 'ready', draft: {} });
      await reply(deps, chatId, 'Код несколько раз не подошёл. Можно заполнить анкету здесь или попросить код у команды.', specialistMenu({ found: false, available: true }));
      return;
    }
    await save(deps, { ...session, step: 'bind_contact', draft: { ...session.draft, bind_tries: tries } });
    await reply(deps, chatId, 'Такой код не нашла. Пришлите код ещё раз.');
  }
}

export async function handleTelegramUpdate(update, deps) {
  const callback = update.callback_query;
  const chatId = String(callback?.message?.chat?.id || update.message?.chat?.id || '');
  if (!chatId) return { ok: false };
  if (callback?.id) await deps.answer(callback.id);

  const fromName = String(callback?.from?.first_name || update.message?.from?.first_name || '').trim();
  const username = String(callback?.from?.username || update.message?.from?.username || '').trim();
  const parentContact = username ? `@${username}` : 'telegram';
  const session = (await deps.rpc('load_session', { chat_id: chatId })) || { chat_id: chatId, role: '', step: 'start', draft: {} };
  session.draft = session.draft && typeof session.draft === 'object' ? session.draft : {};

  const text = String(update.message?.text || '').trim();
  const data = String(callback?.data || '');

  if (text === '/start' || text === '/help') {
    await showStart(deps, chatId, fromName);
    return { ok: true };
  }

  if (data === 'role:parent') {
    await save(deps, { chat_id: chatId, role: 'parent', step: 'parent_name', draft: { name: fromName, contact: parentContact } });
    await reply(deps, chatId, 'Как к вам обращаться? Можно просто отправить имя.');
    return { ok: true };
  }

  if (data === 'role:specialist') {
    const profile = await deps.rpc('specialist_by_chat', { chat_id: chatId });
    await save(deps, { chat_id: chatId, role: 'specialist', step: 'ready', draft: {} });
    if (profile?.found) {
      const status = profile.checked ? 'Вас уже проверили.' : 'Анкета ещё на проверке.';
      await reply(
        deps,
        chatId,
        `${profile.name}, ${kindLabel(profile.kind)}. ${status}`,
        specialistMenu(profile),
      );
    } else {
      await reply(
        deps,
        chatId,
        'Можно заполнить анкету здесь или привязать анкету с сайта.',
        keyboard([
          [{ text: 'Заполнить анкету', data: 'profile:new' }],
          [{ text: 'Привязать анкету с сайта', data: 'profile:bind' }],
        ]),
      );
    }
    return { ok: true };
  }

  if (data.startsWith('need:')) {
    const need = data.slice(5);
    await save(deps, { ...session, role: 'parent', step: 'age', draft: { ...session.draft, need, city: 'Казань' } });
    await reply(deps, chatId, 'Сколько лет ребёнку?', ageKeyboard());
    return { ok: true };
  }

  if (data.startsWith('age:')) {
    const age = data.slice(4);
    await save(deps, { ...session, step: 'district', draft: { ...session.draft, age } });
    await reply(deps, chatId, 'Какой район удобен?', districtKeyboard());
    return { ok: true };
  }

  if (session.role === 'specialist' && session.step === 'ask_district' && data.startsWith('district:')) {
    const district = data.slice(9) || 'Вахитовский';
    await save(deps, {
      ...session,
      step: 'ask_age',
      draft: { ...session.draft, district, ages: [], schedule: ['day', 'evening'] },
    });
    await reply(deps, chatId, 'С каким возрастом работаете? Можно выбрать несколько, затем нажмите Дальше.', keyboard([
      ...chunk(Object.entries(AGE_LABEL).map(([id, label]) => ({ text: label, data: `sage:${id}` })), 2),
      [{ text: 'Дальше', data: 'sage:done' }],
    ]));
    return { ok: true };
  }

  if (data.startsWith('district:') && session.role === 'parent') {
    const district = data.slice(9);
    const next = { ...session, step: 'pick', draft: { ...session.draft, district } };
    await showMatches(deps, chatId, next);
    return { ok: true };
  }

  if (data.startsWith('pick:')) {
    const nannyId = data.slice(5);
    const created = await deps.rpc('create_request', {
      nanny_id: nannyId,
      chat_id: chatId,
      mom_name: session.draft.name || fromName || 'Родитель',
      contact: session.draft.contact || parentContact,
      city: session.draft.city || 'Казань',
      need: session.draft.need || 'sit',
      note: NEED_LABEL[session.draft.need] || '',
    });
    if (!created?.ok) {
      await reply(deps, chatId, 'Этого человека сейчас нельзя выбрать. Посмотрите другие карточки.');
      return { ok: true };
    }
    const delivered = await notifySpecialist(deps, created);
    await reply(
      deps,
      chatId,
      delivered
        ? 'Заявку передали специалисту. Когда человек ответит, я напишу сюда.'
        : 'Заявку взяла команда. Специалисту её передадут после проверки связи.',
    );
    return { ok: true };
  }

  if (data === 'profile:new') {
    await save(deps, { chat_id: chatId, role: 'specialist', step: 'ask_name', draft: { contact: `bot:${chatId}` } });
    await reply(deps, chatId, 'Как вас зовут?');
    return { ok: true };
  }

  if (data === 'profile:bind') {
    await save(deps, {
      chat_id: chatId,
      role: 'specialist',
      step: 'bind_contact',
      draft: { bind_tries: Number(session.draft.bind_tries || 0) },
    });
    await reply(deps, chatId, 'Пришлите код анкеты с сайта. Он вида МК-XXXXXXXXXX.');
    return { ok: true };
  }

  if (data.startsWith('kind:')) {
    await save(deps, { ...session, step: 'ask_district', draft: { ...session.draft, kind: data.slice(5), city: 'Казань' } });
    await reply(deps, chatId, 'В каком районе вы работаете?', districtKeyboard());
    return { ok: true };
  }

  if (data.startsWith('sage:')) {
    const value = data.slice(5);
    const ages = Array.isArray(session.draft.ages) ? [...session.draft.ages] : [];
    if (value !== 'done' && !ages.includes(value)) ages.push(value);
    if (value !== 'done') {
      await save(deps, { ...session, draft: { ...session.draft, ages } });
      await reply(deps, chatId, `Возраст: ${ages.map((item) => AGE_LABEL[item]).join(', ') || 'пока пусто'}. Можно добавить ещё или нажать Дальше.`);
      return { ok: true };
    }
    if (!ages.length) ages.push('3-7');
    await save(deps, { ...session, step: 'ask_about', draft: { ...session.draft, ages, rate: 450 } });
    await reply(deps, chatId, 'Коротко напишите о себе одним сообщением.');
    return { ok: true };
  }

  if (data === 'avail:toggle') {
    const profile = await deps.rpc('specialist_by_chat', { chat_id: chatId });
    const available = !profile?.available;
    await deps.rpc('set_available', { chat_id: chatId, available });
    await reply(deps, chatId, available ? 'Вас снова видно в поиске.' : 'Новые заявки пока не приходят.', specialistMenu({ ...profile, available, found: true }));
    return { ok: true };
  }

  if (data.startsWith('take:') || data.startsWith('no:') || data.startsWith('ask:')) {
    const [answerKey, id] = data.split(':');
    if (answerKey === 'ask') {
      await save(deps, { ...session, role: 'specialist', step: 'ask_clarify', draft: { request_id: id } });
      await reply(deps, chatId, 'Напишите, что нужно уточнить у родителя.');
      return { ok: true };
    }
    const result = await deps.rpc('answer_request', {
      id,
      chat_id: chatId,
      answer: answerKey === 'take' ? 'take' : 'decline',
    });
    if (!result?.ok) {
      await reply(deps, chatId, 'Эту заявку уже нельзя изменить.');
      return { ok: true };
    }
    if (answerKey === 'take') {
      const contact = result.parent_contact && result.parent_contact !== 'telegram'
        ? result.parent_contact
        : 'родитель пишет в этом боте';
      await reply(deps, chatId, `Заявку взяли. Контакт родителя: ${contact}.`);
      if (result.room) {
        const link = `${deps.publicUrl}?room=${result.room}`;
        await reply(deps, chatId, `Ссылка на занятие: ${link}`);
        if (result.parent_chat_id) await reply(deps, result.parent_chat_id, `Специалист берёт заявку. Ссылка на занятие: ${link}`);
      } else if (result.parent_chat_id) {
        await reply(deps, result.parent_chat_id, 'Специалист берёт заявку. Команда поможет связаться, если нужно.');
      }
    } else if (result.parent_chat_id) {
      await reply(deps, chatId, 'Написали родителю, что сейчас не получится.');
      await reply(deps, result.parent_chat_id, 'Специалист сейчас не может взять заявку. Можно выбрать другого человека.');
    } else {
      await reply(deps, chatId, 'Заявку с сайта отметили. Команда увидит, что сейчас не получится.');
    }
    return { ok: true };
  }

  if (text) {
    if (session.role === 'specialist') await handleSpecialistText(deps, chatId, session, text);
    else await handleParentText(deps, chatId, session, text);
  }
  return { ok: true };
}

export function telegramDeps(env, fetchImpl = fetch) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const secret = String(env.CARE_BOT_SECRET || '').trim();
  const url = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(env.SUPABASE_ANON_KEY || '').trim();
  const publicUrl = String(env.PUBLIC_URL || 'https://mamin-kabinet.pages.dev/').replace(/\/?$/, '/');

  async function rpc(action, payload) {
    const response = await fetchImpl(`${url}/rest/v1/rpc/care_bot`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_secret: secret, p_action: action, p_payload: payload || {} }),
    });
    if (!response.ok) return null;
    return response.json();
  }

  async function send(chatId, text, markup) {
    if (!token) return false;
    const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        reply_markup: markup,
        disable_web_page_preview: true,
      }),
    });
    if (!response.ok) return false;
    try {
      const body = await response.json();
      return body?.ok !== false;
    } catch {
      return true;
    }
  }

  async function answer(id) {
    if (!token) return;
    await fetchImpl(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callback_query_id: id }),
    });
  }

  return { rpc, send, answer, publicUrl, ready: Boolean(token && secret && url && key) };
}

const EVENT_TEXT: Record<string, string> = {
  visit_new: 'Первый заход на сайт',
  visit_return: 'Повторный заход на сайт',
  open_nannies: 'Открыли поиск няни',
  open_call: 'Открыли созвон',
  open_chat: 'Открыли чат',
  submit_booking: 'Оставили запись к логопеду',
  submit_nanny_request: 'Оставили заявку няне',
  submit_nanny: 'Прислали анкету няни',
  save_profile: 'Сохранили карточку в личном кабинете',
  call_join: 'Вошли на занятие',
  call_drop: 'Связь на занятии оборвалась',
  call_reconnect: 'Связь на занятии восстановилась',
  call_fail: 'Созвон не соединился',
  camera_fail: 'Камера или микрофон не включились',
  chat_send: 'Написали в чат',
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function adminChats() {
  return (Deno.env.get('TELEGRAM_ADMIN_CHAT_IDS') ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function alertText(body: { text?: unknown; event?: unknown; lines?: unknown }) {
  if (typeof body.text === 'string' && body.text.trim()) return body.text.trim().slice(0, 3500);
  const event = typeof body.event === 'string' ? body.event : '';
  const title = EVENT_TEXT[event] ?? 'Событие на сайте';
  const lines = Array.isArray(body.lines) ? body.lines.filter((line) => typeof line === 'string') : [];
  return [title, ...lines].join('\n').slice(0, 3500);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false }, 405);
  const secret = Deno.env.get('NOTIFY_SECRET') ?? '';
  if (!secret || req.headers.get('x-notify-secret') !== secret) return json({ ok: false }, 401);

  const token = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
  const chats = adminChats();
  if (!token || chats.length === 0) return json({ ok: false, reason: 'not-configured' });

  let body: { text?: unknown; event?: unknown; lines?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ ok: false }, 400);
  }

  if (body.event === 'visit_return') return json({ ok: true, skipped: true });
  const text = alertText(body);
  const results = await Promise.all(
    chats.map(async (chatId) => {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
      return response.ok;
    }),
  );

  return json({ ok: results.every(Boolean) });
});

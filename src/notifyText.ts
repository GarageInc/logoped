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

export function adminEventText(event: string) {
  return EVENT_TEXT[event] ?? 'Событие на сайте';
}

export function formatAdminAlert(input: { title: string; lines?: string[] }) {
  const lines = [input.title.trim(), ...(input.lines ?? []).map((line) => line.trim()).filter(Boolean)];
  return lines.join('\n').slice(0, 3500);
}

export function isAllowedAdminChat(chatId: string, allowList: string[]) {
  return allowList.includes(chatId.trim());
}

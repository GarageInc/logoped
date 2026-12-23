import { AGE_LABEL, SCHEDULE_LABEL, type ChildAge, type Schedule } from './nannies';
import { isCabinetChatRoom, isLessonRoom } from './rooms';

const EVENT_LABEL: Record<string, string> = {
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

export function eventLabel(event: string) {
  return EVENT_LABEL[event] ?? 'Действие на сайте';
}

export function agesLabel(ages: string[]) {
  return ages.map((age) => AGE_LABEL[age as ChildAge] ?? age).join(', ');
}

export function scheduleLabel(schedule: string[]) {
  return schedule.map((item) => SCHEDULE_LABEL[item as Schedule] ?? item).join(', ');
}

export function roomTitle(room: string) {
  if (isLessonRoom(room)) return 'Занятие с логопедом';
  if (isCabinetChatRoom(room)) return 'Чат кабинета';
  return 'Переписка';
}

export function visitorTitle(visits: number) {
  return visits > 1 ? 'Вернувшийся посетитель' : 'Новый посетитель';
}

export function whenLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || '';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

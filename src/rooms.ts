import { clinic } from './config';

const ROOM_TOKEN = '[A-Za-z0-9_-]+';

export function isLessonRoom(room: string) {
  return new RegExp(`^${clinic.roomPrefix}-${ROOM_TOKEN}$`).test(room) && room.length >= 12 && room.length <= 64;
}

export function isCabinetChatRoom(room: string) {
  return new RegExp(`^${clinic.chatPrefix}-${ROOM_TOKEN}$`).test(room) && room.length >= 12 && room.length <= 64;
}

export function isStoredChatRoom(room: string) {
  return isLessonRoom(room) || isCabinetChatRoom(room);
}

export function roomKindLabel(room: string) {
  if (isLessonRoom(room)) return 'занятие';
  if (isCabinetChatRoom(room)) return 'чат';
  return 'комната';
}

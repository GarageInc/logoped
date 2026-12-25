import { chatFromLocation, roomFromLocation } from './jitsi';
import { getLessonPeer } from './lessonPeer';
import { isLessonRoom, isStoredChatRoom } from './rooms';

export function roomAllowed(room: string, shared: boolean) {
  if (!room) return false;
  if (!shared) return room.length <= 64;
  return isStoredChatRoom(room);
}

export function inviteFromLocation() {
  const chat = chatFromLocation();
  if (chat) return { room: chat, role: 'guest' as const };
  const lesson = roomFromLocation();
  if (lesson && isLessonRoom(lesson)) {
    const hosted = getLessonPeer(lesson)?.role === 'host';
    return { room: lesson, role: hosted ? ('host' as const) : ('guest' as const) };
  }
  return { room: '', role: 'host' as const };
}

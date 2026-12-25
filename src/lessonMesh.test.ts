import { describe, expect, it } from 'vitest';
import {
  canAcceptLessonGuest,
  isFullPacket,
  isRosterPacket,
  lessonLiveStatus,
  shouldCallPeer,
} from './lessonMesh';

describe('групповое занятие', () => {
  it('шестой человек ещё входит, седьмой уже нет', () => {
    expect(canAcceptLessonGuest(4)).toBe(true);
    expect(canAcceptLessonGuest(5)).toBe(false);
  });

  it('ученик звонит логопеду, между учениками звонит меньший id', () => {
    expect(shouldCallPeer('guest-b', 'MamaKabinet-abc12', 'MamaKabinet-abc12')).toBe(true);
    expect(shouldCallPeer('MamaKabinet-abc12', 'guest-b', 'MamaKabinet-abc12')).toBe(false);
    expect(shouldCallPeer('aaa', 'bbb', 'MamaKabinet-abc12')).toBe(true);
    expect(shouldCallPeer('bbb', 'aaa', 'MamaKabinet-abc12')).toBe(false);
  });

  it('принимает список участников и отказ полной комнаты', () => {
    expect(isRosterPacket({ kind: 'roster', peers: [{ id: 'guest-aaaa', name: 'Мама' }] })).toBe(true);
    expect(isRosterPacket({ kind: 'roster', peers: [{ id: 'x', name: 'Мама' }] })).toBe(false);
    expect(isFullPacket({ kind: 'full' })).toBe(true);
    expect(lessonLiveStatus(0, 'Ждём ученика')).toBe('Ждём ученика');
    expect(lessonLiveStatus(2, 'Ждём ученика')).toBe('На занятии 3 человека.');
  });
});

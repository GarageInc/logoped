import { describe, expect, it } from 'vitest';
import { isCabinetChatRoom, isLessonRoom, isStoredChatRoom, roomKindLabel } from './rooms';

describe('коды комнат', () => {
  it('принимает комнату занятия и комнату кабинета', () => {
    expect(isLessonRoom('MamaKabinet-abc12')).toBe(true);
    expect(isCabinetChatRoom('MamaChat-abc12')).toBe(true);
    expect(isStoredChatRoom('MamaKabinet-abc12')).toBe(true);
    expect(isStoredChatRoom('MamaChat-abc12')).toBe(true);
  });

  it('отсекает короткий, чужой и пустой код', () => {
    expect(isLessonRoom('MamaKabinet-')).toBe(false);
    expect(isLessonRoom('MamaChat-abc12')).toBe(false);
    expect(isCabinetChatRoom('MamaKabinet-abc12')).toBe(false);
    expect(isLessonRoom('')).toBe(false);
  });

  it('подписывает тип комнаты', () => {
    expect(roomKindLabel('MamaKabinet-abc12')).toBe('занятие');
    expect(roomKindLabel('MamaChat-abc12')).toBe('чат');
    expect(roomKindLabel('other')).toBe('комната');
  });
});

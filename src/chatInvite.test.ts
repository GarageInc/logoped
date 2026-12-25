import { describe, expect, it } from 'vitest';
import { roomAllowed } from './chatInvite';

describe('комната чата', () => {
  it('без хранилища пускает короткий код', () => {
    expect(roomAllowed('local-room', false)).toBe(true);
  });

  it('с хранилищем ждёт код кабинета или занятия', () => {
    expect(roomAllowed('MamaChat-abc12', true)).toBe(true);
    expect(roomAllowed('чужой', true)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { isHelloPacket } from './callPackets';

describe('пакеты созвона', () => {
  it('принимает имя собеседника', () => {
    expect(isHelloPacket({ kind: 'hello', name: 'Элина' })).toBe(true);
  });

  it('пустое имя не считает приветствием', () => {
    expect(isHelloPacket({ kind: 'hello', name: '  ' })).toBe(false);
    expect(isHelloPacket({ kind: 'msg', name: 'Элина' })).toBe(false);
  });
});

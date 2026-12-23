import { describe, expect, it } from 'vitest';
import { isCameraError, isUnavailableId, peerErrorText } from './p2p';

describe('ошибки созвона', () => {
  it('узнаёт занятый id комнаты', () => {
    expect(isUnavailableId({ type: 'unavailable-id', message: 'ID is taken' })).toBe(true);
    expect(isUnavailableId(new Error('network'))).toBe(false);
  });

  it('узнаёт отказ камеры', () => {
    expect(isCameraError(new Error('Permission denied'))).toBe(true);
    expect(isCameraError(new Error('peer-unavailable'))).toBe(false);
  });

  it('переводит ошибки по-русски', () => {
    expect(peerErrorText({ type: 'unavailable-id' }, 'ошибка')).toContain('уже открыта');
    expect(peerErrorText({ type: 'peer-unavailable' }, 'ошибка')).toContain('ещё не в комнате');
    expect(peerErrorText(new Error('network failed'), 'ошибка')).toContain('Нет связи');
    expect(peerErrorText(new Error('NotAllowedError permission'), 'ошибка')).toContain('Разрешите камеру');
    expect(peerErrorText(new Error('unknown'), 'запасной текст')).toBe('запасной текст');
  });
});

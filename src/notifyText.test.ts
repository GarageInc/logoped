import { describe, expect, it } from 'vitest';
import { adminEventText, formatAdminAlert, isAllowedAdminChat } from './notifyText';

describe('уведомления админу', () => {
  it('собирает короткое сообщение без лишних пустых строк', () => {
    expect(adminEventText('call_fail')).toBe('Созвон не соединился');
    expect(formatAdminAlert({ title: 'Запись к логопеду', lines: ['Мама', '', 'Казань'] })).toBe(
      'Запись к логопеду\nМама\nКазань',
    );
  });

  it('чужой чат бота не пускает', () => {
    expect(isAllowedAdminChat('111', ['111', '222'])).toBe(true);
    expect(isAllowedAdminChat('333', ['111', '222'])).toBe(false);
  });
});

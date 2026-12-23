import { describe, expect, it } from 'vitest';
import { isAdminLocation } from './adminPath';

describe('адрес админки', () => {
  it('открывает админку по пути и по запасному параметру', () => {
    expect(isAdminLocation({ pathname: '/admin', search: '' })).toBe(true);
    expect(isAdminLocation({ pathname: '/logoped/admin', search: '' })).toBe(true);
    expect(isAdminLocation({ pathname: '/', search: '?admin=1' })).toBe(true);
  });

  it('кабинет мамы админкой не считает', () => {
    expect(isAdminLocation({ pathname: '/', search: '' })).toBe(false);
    expect(isAdminLocation({ pathname: '/logoped/', search: '?room=MamaKabinet-abc12' })).toBe(false);
  });
});

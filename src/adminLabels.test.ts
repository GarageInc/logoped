import { describe, expect, it } from 'vitest';
import { agesLabel, eventLabel, kindLabel, requestStatusLabel, roomTitle, scheduleLabel, visitorTitle } from './adminLabels';

describe('подписи админки', () => {
  it('переводит действия, возраст и график на обычный язык', () => {
    expect(eventLabel('visit_new')).toBe('Первый заход на сайт');
    expect(eventLabel('call_drop')).toBe('Связь на занятии оборвалась');
    expect(agesLabel(['1-3', '3-7'])).toBe('1-3 года, 3-7 лет');
    expect(scheduleLabel(['day', 'evening'])).toBe('день, вечер');
  });

  it('называет переписку и посетителя без технических кодов', () => {
    expect(roomTitle('MamaChat-abc12')).toBe('Чат кабинета');
    expect(roomTitle('MamaKabinet-abc12')).toBe('Занятие с логопедом');
    expect(visitorTitle(1)).toBe('Новый посетитель');
    expect(visitorTitle(3)).toBe('Вернувшийся посетитель');
    expect(kindLabel('both')).toBe('Няня-логопед');
    expect(requestStatusLabel('taken')).toBe('Специалист взял');
  });
});

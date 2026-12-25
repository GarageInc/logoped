import { describe, expect, it } from 'vitest';
import {
  allNannies,
  demoNannies,
  filterNannies,
  loadPostedNannies,
  savePostedNanny,
  usesKazanDistricts,
  yearsLabel,
  type Nanny,
  type NannyFilters,
} from './nannies';

const emptyFilters: NannyFilters = {
  query: '',
  city: '',
  district: '',
  age: '',
  schedule: '',
  maxRate: '',
  need: '',
};

function nanny(partial: Partial<Nanny> & Pick<Nanny, 'id' | 'name'>): Nanny {
  return {
    city: 'Казань',
    district: 'Вахитовский',
    ages: ['1-3'],
    schedule: ['day'],
    rate: 450,
    experienceYears: 3,
    duties: ['прогулка'],
    about: 'спокойно',
    demo: false,
    checked: true,
    kind: 'nanny',
    ...partial,
  };
}

describe('фильтр нянь', () => {
  it('пустой город показывает все анкеты', () => {
    const list = [nanny({ id: '1', name: 'Анна' }), nanny({ id: '2', name: 'Елена', city: 'Москва', district: 'Центр' })];
    expect(filterNannies(list, emptyFilters).map((item) => item.name)).toEqual(['Анна', 'Елена']);
  });

  it('город совпадает без учёта регистра', () => {
    const list = [nanny({ id: '1', name: 'Анна' }), nanny({ id: '2', name: 'Елена', city: 'Москва' })];
    expect(filterNannies(list, { ...emptyFilters, city: 'казань' }).map((item) => item.id)).toEqual(['1']);
  });

  it('для Казани район должен совпасть точно', () => {
    const list = [nanny({ id: '1', name: 'Анна', district: 'Вахитовский' }), nanny({ id: '2', name: 'Мария', district: 'Советский' })];
    expect(filterNannies(list, { ...emptyFilters, city: 'Казань', district: 'Вахитовский' }).map((item) => item.id)).toEqual([
      '1',
    ]);
  });

  it('для другого города район ищется как текст', () => {
    const list = [
      nanny({ id: '1', name: 'Елена', city: 'Москва', district: 'Хамовники' }),
      nanny({ id: '2', name: 'Ольга', city: 'Москва', district: 'Тверской' }),
    ];
    expect(filterNannies(list, { ...emptyFilters, city: 'Москва', district: 'хамов' }).map((item) => item.id)).toEqual(['1']);
  });

  it('фильтр задачи оставляет няню-логопеда для занятия', () => {
    const list = [
      nanny({ id: '1', name: 'Анна', kind: 'nanny' }),
      nanny({ id: '2', name: 'Ирина', kind: 'therapist' }),
      nanny({ id: '3', name: 'Ольга', kind: 'both' }),
    ];
    expect(filterNannies(list, { ...emptyFilters, need: 'lesson' }).map((item) => item.id)).toEqual(['2', '3']);
    expect(filterNannies(list, { ...emptyFilters, need: 'both' }).map((item) => item.id)).toEqual(['3']);
  });

  it('фильтрует возраст, график, ставку и поиск по тексту', () => {
    const list = [
      nanny({ id: '1', name: 'Анна', ages: ['1-3'], schedule: ['day'], rate: 450, about: 'забирает из сада' }),
      nanny({ id: '2', name: 'Дина', ages: ['0-1'], schedule: ['morning'], rate: 550, about: 'младенец' }),
    ];
    expect(
      filterNannies(list, { ...emptyFilters, query: 'сада', age: '1-3', schedule: 'day', maxRate: '450' }).map(
        (item) => item.id,
      ),
    ).toEqual(['1']);
  });
});

describe('анкеты в поиске', () => {
  it('для пустого города и Казани район выбирают из списка', () => {
    expect(usesKazanDistricts('')).toBe(true);
    expect(usesKazanDistricts('Казань')).toBe(true);
    expect(usesKazanDistricts('Москва')).toBe(false);
  });

  it('склоняет опыт', () => {
    expect(yearsLabel(1)).toBe('год');
    expect(yearsLabel(3)).toBe('года');
    expect(yearsLabel(6)).toBe('лет');
  });

  it('непроверенная анкета в поиск не попадает', () => {
    savePostedNanny(nanny({ id: 'nanny-new', name: 'Новая', checked: false, contact: 'tg' }));
    expect(loadPostedNannies()).toHaveLength(1);
    expect(allNannies().some((item) => item.id === 'nanny-new')).toBe(false);
    expect(allNannies()).toHaveLength(demoNannies.length);
  });

  it('проверенная анкета появляется перед примерами', () => {
    const live = nanny({ id: 'live-1', name: 'Живая', checked: true });
    const ids = allNannies([live]).map((item) => item.id);
    expect(ids[0]).toBe('live-1');
    expect(ids).toContain('demo-anna');
  });
});

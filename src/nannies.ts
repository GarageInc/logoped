import { readLocal, writeLocal } from './storage';

export type ChildAge = '0-1' | '1-3' | '3-7' | '7+';
export type Schedule = 'morning' | 'day' | 'evening' | 'weekend' | 'full';
export type NannyKind = 'nanny' | 'therapist' | 'both';
export type CareNeed = 'sit' | 'lesson' | 'both';

export interface Nanny {
  id: string;
  name: string;
  city: string;
  district: string;
  ages: ChildAge[];
  schedule: Schedule[];
  rate: number;
  experienceYears: number;
  duties: string[];
  about: string;
  demo: boolean;
  checked: boolean;
  kind: NannyKind;
  contact?: string;
}

export const DEFAULT_CITY = 'Казань';

export const UNSPECIFIED_DISTRICT = 'Не указан';

export const LATER_ABOUT = 'Позже дополню';

export const DISTRICTS = ['Вахитовский', 'Советский', 'Приволжский', 'Ново-Савиновский', 'Кировский', 'Московский'];

export function isKazanCity(city: string) {
  return city.trim().toLocaleLowerCase('ru-RU') === DEFAULT_CITY.toLocaleLowerCase('ru-RU');
}

export function sameCity(left: string, right: string) {
  return left.trim().toLocaleLowerCase('ru-RU') === right.trim().toLocaleLowerCase('ru-RU');
}

export function usesKazanDistricts(city: string) {
  const trimmed = city.trim();
  return !trimmed || isKazanCity(trimmed);
}

export function yearsLabel(years: number) {
  if (years === 1) return 'год';
  if (years < 5) return 'года';
  return 'лет';
}

export function isNannyKind(value: unknown): value is NannyKind {
  return value === 'nanny' || value === 'therapist' || value === 'both';
}

export function matchesNeed(kind: NannyKind, need: CareNeed | '') {
  if (!need) return true;
  if (need === 'both') return kind === 'both';
  if (need === 'sit') return kind === 'nanny' || kind === 'both';
  return kind === 'therapist' || kind === 'both';
}

export type NannyFilters = {
  query: string;
  city: string;
  district: string;
  age: ChildAge | '';
  schedule: Schedule | '';
  maxRate: string;
  need: CareNeed | '';
};

export function filterNannies(nannies: Nanny[], filters: NannyFilters) {
  return nannies.filter((nanny) => {
    const hay = `${nanny.name} ${nanny.city} ${nanny.district} ${nanny.about} ${nanny.duties.join(' ')}`.toLowerCase();
    if (filters.query.trim() && !hay.includes(filters.query.trim().toLowerCase())) return false;
    if (filters.city.trim() && !sameCity(nanny.city, filters.city)) return false;
    if (filters.district.trim()) {
      const wanted = filters.district.trim().toLowerCase();
      if (usesKazanDistricts(filters.city)) {
        if (nanny.district !== filters.district.trim()) return false;
      } else if (!nanny.district.toLowerCase().includes(wanted)) {
        return false;
      }
    }
    if (filters.age && !nanny.ages.includes(filters.age)) return false;
    if (filters.schedule && !nanny.schedule.includes(filters.schedule)) return false;
    if (filters.maxRate && nanny.rate > Number(filters.maxRate)) return false;
    if (!matchesNeed(nanny.kind || 'nanny', filters.need)) return false;
    return true;
  });
}

export const AGE_LABEL: Record<ChildAge, string> = {
  '0-1': 'до 1 года',
  '1-3': '1-3 года',
  '3-7': '3-7 лет',
  '7+': 'школьник',
};

export const SCHEDULE_LABEL: Record<Schedule, string> = {
  morning: 'утро',
  day: 'день',
  evening: 'вечер',
  weekend: 'выходные',
  full: 'полный день',
};

export const KIND_LABEL: Record<NannyKind, string> = {
  nanny: 'Няня',
  therapist: 'Логопед',
  both: 'Няня-логопед',
};

export const NEED_LABEL: Record<CareNeed, string> = {
  sit: 'Сидеть с ребёнком',
  lesson: 'Занятие',
  both: 'И сидеть, и занятие',
};

export const demoNannies: Nanny[] = [
  {
    id: 'demo-anna',
    name: 'Анна',
    city: 'Казань',
    district: 'Вахитовский',
    ages: ['1-3', '3-7'],
    schedule: ['day', 'evening'],
    rate: 450,
    experienceYears: 6,
    duties: ['прогулка', 'еда', 'сад'],
    about: 'Забирает из сада, гуляет и кормит. Спокойно сидит с детьми, которые мало говорят.',
    demo: true,
    checked: false,
    kind: 'nanny',
  },
  {
    id: 'demo-maria',
    name: 'Мария',
    city: 'Казань',
    district: 'Советский',
    ages: ['0-1', '1-3'],
    schedule: ['morning', 'day', 'full'],
    rate: 500,
    experienceYears: 8,
    duties: ['грудничок', 'режим', 'прогулка'],
    about: 'Опыт с малышами до трёх лет. Держит режим сна и кормления.',
    demo: true,
    checked: false,
    kind: 'nanny',
  },
  {
    id: 'demo-elena',
    name: 'Елена',
    city: 'Казань',
    district: 'Ново-Савиновский',
    ages: ['3-7', '7+'],
    schedule: ['evening', 'weekend'],
    rate: 400,
    experienceYears: 4,
    duties: ['уроки', 'кружки', 'прогулка'],
    about: 'Встречает после школы, помогает с уроками и водит на кружки.',
    demo: true,
    checked: false,
    kind: 'nanny',
  },
  {
    id: 'demo-olga',
    name: 'Ольга',
    city: 'Казань',
    district: 'Приволжский',
    ages: ['1-3', '3-7', '7+'],
    schedule: ['day', 'full', 'weekend'],
    rate: 420,
    experienceYears: 5,
    duties: ['двое детей', 'еда', 'игры'],
    about: 'Может сидеть с двумя детьми сразу и провести простое занятие по речи.',
    demo: true,
    checked: false,
    kind: 'both',
  },
  {
    id: 'demo-dina',
    name: 'Дина',
    city: 'Казань',
    district: 'Кировский',
    ages: ['0-1'],
    schedule: ['morning', 'evening'],
    rate: 550,
    experienceYears: 7,
    duties: ['грудничок', 'ночь по договорённости'],
    about: 'Помогает маме с младенцем утром или вечером, пока мама на работе или на занятии.',
    demo: true,
    checked: false,
    kind: 'nanny',
  },
];

function isPostedNanny(value: unknown): value is Nanny {
  if (!value || typeof value !== 'object') return false;
  const item = value as Nanny;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.district === 'string' &&
    (item.city === undefined || typeof item.city === 'string') &&
    Array.isArray(item.ages) &&
    Array.isArray(item.schedule) &&
    typeof item.rate === 'number' &&
    typeof item.experienceYears === 'number' &&
    Array.isArray(item.duties) &&
    typeof item.about === 'string' &&
    typeof item.demo === 'boolean' &&
    typeof item.checked === 'boolean'
  );
}

function withKind(item: Nanny): Nanny {
  return { ...item, city: item.city?.trim() || DEFAULT_CITY, kind: isNannyKind(item.kind) ? item.kind : 'nanny' };
}

export function loadPostedNannies(): Nanny[] {
  try {
    const raw = readLocal('mama-nannies');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(isPostedNanny).map((item) => withKind(item))
      : [];
  } catch {
    return [];
  }
}

export function savePostedNanny(nanny: Nanny) {
  try {
    const next = [nanny, ...loadPostedNannies().filter((item) => item.id !== nanny.id)];
    if (!writeLocal('mama-nannies', JSON.stringify(next))) return false;
    return true;
  } catch {
    return false;
  }
}

export function allNannies(shared: Nanny[] = []) {
  const localChecked = loadPostedNannies().filter((item) => item.checked);
  const seen = new Set<string>();
  const live: Nanny[] = [];
  for (const item of [...shared, ...localChecked]) {
    if (!item.checked || seen.has(item.id)) continue;
    seen.add(item.id);
    live.push(item);
  }
  return [...live, ...demoNannies];
}

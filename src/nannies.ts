export type ChildAge = '0-1' | '1-3' | '3-7' | '7+';
export type Schedule = 'morning' | 'day' | 'evening' | 'weekend' | 'full';

export interface Nanny {
  id: string;
  name: string;
  district: string;
  ages: ChildAge[];
  schedule: Schedule[];
  rate: number;
  experienceYears: number;
  duties: string[];
  about: string;
  demo: boolean;
  checked: boolean;
  contact?: string;
}

export const DISTRICTS = ['Вахитовский', 'Советский', 'Приволжский', 'Ново-Савиновский', 'Кировский', 'Московский'];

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

export const demoNannies: Nanny[] = [
  {
    id: 'demo-anna',
    name: 'Анна',
    district: 'Вахитовский',
    ages: ['1-3', '3-7'],
    schedule: ['day', 'evening'],
    rate: 450,
    experienceYears: 6,
    duties: ['прогулка', 'еда', 'сад'],
    about: 'Забирает из сада, гуляет и кормит. Спокойно сидит с детьми, которые мало говорят.',
    demo: true,
    checked: false,
  },
  {
    id: 'demo-maria',
    name: 'Мария',
    district: 'Советский',
    ages: ['0-1', '1-3'],
    schedule: ['morning', 'day', 'full'],
    rate: 500,
    experienceYears: 8,
    duties: ['грудничок', 'режим', 'прогулка'],
    about: 'Опыт с малышами до трёх лет. Держит режим сна и кормления.',
    demo: true,
    checked: false,
  },
  {
    id: 'demo-elena',
    name: 'Елена',
    district: 'Ново-Савиновский',
    ages: ['3-7', '7+'],
    schedule: ['evening', 'weekend'],
    rate: 400,
    experienceYears: 4,
    duties: ['уроки', 'кружки', 'прогулка'],
    about: 'Встречает после школы, помогает с уроками и водит на кружки.',
    demo: true,
    checked: false,
  },
  {
    id: 'demo-olga',
    name: 'Ольга',
    district: 'Приволжский',
    ages: ['1-3', '3-7', '7+'],
    schedule: ['day', 'full', 'weekend'],
    rate: 420,
    experienceYears: 5,
    duties: ['двое детей', 'еда', 'игры'],
    about: 'Может сидеть с двумя детьми сразу. Готовит простой обед.',
    demo: true,
    checked: false,
  },
  {
    id: 'demo-dina',
    name: 'Дина',
    district: 'Кировский',
    ages: ['0-1'],
    schedule: ['morning', 'evening'],
    rate: 550,
    experienceYears: 7,
    duties: ['грудничок', 'ночь по договорённости'],
    about: 'Помогает маме с младенцем утром или вечером, пока мама на работе или на занятии.',
    demo: true,
    checked: false,
  },
];

function isPostedNanny(value: unknown): value is Nanny {
  if (!value || typeof value !== 'object') return false;
  const item = value as Nanny;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.district === 'string' &&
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

export function loadPostedNannies(): Nanny[] {
  try {
    const raw = localStorage.getItem('mama-nannies');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isPostedNanny) : [];
  } catch {
    return [];
  }
}

export function savePostedNanny(nanny: Nanny) {
  try {
    const next = [nanny, ...loadPostedNannies().filter((item) => item.id !== nanny.id)];
    localStorage.setItem('mama-nannies', JSON.stringify(next));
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

export type PracticeStep = {
  text: string;
  cue: string;
};

export const PRACTICE = [
  {
    id: 'breath',
    title: 'Дыхание',
    lead: 'Спокойный вдох и длинный выдох. Держите плечи мягкими.',
    demo: 'breath',
    items: [
      { text: 'Вдох на 3 счета, выдох на 6', cue: 'belly' },
      { text: 'Выдох через трубочку губ', cue: 'tube' },
      { text: 'Произнесите с-с-с на одном выдохе', cue: 'sss' },
    ],
  },
  {
    id: 'lips',
    title: 'Губы',
    lead: 'Губы держат форму, челюсть спокойная. Повторяйте перед зеркалом.',
    demo: 'lips',
    items: [
      { text: 'Улыбка: губы в стороны, зубы видны', cue: 'smile' },
      { text: 'Трубочка: губы вперёд, как для поцелуя', cue: 'tube' },
      { text: 'Заборчик: губы сомкнуты, зубы сжаты', cue: 'fence' },
      { text: 'Окошко: рот открыт кружком', cue: 'window' },
    ],
  },
  {
    id: 'tongue',
    title: 'Язык',
    lead: 'Язык широкий или узкий, без напряжения в шее.',
    demo: 'tongue',
    items: [
      { text: 'Лопатка: широкий язык лежит на нижней губе', cue: 'spatula' },
      { text: 'Иголочка: узкий язык тянется вперёд', cue: 'needle' },
      { text: 'Чашечка: края языка подняты', cue: 'cup' },
      { text: 'Качели: язык вверх к носу и вниз к подбородку', cue: 'swing' },
      { text: 'Часики: язык влево и вправо к уголкам губ', cue: 'clock' },
      { text: 'Лошадка: поцокайте языком у нёба', cue: 'horse' },
      { text: 'Вкусное варенье: облизните верхнюю губу сверху вниз', cue: 'jam' },
    ],
  },
  {
    id: 'jaw',
    title: 'Челюсть',
    lead: 'Рот открывается мягко. Голова не запрокидывается.',
    demo: 'jaw',
    items: [
      { text: 'Бегемот: широко откройте рот и закройте', cue: 'hippo' },
      { text: 'Пожуйте: челюсть ходит вверх и вниз', cue: 'chew' },
    ],
  },
  {
    id: 'cheeks',
    title: 'Щёки',
    lead: 'Воздух держите во рту. Плечи не поднимайте.',
    demo: 'cheeks',
    items: [
      { text: 'Шарик: надуйте обе щёки', cue: 'puff' },
      { text: 'Худышка: втяните щёки', cue: 'thin' },
    ],
  },
  {
    id: 'sounds',
    title: 'Звуки',
    lead: 'Повторяйте медленно. На созвоне логопед поправит положение языка.',
    demo: 'sounds',
    items: [
      { text: 'ра-ро-ру-ры', cue: 'ra' },
      { text: 'ла-ло-лу-лы', cue: 'la' },
      { text: 'ша-шо-шу-ши', cue: 'sha' },
      { text: 'са-со-су-сы', cue: 'sa' },
      { text: 'ка-ко-ку-ки', cue: 'ka' },
    ],
  },
  {
    id: 'words',
    title: 'Слова',
    lead: 'Сначала отдельно, потом в короткой фразе.',
    demo: 'words',
    items: [
      { text: 'рыба, рука, ракета', cue: 'fish' },
      { text: 'лампа, ложка, лимон', cue: 'lamp' },
      { text: 'шапка, шишка, машина', cue: 'hat' },
      { text: 'сок, сумка, лиса', cue: 'juice' },
      { text: 'кот, каша, коньки', cue: 'cat' },
    ],
  },
  {
    id: 'voice',
    title: 'Голос',
    lead: 'Голос ровный. Не кричите и не шепчите всё время.',
    demo: 'voice',
    items: [
      { text: 'Тихо, потом обычно: а-а-а', cue: 'quiet' },
      { text: 'Обычный голос, потом громче: о-о-о', cue: 'loud' },
      { text: 'Голос вверх и вниз, как качели: у-у-у', cue: 'slide' },
    ],
  },
  {
    id: 'twisters',
    title: 'Скороговорки',
    lead: 'Сначала шёпотом, потом обычным голосом.',
    demo: 'twisters',
    items: [
      { text: 'Карл у Клары украл кораллы', cue: 'karl' },
      { text: 'Шла Саша по шоссе и сосала сушку', cue: 'sasha' },
      { text: 'На дворе трава, на траве дрова', cue: 'grass' },
      { text: 'Кукушка кукушонку купила капюшон', cue: 'cuckoo' },
    ],
  },
] as const;

export type PracticeId = (typeof PRACTICE)[number]['id'];
export type PracticeDemoKind = (typeof PRACTICE)[number]['demo'];

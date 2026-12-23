import { useState } from 'react';

const PRACTICE = [
  {
    id: 'breath',
    title: 'Дыхание',
    lead: 'Спокойный вдох и длинный выдох. Держите плечи мягкими.',
    items: ['Вдох на 3 счета, выдох на 6', 'Выдох через трубочку губ', 'Произнесите с-с-с на одном выдохе'],
  },
  {
    id: 'sounds',
    title: 'Звуки',
    lead: 'Повторяйте медленно. На созвоне логопед поправит положение языка.',
    items: ['ра-ро-ру-ры', 'ла-ло-лу-лы', 'ша-шо-шу-ши', 'са-со-су-сы'],
  },
  {
    id: 'words',
    title: 'Слова',
    lead: 'Сначала отдельно, потом в короткой фразе.',
    items: ['рыба, рука, ракета', 'лампа, ложка, лимон', 'шапка, шишка, машина', 'сок, сумка, лиса'],
  },
  {
    id: 'twisters',
    title: 'Скороговорки',
    lead: 'Сначала шёпотом, потом обычным голосом.',
    items: [
      'Карл у Клары украл кораллы',
      'Шла Саша по шоссе и сосала сушку',
      'На дворе трава, на траве дрова',
    ],
  },
];

export function PracticePanel() {
  const [active, setActive] = useState(PRACTICE[0].id);
  const current = PRACTICE.find((item) => item.id === active) ?? PRACTICE[0];
  return (
    <div className="split">
      <ul className="split-nav">
        {PRACTICE.map((item) => (
          <li key={item.id}>
            <button type="button" className={item.id === current.id ? 'is-active' : ''} onClick={() => setActive(item.id)}>
              {item.title}
            </button>
          </li>
        ))}
      </ul>
      <div className="split-main panel">
        <h2>{current.title}</h2>
        <p className="panel-lead">{current.lead}</p>
        <p>Это текст для самостоятельной тренировки. На занятии логопед поправит звук вживую.</p>
        <ol>
          {current.items.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}

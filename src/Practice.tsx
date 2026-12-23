import { useState } from 'react';
import { PRACTICE, type PracticeId } from './practiceItems';

export function PracticePanel() {
  const [active, setActive] = useState<PracticeId>(PRACTICE[0].id);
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

export function LessonPractice() {
  const [active, setActive] = useState<PracticeId>(PRACTICE[0].id);
  const current = PRACTICE.find((item) => item.id === active) ?? PRACTICE[0];
  return (
    <div className="lesson-practice">
      <div className="lesson-practice-nav">
        {PRACTICE.map((item) => (
          <button key={item.id} type="button" className={item.id === current.id ? 'is-active' : ''} onClick={() => setActive(item.id)}>
            {item.title}
          </button>
        ))}
      </div>
      <h2>{current.title}</h2>
      <p>{current.lead}</p>
      <ol>
        {current.items.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { PracticeDemo, STEP_MS } from './PracticeExample';
import { PRACTICE, type PracticeId } from './practiceItems';

function PracticeBoard({ item }: { item: (typeof PRACTICE)[number] }) {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const line = item.items[step] ?? item.items[0];

  useEffect(() => {
    setStep(0);
    setPaused(false);
  }, [item.id]);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setStep((value) => (value + 1) % item.items.length);
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [item.id, item.items.length, paused]);

  return (
    <>
      <h2>{item.title}</h2>
      <p className="panel-lead">{item.lead}</p>
      <p>Это текст для самостоятельной тренировки. На занятии логопед поправит звук вживую.</p>
      <PracticeDemo demo={item.demo} cue={line.cue} label={line.text} paused={paused} />
      <div className="practice-demo-actions">
        <button type="button" className="xp-btn" onClick={() => setPaused((value) => !value)}>
          {paused ? 'Показать пример' : 'Пауза'}
        </button>
        <button type="button" className="xp-btn" onClick={() => setStep((value) => (value + 1) % item.items.length)}>
          Дальше
        </button>
      </div>
      <ol>
        {item.items.map((entry, index) => (
          <li key={entry.text}>
            <button
              type="button"
              className={index === step ? 'is-active' : ''}
              onClick={() => {
                setStep(index);
                setPaused(true);
              }}
            >
              {entry.text}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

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
        <PracticeBoard key={current.id} item={current} />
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
      <PracticeBoard key={current.id} item={current} />
    </div>
  );
}

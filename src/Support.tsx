import { useEffect, useRef, useState } from 'react';
import { clinic } from './config';

export function SupportWidget({ desk = false }: { desk?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && root.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className={`support${desk ? ' is-desk' : ''}${open ? ' is-open' : ''}`} ref={root}>
      {open && (
        <div className="support-card" role="dialog" aria-label="Поддержка">
          <p>Напишите, если нужна помощь с кабинетом.</p>
          <a href={clinic.support.telegram} target="_blank" rel="noopener noreferrer">
            Telegram {clinic.support.telegramLabel}
          </a>
          <a href={clinic.support.instagram} target="_blank" rel="noopener noreferrer">
            Instagram {clinic.support.instagramLabel}
          </a>
        </div>
      )}
      <button
        type="button"
        className="support-btn"
        aria-expanded={open}
        aria-label="Поддержка"
        onClick={() => setOpen((value) => !value)}
      >
        Поддержка
      </button>
    </div>
  );
}

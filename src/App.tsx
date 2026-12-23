import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { clinic } from './config';
import { CaptionIcon, DesktopIcon, type WindowId } from './icons';
import { roomFromLocation } from './jitsi';
import { BookingPanel, CabinetPanel, CallPanel, HelpPanel, NanniesPanel, NotesPanel, PracticePanel } from './programs';

interface DeskWindow {
  id: WindowId;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
  open: boolean;
}

const WINDOW_META: Record<WindowId, { title: string; label: string; w: number; h: number }> = {
  cabinet: { title: 'Кабинет', label: 'Кабинет', w: 520, h: 380 },
  nannies: { title: 'Поиск няни', label: 'Няни', w: 720, h: 500 },
  call: { title: 'Созвон с логопедом', label: 'Созвон', w: 720, h: 520 },
  practice: { title: 'Упражнения', label: 'Упражнения', w: 520, h: 380 },
  booking: { title: 'Запись', label: 'Запись', w: 420, h: 460 },
  notes: { title: 'Задание.txt - Блокнот', label: 'Блокнот', w: 420, h: 340 },
  help: { title: 'Справка', label: 'Справка', w: 420, h: 340 },
};

const DESKTOP_ORDER: WindowId[] = ['cabinet', 'nannies', 'call', 'practice', 'booking', 'notes', 'help'];
const ICON_W = 76;
const ICON_H = 76;
const ICON_ORIGIN = { x: 10, y: 12 };

type Phase = 'launch' | 'boot' | 'desk';
type IconPoint = { x: number; y: number };

function defaultIconPositions(): Record<WindowId, IconPoint> {
  const height = typeof window === 'undefined' ? 800 : window.innerHeight;
  const rows = Math.max(1, Math.floor((height - 46 - ICON_ORIGIN.y) / ICON_H));
  return Object.fromEntries(
    DESKTOP_ORDER.map((id, index) => {
      const col = Math.floor(index / rows);
      const row = index % rows;
      return [id, { x: ICON_ORIGIN.x + col * (ICON_W + 10), y: ICON_ORIGIN.y + row * ICON_H }];
    }),
  ) as Record<WindowId, IconPoint>;
}

function clampIcon(point: IconPoint, width: number, height: number): IconPoint {
  return {
    x: Math.min(Math.max(0, point.x), Math.max(0, width - ICON_W)),
    y: Math.min(Math.max(0, point.y), Math.max(0, height - 30 - ICON_H)),
  };
}

function clampWindow(item: DeskWindow, width: number, height: number): DeskWindow {
  const maxW = Math.max(280, width - 16);
  const maxH = Math.max(180, height - 46);
  return {
    ...item,
    w: Math.min(item.w, maxW),
    h: Math.min(item.h, maxH),
    x: Math.min(Math.max(0, item.x), Math.max(0, width - 96)),
    y: Math.min(Math.max(0, item.y), Math.max(0, height - 58)),
  };
}

function initialWindows(openCall: boolean): DeskWindow[] {
  const width = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const height = typeof window === 'undefined' ? 900 : window.innerHeight;
  const windows: DeskWindow[] = DESKTOP_ORDER.map((id, index) => ({
    id,
    title: WINDOW_META[id].title,
    x: 108 + index * 18,
    y: 24 + index * 16,
    w: WINDOW_META[id].w,
    h: WINDOW_META[id].h,
    z: index + 1,
    minimized: false,
    maximized: id === 'call' && openCall,
    open: id === 'cabinet' || (id === 'call' && openCall),
  }));
  return windows.map((item) => clampWindow(item, width, height));
}

export default function App() {
  const invitedRoom = roomFromLocation();
  const [phase, setPhase] = useState<Phase>('launch');
  const [boot, setBoot] = useState(0);
  const [windows, setWindows] = useState<DeskWindow[]>(() => initialWindows(Boolean(invitedRoom)));
  const [startOpen, setStartOpen] = useState(false);
  const [selectedIcon, setSelectedIcon] = useState<WindowId | null>(null);
  const [clock, setClock] = useState(() => new Date());
  const [iconPos, setIconPos] = useState<Record<WindowId, IconPoint>>(defaultIconPositions);
  const [poweredOff, setPoweredOff] = useState(false);
  const [callLive, setCallLive] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 980px)').matches);
  const drag = useRef<{ id: WindowId; dx: number; dy: number } | null>(null);
  const iconDrag = useRef<{ id: WindowId; dx: number; dy: number; moved: boolean } | null>(null);
  const skipIconClick = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (phase !== 'boot') return;
    setBoot(0);
    const started = Date.now();
    const timer = window.setInterval(() => {
      const next = Math.min(100, Math.round(((Date.now() - started) / 1100) * 100));
      setBoot(next);
      if (next >= 100) {
        window.clearInterval(timer);
        setPhase('desk');
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 980px)');
    const onResize = () => {
      setCompact(media.matches);
      setIconPos((current) => {
        const next = { ...current };
        for (const id of DESKTOP_ORDER) next[id] = clampIcon(current[id], window.innerWidth, window.innerHeight);
        return next;
      });
      setWindows((list) => list.map((item) => clampWindow(item, window.innerWidth, window.innerHeight)));
    };
    window.addEventListener('resize', onResize);
    media.addEventListener('change', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      media.removeEventListener('change', onResize);
    };
  }, []);

  useEffect(() => {
    if (!startOpen) return;
    const close = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.start-menu, .start-btn')) return;
      setStartOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [startOpen]);

  const raiseWindow = (list: DeskWindow[], id: WindowId) => {
    const top = Math.max(0, ...list.map((item) => item.z)) + 1;
    return list.map((item) => (item.id === id ? { ...item, z: top, minimized: false, open: true } : item));
  };

  const openWindow = useCallback((id: WindowId) => {
    setWindows((list) => raiseWindow(list, id));
    setStartOpen(false);
    setSelectedIcon(id);
    if (window.matchMedia('(max-width: 980px)').matches) {
      window.requestAnimationFrame(() => {
        document.getElementById(`mobile-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, []);

  const closeWindow = (id: WindowId) => {
    setWindows((list) => list.map((item) => (item.id === id ? { ...item, open: false, maximized: false } : item)));
  };

  const minimizeWindow = (id: WindowId) => {
    setWindows((list) => list.map((item) => (item.id === id ? { ...item, minimized: true } : item)));
  };

  const toggleMaximize = (id: WindowId) => {
    setWindows((list) =>
      raiseWindow(list, id).map((item) => (item.id === id ? { ...item, maximized: !item.maximized } : item)),
    );
  };

  const onTitlePointerDown = (id: WindowId, event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    const current = windows.find((item) => item.id === id);
    if (!current) return;
    openWindow(id);
    if (current.maximized) return;
    const stage = stageRef.current?.getBoundingClientRect();
    drag.current = {
      id,
      dx: event.clientX - (stage?.left ?? 0) - current.x,
      dy: event.clientY - (stage?.top ?? 0) - current.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onTitlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const { id, dx, dy } = drag.current;
    const stage = stageRef.current?.getBoundingClientRect();
    const maxX = Math.max(0, (stage?.width ?? window.innerWidth) - 96);
    const maxY = Math.max(0, (stage?.height ?? window.innerHeight) - 36);
    const x = Math.min(maxX, Math.max(0, event.clientX - (stage?.left ?? 0) - dx));
    const y = Math.min(maxY, Math.max(0, event.clientY - (stage?.top ?? 0) - dy));
    setWindows((list) => list.map((item) => (item.id === id ? { ...item, x, y } : item)));
  };

  const onIconPointerDown = (id: WindowId, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    setSelectedIcon(id);
    const point = iconPos[id];
    iconDrag.current = { id, dx: event.clientX - point.x, dy: event.clientY - point.y, moved: false };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* some environments reject capture for this pointer */
    }
  };

  const onIconPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = iconDrag.current;
    if (!current) return;
    const next = clampIcon(
      { x: event.clientX - current.dx, y: event.clientY - current.dy },
      window.innerWidth,
      window.innerHeight,
    );
    if (!current.moved && Math.hypot(next.x - iconPos[current.id].x, next.y - iconPos[current.id].y) < 4) return;
    current.moved = true;
    setIconPos((positions) => ({ ...positions, [current.id]: next }));
  };

  const onIconPointerUp = () => {
    const current = iconDrag.current;
    iconDrag.current = null;
    if (current?.moved) skipIconClick.current = true;
  };

  const openShortcut = (id: WindowId) => {
    if (skipIconClick.current) {
      skipIconClick.current = false;
      return;
    }
    openWindow(id);
  };

  const openWindows = windows.filter((item) => item.open);
  const visibleWindows = openWindows.filter((item) => !item.minimized);
  const activeId = visibleWindows.reduce<WindowId | null>((best, item) => {
    if (!best) return item.id;
    const current = visibleWindows.find((entry) => entry.id === best);
    return !current || item.z >= current.z ? item.id : best;
  }, null);
  const timeLabel = clock.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

  const onCallState = useCallback((active: boolean) => {
    setCallLive(active);
    if (!active) return;
    setWindows((list) => raiseWindow(list, 'call').map((item) => (item.id === 'call' ? { ...item, maximized: true } : item)));
  }, []);

  const renderBody = (id: WindowId) => {
    if (id === 'cabinet') return <CabinetPanel onOpenCall={() => openWindow('call')} onOpenNannies={() => openWindow('nannies')} />;
    if (id === 'nannies') return <NanniesPanel />;
    if (id === 'call') return <CallPanel onCallState={onCallState} />;
    if (id === 'practice') return <PracticePanel />;
    if (id === 'booking') return <BookingPanel />;
    if (id === 'notes') return <NotesPanel />;
    return <HelpPanel />;
  };

  if (phase === 'launch') {
    return (
      <div className="launch-screen">
        <div className="launch-card">
          <p className="launch-kicker">Помощь мамам</p>
          <h1>{clinic.name}</h1>
          <p>Запустите рабочий стол: найдите няню или зайдите на занятие с логопедом по видеосвязи.</p>
          {invitedRoom && <p className="launch-room">Вас ждут в комнате {invitedRoom}</p>}
          <button type="button" className="launch-btn" onClick={() => setPhase('boot')}>
            Запустить
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'boot') {
    return (
      <div className="boot-screen" aria-live="polite">
        <p>Загрузка кабинета</p>
        <div className="boot-bar">
          <i style={{ width: `${Math.min(boot, 100)}%` }} />
        </div>
      </div>
    );
  }

  return (
    <div className={`desk${callLive ? ' is-call' : ''}`}>
      <div className="wallpaper" aria-hidden="true" />

      {!compact && (
        <div className="desk-icons">
          {DESKTOP_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={`desk-icon${selectedIcon === id ? ' is-selected' : ''}`}
              style={{ left: iconPos[id].x, top: iconPos[id].y }}
              onClick={() => openShortcut(id)}
              onPointerDown={(event) => onIconPointerDown(id, event)}
              onPointerMove={onIconPointerMove}
              onPointerUp={onIconPointerUp}
            >
              <span className="desk-icon-glyph">
                <DesktopIcon id={id} />
              </span>
              <span>{WINDOW_META[id].label}</span>
            </button>
          ))}
        </div>
      )}

      {!compact && (
        <div className="desk-stage" ref={stageRef}>
          {windows.map((item) => (
            <section
              key={item.id}
              hidden={!item.open || item.minimized}
              className={`xp-window${item.id === activeId ? ' is-active' : ''}${item.maximized ? ' is-maximized' : ''}${item.id === 'call' ? ' is-call-window' : ''}`}
              style={
                item.maximized
                  ? { left: 0, top: 0, width: '100%', height: '100%', zIndex: item.z }
                  : { left: item.x, top: item.y, width: item.w, height: item.h, zIndex: item.z }
              }
              onMouseDown={(event) => {
                event.stopPropagation();
                openWindow(item.id);
              }}
            >
              <div
                className="xp-title"
                onPointerDown={(event) => onTitlePointerDown(item.id, event)}
                onPointerMove={onTitlePointerMove}
                onPointerUp={() => {
                  drag.current = null;
                }}
                onDoubleClick={() => toggleMaximize(item.id)}
              >
                <span className="xp-title-icon">
                  <DesktopIcon id={item.id} />
                </span>
                <span>{item.title}</span>
                <div className="xp-controls">
                  <button type="button" aria-label={`Свернуть ${item.title}`} onClick={() => minimizeWindow(item.id)}>
                    <CaptionIcon kind="min" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${item.maximized ? 'Восстановить' : 'Развернуть'} ${item.title}`}
                    onClick={() => toggleMaximize(item.id)}
                  >
                    <CaptionIcon kind={item.maximized ? 'restore' : 'max'} />
                  </button>
                  <button type="button" className="is-close" aria-label={`Закрыть ${item.title}`} onClick={() => closeWindow(item.id)}>
                    <CaptionIcon kind="close" />
                  </button>
                </div>
              </div>
              <div className="xp-body">{renderBody(item.id)}</div>
            </section>
          ))}
        </div>
      )}

      {compact && (
        <div className="mobile-stack">
          {DESKTOP_ORDER.map((id) => (
            <section key={id} id={`mobile-${id}`}>
              <h2>{WINDOW_META[id].title}</h2>
              {renderBody(id)}
            </section>
          ))}
        </div>
      )}

      <footer className="taskbar">
        <button type="button" className="start-btn" aria-label="Пуск" onClick={() => setStartOpen((value) => !value)}>
          <span className="start-flag" aria-hidden="true" />
          пуск
        </button>
        {startOpen && (
          <div className="start-menu" role="menu">
            <div className="start-user">
              <span className="start-avatar" aria-hidden="true">
                М
              </span>
              <strong>{clinic.name}</strong>
            </div>
            <div className="start-body">
              <div className="start-apps">
                {DESKTOP_ORDER.map((id) => (
                  <button key={id} type="button" onClick={() => openWindow(id)}>
                    <DesktopIcon id={id} />
                    {WINDOW_META[id].label}
                  </button>
                ))}
              </div>
              <div className="start-places">
                <button type="button" onClick={() => openWindow('nannies')}>
                  Няни
                </button>
                <button type="button" onClick={() => openWindow('call')}>
                  Созвон
                </button>
                <button type="button" onClick={() => openWindow('help')}>
                  Справка
                </button>
                <button type="button" className="start-power" onClick={() => setPoweredOff(true)}>
                  Выключить
                </button>
              </div>
            </div>
          </div>
        )}
        <div className="task-buttons">
          {openWindows.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${item.minimized ? 'is-min' : ''}${item.id === activeId ? ' is-active' : ''}`}
              onClick={() => (item.minimized || item.id !== activeId ? openWindow(item.id) : minimizeWindow(item.id))}
            >
              {item.title}
            </button>
          ))}
        </div>
        <time className="task-clock">{timeLabel}</time>
      </footer>

      {poweredOff && (
        <div className="power-off">
          <p>Кабинет выключен. Можно закрыть вкладку.</p>
          <button type="button" onClick={() => setPoweredOff(false)}>
            Вернуться на рабочий стол
          </button>
        </div>
      )}
    </div>
  );
}

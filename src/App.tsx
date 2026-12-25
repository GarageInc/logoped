import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { COMPACT_QUERY } from './compact';
import { clinic } from './config';
import {
  DESKTOP_ORDER,
  PHONE_MORE,
  PHONE_TABS,
  SESSION_IDS,
  WINDOW_META,
  clampIcon,
  clampWindow,
  defaultIconPositions,
  initialWindows,
  raiseWindow,
  type DeskWindow,
  type IconPoint,
} from './deskLayout';
import { DesktopIcon, type WindowId } from './icons';
import { WindowChrome } from './WindowChrome';
import { CallPanel } from './Call';
import { ChatPanel } from './Chat';
import { chatFromLocation, roomFromLocation } from './jitsi';
import { isLessonRoom } from './rooms';
import { BookingPanel } from './Booking';
import { CabinetPanel } from './Cabinet';
import { HelpPanel } from './Help';
import { NanniesPanel } from './NannySearch';
import { NotesPanel } from './Notes';
import { ProfilePanel } from './Profile';
import { PracticePanel } from './Practice';
import { SessionWindow } from './SessionWindow';
import { SupportWidget } from './Support';
import { track, trackVisit } from './analytics';
import {
  applyOpenIds,
  isHomeScreen,
  isTypingTarget,
  openIdsFromWindows,
  pushScreenSnap,
  readScreenSnap,
  replaceScreenSnap,
  startScreenHistory,
  subscribeScreenSnap,
} from './screenHistory';
import { readSession } from './storage';

function readLessonHost(room: string) {
  return Boolean(room) && readSession('logoped-call-role') === 'therapist' && readSession('logoped-call-room') === room;
}

export default function App() {
  const invitedRoom = roomFromLocation();
  const invitedChat = chatFromLocation();
  const openedWithInvite = useRef(isLessonRoom(invitedRoom));
  const lessonInvite = openedWithInvite.current;
  const lessonChat = invitedChat;
  const [lessonOpen, setLessonOpen] = useState(lessonInvite);
  const [windows, setWindows] = useState<DeskWindow[]>(() => initialWindows(false, Boolean(lessonChat)));
  const [startOpen, setStartOpen] = useState(false);
  const [selectedIcon, setSelectedIcon] = useState<WindowId | null>(null);
  const [clock, setClock] = useState(() => new Date());
  const [iconPos, setIconPos] = useState<Record<WindowId, IconPoint>>(defaultIconPositions);
  const [poweredOff, setPoweredOff] = useState(false);
  const [callLive, setCallLive] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  const [moreOpen, setMoreOpen] = useState(false);
  const [compactActive, setCompactActive] = useState<WindowId>(invitedChat ? 'chat' : 'cabinet');
  const drag = useRef<{ id: WindowId; dx: number; dy: number } | null>(null);
  const iconDrag = useRef<{ id: WindowId; dx: number; dy: number; moved: boolean } | null>(null);
  const skipIconClick = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const windowsRef = useRef(windows);
  windowsRef.current = windows;

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    trackVisit();
  }, []);

  useEffect(() => startScreenHistory(), []);

  useEffect(() => {
    return subscribeScreenSnap((snap) => {
      setLessonOpen(snap.lesson);
      setCompactActive(snap.compactActive);
      setMoreOpen(snap.moreOpen);
      setStartOpen(snap.startOpen);
      setWindows((list) => applyOpenIds(list, snap.openIds));
      if (!snap.lesson) setCallLive(false);
      if (snap.compactActive) setSelectedIcon(snap.compactActive);
    });
  }, []);

  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY);
    const onResize = () => {
      const nextCompact = media.matches;
      setCompact(nextCompact);
      setIconPos((current) => {
        const next = { ...current };
        for (const id of DESKTOP_ORDER) next[id] = clampIcon(current[id], window.innerWidth, window.innerHeight);
        return next;
      });
      setWindows((list) =>
        list.map((item) =>
          clampWindow(
            nextCompact
              ? item
              : {
                  ...item,
                  w: WINDOW_META[item.id].w,
                  h: WINDOW_META[item.id].h,
                  maximized: item.id === 'nannies' && item.open ? true : item.maximized,
                },
            window.innerWidth,
            window.innerHeight,
          ),
        ),
      );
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
      closeStartMenu();
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [startOpen]);

  const closeStartMenu = () => {
    if (readScreenSnap().startOpen) window.history.back();
    else setStartOpen(false);
  };

  const toggleStartMenu = () => {
    if (readScreenSnap().startOpen) {
      window.history.back();
      return;
    }
    setStartOpen(true);
    pushScreenSnap({ startOpen: true, moreOpen: false });
  };

  const toggleMoreMenu = () => {
    if (readScreenSnap().moreOpen) {
      window.history.back();
      return;
    }
    setMoreOpen(true);
    pushScreenSnap({ moreOpen: true, startOpen: false });
  };

  const openWindow = useCallback((id: WindowId) => {
    if (id === 'nannies') track('open_nannies');
    if (id === 'call') track('open_call');
    if (id === 'chat') track('open_chat');
    if (id === 'call') {
      pushScreenSnap({
        lesson: true,
        compactActive: id,
        moreOpen: false,
        startOpen: false,
      });
      setLessonOpen(true);
      setStartOpen(false);
      setMoreOpen(false);
      setSelectedIcon(id);
      setCompactActive(id);
      return;
    }
    const next = raiseWindow(windowsRef.current, id).map((item) =>
      item.id === 'nannies' && id === 'nannies' && !window.matchMedia(COMPACT_QUERY).matches
        ? { ...item, maximized: true }
        : item,
    );
    setWindows(next);
    pushScreenSnap({
      lesson: false,
      compactActive: id,
      moreOpen: false,
      startOpen: false,
      openIds: openIdsFromWindows(next),
    });
    setStartOpen(false);
    setMoreOpen(false);
    setSelectedIcon(id);
    setCompactActive(id);
  }, []);

  const closeWindow = (id: WindowId) => {
    const next = windows.map((item) => (item.id === id ? { ...item, open: false, maximized: false } : item));
    const fallback = next.find((item) => item.open && item.id !== id)?.id ?? 'cabinet';
    setWindows(next);
    pushScreenSnap({
      openIds: openIdsFromWindows(next),
      compactActive: compactActive === id ? fallback : compactActive,
    });
    if (id === 'call') setCallLive(false);
    if (compactActive === id) setCompactActive(fallback);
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
  const chatWindow = windows.find((item) => item.id === 'chat');

  const onCallState = useCallback((active: boolean) => {
    setCallLive(active);
    if (active) setLessonOpen(true);
  }, []);

  const leaveLesson = useCallback(() => {
    const snap = readScreenSnap();
    if (snap.lesson && !openedWithInvite.current) {
      window.history.back();
      return;
    }
    setLessonOpen(false);
    setCallLive(false);
    setCompactActive('cabinet');
    replaceScreenSnap({ lesson: false, compactActive: 'cabinet', moreOpen: false, startOpen: false });
  }, []);

  const renderBody = (id: WindowId) => {
    if (id === 'cabinet') return <CabinetPanel onOpenCall={() => openWindow('call')} onOpenNannies={() => openWindow('nannies')} />;
    if (id === 'nannies') return <NanniesPanel />;
    if (id === 'call') return null;
    if (id === 'chat') return <ChatPanel />;
    if (id === 'practice') return <PracticePanel />;
    if (id === 'booking') return <BookingPanel />;
    if (id === 'notes') return <NotesPanel />;
    if (id === 'profile') return <ProfilePanel />;
    return <HelpPanel />;
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const snap = readScreenSnap();
      if ((snap.lesson || lessonOpen) && openedWithInvite.current) {
        event.preventDefault();
        leaveLesson();
        return;
      }
      if (lessonOpen) {
        event.preventDefault();
        leaveLesson();
        return;
      }
      if (isHomeScreen(snap, compact)) return;
      if (isTypingTarget(event.target) && !snap.moreOpen && !snap.startOpen && !snap.nannyDetail) return;
      event.preventDefault();
      window.history.back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compact, leaveLesson, lessonOpen]);

  if (lessonOpen) {
    return (
      <div className="lesson-shell">
        <CallPanel invite={lessonInvite && !readLessonHost(roomFromLocation() || invitedRoom)} onCallState={onCallState} onLeave={leaveLesson} />
        <SupportWidget />
      </div>
    );
  }

  return (
    <div className={`desk${callLive ? ' is-call' : ''}${compact ? ' is-compact' : ''}`}>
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

      <div className={`windows-layer${compact ? ' is-compact' : ''}`}>
      {!compact && (
        <div className="desk-stage" ref={stageRef}>
          {windows
            .filter((item) => !SESSION_IDS.includes(item.id))
            .map((item) => (
              <WindowChrome
                key={item.id}
                item={item}
                active={item.id === activeId}
                onOpen={() => openWindow(item.id)}
                onMinimize={() => minimizeWindow(item.id)}
                onToggleMaximize={() => toggleMaximize(item.id)}
                onClose={() => closeWindow(item.id)}
                onTitlePointerDown={(event) => onTitlePointerDown(item.id, event)}
                onTitlePointerMove={onTitlePointerMove}
                onTitlePointerUp={() => {
                  drag.current = null;
                }}
              >
                {item.open ? renderBody(item.id) : null}
              </WindowChrome>
            ))}
        </div>
      )}

      {compact && (
        <div className="mobile-stack">
          {DESKTOP_ORDER.filter((id) => !SESSION_IDS.includes(id)).map((id) => (
            <section key={id} id={`mobile-${id}`} hidden={compactActive !== id}>
              <h2>{WINDOW_META[id].title}</h2>
              {renderBody(id)}
            </section>
          ))}
        </div>
      )}

      {!poweredOff && chatWindow?.open && (
        <SessionWindow
          item={{ ...chatWindow, id: 'chat' }}
          title={WINDOW_META.chat.title}
          compact={compact}
          compactActive={compactActive === 'chat'}
          active={chatWindow.id === activeId}
          onOpen={() => openWindow('chat')}
          onMinimize={() => minimizeWindow('chat')}
          onToggleMaximize={() => toggleMaximize('chat')}
          onClose={() => closeWindow('chat')}
          onTitlePointerDown={(event) => onTitlePointerDown('chat', event)}
          onTitlePointerMove={onTitlePointerMove}
          onTitlePointerUp={() => {
            drag.current = null;
          }}
        >
          <ChatPanel />
        </SessionWindow>
      )}
      </div>

      {compact && moreOpen && (
        <div className="mobile-more-layer">
          <button type="button" className="mobile-more-backdrop" aria-label="Закрыть меню" onClick={() => toggleMoreMenu()} />
          <div className="mobile-more" role="dialog" aria-label="Ещё программы">
            <p>Ещё</p>
            {PHONE_MORE.map((id) => (
              <button key={id} type="button" onClick={() => openWindow(id)}>
                <DesktopIcon id={id} />
                {WINDOW_META[id].label}
              </button>
            ))}
            <a href={clinic.support.telegram} target="_blank" rel="noopener noreferrer">
              Telegram {clinic.support.telegramLabel}
            </a>
            <a href={clinic.support.instagram} target="_blank" rel="noopener noreferrer">
              Instagram {clinic.support.instagramLabel}
            </a>
            <button type="button" className="mobile-more-power" onClick={() => setPoweredOff(true)}>
              Выключить кабинет
            </button>
          </div>
        </div>
      )}

      {compact ? (
        <nav className="mobile-tabbar" aria-label="Главные программы">
          {PHONE_TABS.map((id) => (
            <button
              key={id}
              type="button"
              className={compactActive === id && !moreOpen ? 'is-active' : ''}
              onClick={() => openWindow(id)}
            >
              <DesktopIcon id={id} />
              <span>
                {WINDOW_META[id].label}
                {id === 'call' && callLive ? ' · идёт' : ''}
              </span>
            </button>
          ))}
          <button
            type="button"
            className={moreOpen || PHONE_MORE.includes(compactActive) ? 'is-active' : ''}
            aria-expanded={moreOpen}
            onClick={() => toggleMoreMenu()}
          >
            <span className="mobile-tab-more" aria-hidden="true">
              •••
            </span>
            <span>Ещё</span>
          </button>
        </nav>
      ) : (
      <footer className="taskbar">
        <button type="button" className="start-btn" aria-label="Пуск" onClick={() => toggleStartMenu()}>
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
                <button type="button" onClick={() => openWindow('chat')}>
                  Чат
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
          {(compact ? DESKTOP_ORDER.map((id) => windows.find((item) => item.id === id)).filter(Boolean) as DeskWindow[] : openWindows).map(
            (item) => (
              <button
                key={item.id}
                type="button"
                className={`${item.minimized ? 'is-min' : ''}${(!compact && item.id === activeId) || (compact && item.id === compactActive) ? ' is-active' : ''}`}
                onClick={() => {
                  if (compact) {
                    openWindow(item.id);
                    return;
                  }
                  if (item.minimized || item.id !== activeId) openWindow(item.id);
                  else minimizeWindow(item.id);
                }}
              >
                {item.title}
              </button>
            ),
          )}
        </div>
        <time className="task-clock">{timeLabel}</time>
      </footer>
      )}

      {poweredOff && (
        <div className="power-off">
          <p>Кабинет выключен. Можно закрыть вкладку.</p>
          <button type="button" onClick={() => setPoweredOff(false)}>
            Вернуться на рабочий стол
          </button>
        </div>
      )}

      {!compact && <SupportWidget desk />}
    </div>
  );
}

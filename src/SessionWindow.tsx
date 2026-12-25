import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { WindowId } from './icons';
import { raiseWindowOnMouseDown } from './WindowChrome';
import { WindowTitle } from './WindowTitle';

export type SessionWindowItem = {
  id: Extract<WindowId, 'call' | 'chat'>;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
};

export function SessionWindow({
  item,
  title,
  compact,
  compactActive,
  active,
  onOpen,
  onMinimize,
  onToggleMaximize,
  onClose,
  onTitlePointerDown,
  onTitlePointerMove,
  onTitlePointerUp,
  children,
}: {
  item: SessionWindowItem;
  title: string;
  compact: boolean;
  compactActive: boolean;
  active: boolean;
  onOpen: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onTitlePointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onTitlePointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onTitlePointerUp: () => void;
  children: ReactNode;
}) {
  const dormant = (compact && !compactActive) || (!compact && item.minimized);
  return (
    <div className={`session-shell${compact ? ' is-compact' : ''}${dormant ? ' is-dormant' : ''}`}>
      <section
        id={`mobile-${item.id}`}
        className={`xp-window is-${item.id}-window${active ? ' is-active' : ''}${!compact && item.maximized ? ' is-maximized' : ''}`}
        style={
          compact
            ? undefined
            : item.maximized
              ? { left: 0, top: 0, width: '100%', height: '100%', zIndex: item.z }
              : { left: item.x, top: item.y, width: item.w, height: item.h, zIndex: item.z }
        }
        onMouseDown={(event) => raiseWindowOnMouseDown(event, onOpen)}
      >
        {compact ? (
          <div className="compact-session-head">
            <h2>{title}</h2>
            <button type="button" onClick={onClose}>
              Закрыть
            </button>
          </div>
        ) : (
          <WindowTitle
            id={item.id}
            title={item.title}
            maximized={item.maximized}
            onMinimize={onMinimize}
            onToggleMaximize={onToggleMaximize}
            onClose={onClose}
            onTitlePointerDown={onTitlePointerDown}
            onTitlePointerMove={onTitlePointerMove}
            onTitlePointerUp={onTitlePointerUp}
          />
        )}
        <div className="xp-body">{children}</div>
      </section>
    </div>
  );
}

import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { DeskWindow } from './deskLayout';
import { WindowTitle } from './WindowTitle';

export function isWindowControlTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && Boolean(target.closest('button, a, input, textarea, select, label, [role="button"]'));
}

export function raiseWindowOnMouseDown(event: ReactMouseEvent<HTMLElement>, onOpen: () => void) {
  event.stopPropagation();
  if (isWindowControlTarget(event.target)) return;
  onOpen();
}

export function WindowChrome({
  item,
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
  item: DeskWindow;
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
  return (
    <section
      hidden={!item.open || item.minimized}
      className={`xp-window${active ? ' is-active' : ''}${item.maximized ? ' is-maximized' : ''}${item.id === 'call' ? ' is-call-window' : ''}${item.id === 'chat' ? ' is-chat-window' : ''}`}
      style={
        item.maximized
          ? { left: 0, top: 0, width: '100%', height: '100%', zIndex: item.z }
          : { left: item.x, top: item.y, width: item.w, height: item.h, zIndex: item.z }
      }
      onMouseDown={(event) => raiseWindowOnMouseDown(event, onOpen)}
    >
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
      <div className="xp-body">{children}</div>
    </section>
  );
}

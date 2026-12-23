import type { PointerEvent as ReactPointerEvent } from 'react';
import { CaptionIcon, DesktopIcon, type WindowId } from './icons';

export function WindowTitle({
  id,
  title,
  maximized,
  onMinimize,
  onToggleMaximize,
  onClose,
  onTitlePointerDown,
  onTitlePointerMove,
  onTitlePointerUp,
}: {
  id: WindowId;
  title: string;
  maximized: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onTitlePointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onTitlePointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onTitlePointerUp: () => void;
}) {
  return (
    <div
      className="xp-title"
      onPointerDown={onTitlePointerDown}
      onPointerMove={onTitlePointerMove}
      onPointerUp={onTitlePointerUp}
      onDoubleClick={onToggleMaximize}
    >
      <span className="xp-title-icon">
        <DesktopIcon id={id} />
      </span>
      <span>{title}</span>
      <div className="xp-controls">
        <button type="button" aria-label={`Свернуть ${title}`} onClick={onMinimize}>
          <CaptionIcon kind="min" />
        </button>
        <button
          type="button"
          aria-label={`${maximized ? 'Восстановить' : 'Развернуть'} ${title}`}
          onClick={onToggleMaximize}
        >
          <CaptionIcon kind={maximized ? 'restore' : 'max'} />
        </button>
        <button type="button" className="is-close" aria-label={`Закрыть ${title}`} onClick={onClose}>
          <CaptionIcon kind="close" />
        </button>
      </div>
    </div>
  );
}

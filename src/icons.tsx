import type { ReactNode } from 'react';

export type WindowId = 'cabinet' | 'nannies' | 'call' | 'chat' | 'practice' | 'booking' | 'notes' | 'profile' | 'help';

export function CaptionIcon({ kind }: { kind: 'min' | 'max' | 'restore' | 'close' }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      {kind === 'min' && <path d="M3 11.5h10" stroke="currentColor" strokeWidth="1.8" />}
      {kind === 'max' && <rect x="3.5" y="3.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.6" />}
      {kind === 'restore' && (
        <>
          <path d="M6 4.5h6.5V11" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <rect x="3.5" y="6.5" width="7" height="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
      {kind === 'close' && <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" />}
    </svg>
  );
}

export function DesktopIcon({ id }: { id: WindowId }) {
  const icons: Record<WindowId, ReactNode> = {
    cabinet: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="8" y="6" width="32" height="36" rx="2" fill="#f4f1e4" stroke="#3d5a80" />
        <circle cx="24" cy="18" r="6" fill="#5b8def" />
        <path d="M14 34c2-6 18-6 20 0" fill="#5b8def" />
      </svg>
    ),
    nannies: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="18" cy="16" r="6" fill="#f2c14e" stroke="#8a6a12" />
        <circle cx="32" cy="18" r="5" fill="#f7d98a" stroke="#8a6a12" />
        <path d="M8 36c2-8 18-8 20 0" fill="#5b8def" />
        <path d="M26 36c1-6 12-6 14 0" fill="#7aa2f0" />
      </svg>
    ),
    call: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="6" y="12" width="26" height="22" rx="3" fill="#2f5f9a" stroke="#16365f" />
        <rect x="10" y="16" width="18" height="14" fill="#8fd0ff" />
        <path d="M34 18l8-4v20l-8-4z" fill="#217346" stroke="#145c28" />
      </svg>
    ),
    chat: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="7" y="8" width="26" height="20" rx="3" fill="#fff" stroke="#2f5fad" />
        <path d="M14 28l-4 8 10-8" fill="#fff" stroke="#2f5fad" />
        <rect x="18" y="20" width="23" height="16" rx="3" fill="#d3e5fa" stroke="#2f5fad" />
        <path d="M34 36l5 6-9-6" fill="#d3e5fa" stroke="#2f5fad" />
      </svg>
    ),
    practice: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="9" y="7" width="30" height="34" rx="2" fill="#fff8e8" stroke="#8a6a12" />
        <path d="M16 16h16M16 23h16M16 30h10" stroke="#6b7280" strokeWidth="2" />
        <circle cx="34" cy="34" r="7" fill="#f2c14e" stroke="#8a6a12" />
        <path d="M32 34h4M34 32v4" stroke="#8a6a12" strokeWidth="1.6" />
      </svg>
    ),
    booking: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="8" y="10" width="32" height="28" rx="2" fill="#fff" stroke="#2f5fad" />
        <path d="M8 18h32" stroke="#2f5fad" strokeWidth="2" />
        <path d="M16 8v6M32 8v6" stroke="#2f5fad" strokeWidth="2" />
        <rect x="14" y="24" width="6" height="6" fill="#7dce6a" />
        <rect x="24" y="24" width="6" height="6" fill="#d3e5fa" />
      </svg>
    ),
    profile: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="8" y="8" width="32" height="32" rx="3" fill="#fff" stroke="#2f5fad" />
        <circle cx="24" cy="20" r="6" fill="#5b8def" />
        <path d="M14 36c2-7 18-7 20 0" fill="#5b8def" />
      </svg>
    ),
    notes: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="10" y="6" width="24" height="34" rx="1" fill="#fff8e8" stroke="#6b7280" />
        <path d="M14 8v30" stroke="#7eb6ef" strokeWidth="1.6" />
        <path d="M17 15h12M17 21h12M17 27h8" stroke="#6b7280" strokeWidth="2" />
        <path d="M28 34l10-10 4 4-10 10h-4z" fill="#f2c14e" stroke="#8a6a12" />
      </svg>
    ),
    help: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="16" fill="#d3e5fa" stroke="#2f5fad" />
        <path d="M20 19c.4-3 7.6-3.4 8 1 0 3-4 3.4-4 7" fill="none" stroke="#2f5fad" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="24" cy="34" r="1.6" fill="#2f5fad" />
      </svg>
    ),
  };
  return icons[id];
}

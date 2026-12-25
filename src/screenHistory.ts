import { chatFromLocation, roomFromLocation } from './jitsi';
import { isCompactViewport } from './compact';
import { DESKTOP_ORDER, type DeskWindow } from './deskLayout';
import type { WindowId } from './icons';
import { isLessonRoom } from './rooms';

export const SCREEN_KEY = 'mamaScreen';

export type NannyTab = 'list' | 'post';

export type ScreenSnap = {
  lesson: boolean;
  compactActive: WindowId;
  moreOpen: boolean;
  startOpen: boolean;
  openIds: WindowId[];
  nannyTab: NannyTab;
  nannyId: string | null;
  nannyDetail: boolean;
  adminTab: string | null;
};

type HistoryState = {
  [SCREEN_KEY]?: ScreenSnap;
};

const listeners = new Set<(snap: ScreenSnap) => void>();

export function defaultScreenSnap(): ScreenSnap {
  const room = roomFromLocation();
  const chat = chatFromLocation();
  const lesson = isLessonRoom(room);
  return {
    lesson,
    compactActive: chat ? 'chat' : 'cabinet',
    moreOpen: false,
    startOpen: false,
    openIds: chat ? ['cabinet', 'chat'] : ['cabinet'],
    nannyTab: 'list',
    nannyId: null,
    nannyDetail: false,
    adminTab: null,
  };
}

export function isWindowId(value: unknown): value is WindowId {
  return typeof value === 'string' && (DESKTOP_ORDER as string[]).includes(value);
}

function asSnap(raw: unknown): ScreenSnap | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<ScreenSnap>;
  const openIds = Array.isArray(value.openIds) ? value.openIds.filter(isWindowId) : null;
  if (
    typeof value.lesson !== 'boolean' ||
    !isWindowId(value.compactActive) ||
    typeof value.moreOpen !== 'boolean' ||
    typeof value.startOpen !== 'boolean' ||
    !openIds ||
    (value.nannyTab !== 'list' && value.nannyTab !== 'post') ||
    (value.nannyId !== null && typeof value.nannyId !== 'string') ||
    typeof value.nannyDetail !== 'boolean' ||
    (value.adminTab !== null && typeof value.adminTab !== 'string')
  ) {
    return null;
  }
  return {
    lesson: value.lesson,
    compactActive: value.compactActive,
    moreOpen: value.moreOpen,
    startOpen: value.startOpen,
    openIds: openIds.length ? openIds : ['cabinet'],
    nannyTab: value.nannyTab,
    nannyId: value.nannyId ?? null,
    nannyDetail: value.nannyDetail,
    adminTab: value.adminTab ?? null,
  };
}

export function readScreenSnap(fallback = defaultScreenSnap()): ScreenSnap {
  const state = window.history.state as HistoryState | null;
  return asSnap(state?.[SCREEN_KEY]) ?? fallback;
}

export function snapsEqual(left: ScreenSnap, right: ScreenSnap) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function writeSnap(snap: ScreenSnap, mode: 'push' | 'replace') {
  const state = { ...(window.history.state as HistoryState | null), [SCREEN_KEY]: snap };
  if (mode === 'push') window.history.pushState(state, '');
  else window.history.replaceState(state, '');
}

export function replaceScreenSnap(patch: Partial<ScreenSnap>) {
  const next = { ...readScreenSnap(), ...patch };
  writeSnap(next, 'replace');
  return next;
}

export function pushScreenSnap(patch: Partial<ScreenSnap>) {
  const current = readScreenSnap();
  const next = { ...current, ...patch };
  if (snapsEqual(current, next)) return current;
  writeSnap(next, 'push');
  return next;
}

export function openIdsFromWindows(windows: DeskWindow[]) {
  return windows.filter((item) => item.open).map((item) => item.id);
}

export function applyOpenIds(windows: DeskWindow[], openIds: WindowId[]) {
  const open = new Set(openIds);
  return windows.map((item) => ({
    ...item,
    open: open.has(item.id),
    minimized: open.has(item.id) ? false : item.minimized,
  }));
}

export function subscribeScreenSnap(listener: (snap: ScreenSnap) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitScreenSnap() {
  const snap = readScreenSnap();
  for (const listener of listeners) listener(snap);
}

let historyUsers = 0;
let stopHistory: (() => void) | null = null;

export function startScreenHistory() {
  historyUsers += 1;
  if (historyUsers === 1) {
    const current = asSnap((window.history.state as HistoryState | null)?.[SCREEN_KEY]);
    if (!current) writeSnap(defaultScreenSnap(), 'replace');
    const onPop = () => emitScreenSnap();
    window.addEventListener('popstate', onPop);
    stopHistory = () => window.removeEventListener('popstate', onPop);
  }
  return () => {
    historyUsers = Math.max(0, historyUsers - 1);
    if (historyUsers === 0) {
      stopHistory?.();
      stopHistory = null;
    }
  };
}

export function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

export function isHomeScreen(snap: ScreenSnap, compact = isCompactViewport()) {
  if (snap.lesson || snap.moreOpen || snap.startOpen || snap.nannyDetail || snap.nannyTab === 'post') return false;
  if (compact) return snap.compactActive === 'cabinet';
  return snap.openIds.length === 1 && snap.openIds[0] === 'cabinet';
}

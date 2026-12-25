import type { WindowId } from './icons';

export interface DeskWindow {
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

export const WINDOW_META: Record<WindowId, { title: string; label: string; w: number; h: number }> = {
  cabinet: { title: 'Кабинет', label: 'Кабинет', w: 560, h: 540 },
  nannies: { title: 'Няни и логопеды', label: 'Няни', w: 780, h: 640 },
  call: { title: 'Созвон с логопедом', label: 'Созвон', w: 720, h: 520 },
  chat: { title: 'Чат', label: 'Чат', w: 520, h: 500 },
  practice: { title: 'Упражнения', label: 'Упражнения', w: 680, h: 560 },
  booking: { title: 'Запись', label: 'Запись', w: 420, h: 540 },
  notes: { title: 'Задание.txt - Блокнот', label: 'Блокнот', w: 420, h: 340 },
  profile: { title: 'Личный кабинет', label: 'Моё', w: 520, h: 560 },
  help: { title: 'Справка', label: 'Справка', w: 460, h: 460 },
};

export const DESKTOP_ORDER: WindowId[] = ['cabinet', 'nannies', 'call', 'chat', 'practice', 'booking', 'notes', 'profile', 'help'];
export const SESSION_IDS: WindowId[] = ['call', 'chat'];
export const PHONE_TABS: WindowId[] = ['cabinet', 'nannies', 'call', 'chat'];
export const PHONE_MORE: WindowId[] = ['profile', 'booking', 'practice', 'notes', 'help'];
export const ICON_W = 76;
export const ICON_H = 76;
export const ICON_ORIGIN = { x: 10, y: 12 };

export type IconPoint = { x: number; y: number };

export function defaultIconPositions(): Record<WindowId, IconPoint> {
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

export function clampIcon(point: IconPoint, width: number, height: number): IconPoint {
  return {
    x: Math.min(Math.max(0, point.x), Math.max(0, width - ICON_W)),
    y: Math.min(Math.max(0, point.y), Math.max(0, height - 30 - ICON_H)),
  };
}

export function clampWindow(item: DeskWindow, width: number, height: number): DeskWindow {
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

export function initialWindows(openCall: boolean, openChat: boolean): DeskWindow[] {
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
    maximized: (id === 'call' && openCall) || (id === 'chat' && openChat && !openCall),
    open: id === 'cabinet' || (id === 'call' && openCall) || (id === 'chat' && (openChat || openCall)),
  }));
  if (openCall) {
    const call = windows.find((item) => item.id === 'call');
    if (call) call.z = DESKTOP_ORDER.length + 2;
  } else if (openChat) {
    const chat = windows.find((item) => item.id === 'chat');
    if (chat) chat.z = DESKTOP_ORDER.length + 2;
  }
  return windows.map((item) => clampWindow(item, width, height));
}

export function raiseWindow(list: DeskWindow[], id: WindowId) {
  const top = Math.max(0, ...list.map((item) => item.z)) + 1;
  return list.map((item) => (item.id === id ? { ...item, z: top, minimized: false, open: true } : item));
}

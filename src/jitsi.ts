import { clinic } from './config';

export function makeRoomCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (byte) => byte.toString(36).padStart(2, '0')).join('').slice(0, 8);
  return `${clinic.roomPrefix}-${token}`;
}

export function roomFromLocation() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') ?? '').trim();
}

export function inviteLink(room: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('room', room);
  return url.toString();
}

export function isZoomUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return /(^|\.)zoom\.us$/i.test(url.hostname) || /(^|\.)zoom\.com$/i.test(url.hostname);
  } catch {
    return false;
  }
}

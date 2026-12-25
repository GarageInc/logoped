import { clinic } from './config';

function makeCode(prefix: string) {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (byte) => byte.toString(36).padStart(2, '0')).join('').slice(0, 8);
  return `${prefix}-${token}`;
}

export function makeRoomCode() {
  return makeCode(clinic.roomPrefix);
}

export function makeChatCode() {
  return makeCode(clinic.chatPrefix);
}

export function roomFromLocation() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') ?? '').trim();
}

export function chatFromLocation() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('chat') ?? '').trim();
}

function publicInviteUrl() {
  return new URL(clinic.publicUrl);
}

export function inviteLink(room: string) {
  const url = publicInviteUrl();
  url.searchParams.set('room', room);
  return url.toString();
}

export function chatInviteLink(room: string) {
  const url = publicInviteUrl();
  if (room.startsWith('MamaKabinet-')) {
    url.searchParams.set('room', room);
    return url.toString();
  }
  url.searchParams.set('chat', room);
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

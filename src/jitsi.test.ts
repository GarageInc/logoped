import { afterEach, describe, expect, it } from 'vitest';
import { chatFromLocation, chatInviteLink, inviteLink, isZoomUrl, roomFromLocation } from './jitsi';

afterEach(() => {
  window.history.replaceState({}, '', '/');
});

describe('ссылки кабинета', () => {
  it('читает комнату и чат из адреса', () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    expect(roomFromLocation()).toBe('MamaKabinet-abc12');
    window.history.replaceState({}, '', '/?chat=MamaChat-abc12');
    expect(chatFromLocation()).toBe('MamaChat-abc12');
  });

  it('ссылка занятия убирает chat и ставит room', () => {
    window.history.replaceState({}, '', '/?chat=MamaChat-old');
    const url = new URL(inviteLink('MamaKabinet-abc12'));
    expect(url.origin).toBe('https://mamin-kabinet.pages.dev');
    expect(url.searchParams.get('room')).toBe('MamaKabinet-abc12');
    expect(url.searchParams.get('chat')).toBeNull();
  });

  it('ссылка занятия из чата тоже ведёт на room', () => {
    window.history.replaceState({}, '', '/');
    const url = new URL(chatInviteLink('MamaKabinet-abc12'));
    expect(url.searchParams.get('room')).toBe('MamaKabinet-abc12');
    expect(url.searchParams.get('chat')).toBeNull();
  });

  it('ссылка чата кабинета ставит chat', () => {
    window.history.replaceState({}, '', '/?room=MamaKabinet-abc12');
    const url = new URL(chatInviteLink('MamaChat-abc12'));
    expect(url.searchParams.get('chat')).toBe('MamaChat-abc12');
    expect(url.searchParams.get('room')).toBeNull();
  });
});

describe('запасной Zoom', () => {
  it('принимает только zoom.us и zoom.com', () => {
    expect(isZoomUrl('https://zoom.us/j/123')).toBe(true);
    expect(isZoomUrl('https://us02web.zoom.com/j/123')).toBe(true);
    expect(isZoomUrl('https://evil.example/zoom.us')).toBe(false);
    expect(isZoomUrl('not-a-url')).toBe(false);
    expect(isZoomUrl('')).toBe(false);
  });
});

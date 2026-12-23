import { vi } from 'vitest';

export function fakeTrack() {
  return {
    enabled: true,
    stop: vi.fn(),
    kind: 'video',
  };
}

export function fakeStream() {
  const audio = { ...fakeTrack(), kind: 'audio' };
  const video = fakeTrack();
  return {
    getTracks: () => [audio, video],
    getAudioTracks: () => [audio],
    getVideoTracks: () => [video],
    audio,
    video,
  };
}

export function mockCamera(stream = fakeStream()) {
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
  return { stream, getUserMedia };
}

export function mockCameraDenied() {
  const error = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
  const getUserMedia = vi.fn().mockRejectedValue(error);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
  return { getUserMedia };
}

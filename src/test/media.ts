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
  const tracks = [audio, video];
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((track) => track.kind === 'audio'),
    getVideoTracks: () => tracks.filter((track) => track.kind === 'video'),
    removeTrack: (track: (typeof tracks)[number]) => {
      const index = tracks.indexOf(track);
      if (index >= 0) tracks.splice(index, 1);
    },
    addTrack: (track: (typeof tracks)[number]) => {
      tracks.push(track);
    },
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

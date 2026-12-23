import Peer, { type DataConnection, type MediaConnection } from 'peerjs';

const PEER_OPTIONS = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      {
        urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
        username: 'peerjs',
        credential: 'peerjsp',
      },
    ],
  },
};

export function openCamera() {
  return navigator.mediaDevices.getUserMedia({
    audio: true,
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
  });
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function createPeer(id?: string) {
  return id ? new Peer(id, PEER_OPTIONS) : new Peer(PEER_OPTIONS);
}

export function waitForPeer(peer: Peer) {
  return new Promise<void>((resolve, reject) => {
    const onOpen = () => {
      cleanup();
      resolve();
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      peer.off('open', onOpen);
      peer.off('error', onError);
    };
    peer.on('open', onOpen);
    peer.on('error', onError);
  });
}

export function peerErrorText(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : '';
  const type = error && typeof error === 'object' && 'type' in error ? String((error as { type?: string }).type) : '';
  const hay = `${type} ${message}`.toLowerCase();
  if (hay.includes('unavailable-id') || hay.includes('is taken')) {
    return 'Эта комната уже открыта в другом браузере. Создайте новую или подождите.';
  }
  if (hay.includes('peer-unavailable') || hay.includes('could not connect to peer')) {
    return 'Собеседник ещё не в комнате.';
  }
  if (hay.includes('network') || hay.includes('socket') || hay.includes('lost connection')) {
    return 'Нет связи с сервером соединения. Проверьте интернет и попробуйте ещё раз.';
  }
  if (hay.includes('browser-incompatible')) {
    return 'Этот браузер не умеет прямой созвон. Откройте сайт в Chrome, Safari или Firefox.';
  }
  if (hay.includes('permission') || hay.includes('notallowed') || hay.includes('denied')) {
    return 'Разрешите камеру и микрофон, затем войдите снова.';
  }
  if (hay.includes('notfound') || hay.includes('requested device not found')) {
    return 'Камера или микрофон не найдены.';
  }
  if (hay.includes('notreadable') || hay.includes('could not start')) {
    return 'Камера или микрофон заняты другой программой.';
  }
  return fallback;
}

export function attachStream(video: HTMLVideoElement | null, stream: MediaStream | null) {
  if (!video) return;
  video.srcObject = stream;
  if (stream) void video.play().catch(() => undefined);
}

export type { DataConnection, MediaConnection, Peer };

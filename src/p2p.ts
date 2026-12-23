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

export type CameraFacing = 'user' | 'environment';

export function openCamera(facing: CameraFacing = 'user') {
  return navigator.mediaDevices.getUserMedia({
    audio: true,
    video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
}

export async function replaceCameraTrack(stream: MediaStream, facing: CameraFacing) {
  const next = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  const fresh = next.getVideoTracks()[0];
  if (!fresh) {
    stopStream(next);
    throw new Error('Камера не найдена');
  }
  for (const track of stream.getVideoTracks()) {
    stream.removeTrack(track);
    track.stop();
  }
  stream.addTrack(fresh);
  return fresh;
}

export async function replacePeerVideo(call: MediaConnection | null, track: MediaStreamTrack) {
  const sender = call?.peerConnection?.getSenders().find((item) => item.track?.kind === 'video');
  if (sender) await sender.replaceTrack(track);
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function createPeer(id?: string) {
  return id ? new Peer(id, PEER_OPTIONS) : new Peer(PEER_OPTIONS);
}

export function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function errorHay(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  const type = error && typeof error === 'object' && 'type' in error ? String((error as { type?: string }).type) : '';
  return `${type} ${message}`.toLowerCase();
}

export function isUnavailableId(error: unknown) {
  const hay = errorHay(error);
  return hay.includes('unavailable-id') || hay.includes('is taken');
}

export function isCameraError(error: unknown) {
  const hay = errorHay(error);
  return (
    hay.includes('permission') ||
    hay.includes('notallowed') ||
    hay.includes('denied') ||
    hay.includes('notfound') ||
    hay.includes('notreadable') ||
    hay.includes('device')
  );
}

export function listDataConnections(peer: Peer) {
  const bag = peer.connections as Record<string, Array<DataConnection | { type?: string }>>;
  const found: DataConnection[] = [];
  for (const list of Object.values(bag ?? {})) {
    for (const item of list ?? []) {
      if (item && (item as DataConnection).type === 'data') found.push(item as DataConnection);
    }
  }
  return found;
}

export function existingDataConnection(peer: Peer, room: string) {
  const matches = listDataConnections(peer).filter((conn) => !room || conn.peer === room || !conn.peer);
  return matches.find((conn) => conn.open) ?? matches[0] ?? null;
}

export function waitForPeer(peer: Peer) {
  if (peer.open) return Promise.resolve();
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

export function reconnectPeer(peer: Peer) {
  if (peer.destroyed) return false;
  if (!peer.disconnected) return true;
  try {
    peer.reconnect();
    return true;
  } catch {
    return false;
  }
}

export function watchIce(call: MediaConnection, onBad: () => void) {
  let stopped = false;
  let detachPc: () => void = () => undefined;

  const notify = () => {
    if (stopped) return;
    onBad();
  };

  const onIce = (state: RTCIceConnectionState) => {
    if (state === 'disconnected' || state === 'failed' || state === 'closed') notify();
  };

  call.on('iceStateChanged', onIce);

  const attachPc = () => {
    detachPc();
    const pc = call.peerConnection;
    if (!pc) return;
    const onPc = () => {
      const ice = pc.iceConnectionState;
      const conn = pc.connectionState;
      if (
        ice === 'disconnected' ||
        ice === 'failed' ||
        ice === 'closed' ||
        conn === 'disconnected' ||
        conn === 'failed' ||
        conn === 'closed'
      ) {
        notify();
      }
    };
    pc.addEventListener('iceconnectionstatechange', onPc);
    pc.addEventListener('connectionstatechange', onPc);
    detachPc = () => {
      pc.removeEventListener('iceconnectionstatechange', onPc);
      pc.removeEventListener('connectionstatechange', onPc);
    };
  };

  attachPc();
  const poll = window.setInterval(() => {
    if (stopped) return;
    if (!call.peerConnection) return;
    attachPc();
    window.clearInterval(poll);
  }, 250);
  const pollStop = window.setTimeout(() => window.clearInterval(poll), 10000);

  return () => {
    stopped = true;
    window.clearInterval(poll);
    window.clearTimeout(pollStop);
    call.off('iceStateChanged', onIce);
    detachPc();
  };
}

export function peerErrorText(error: unknown, fallback: string) {
  const hay = errorHay(error);
  if (hay.includes('unavailable-id') || hay.includes('is taken')) {
    return 'Эта комната уже открыта в другом браузере. Создайте новую или подождите.';
  }
  if (hay.includes('peer-unavailable') || hay.includes('could not connect to peer')) {
    return 'Собеседник ещё не в комнате.';
  }
  if (hay.includes('network') || hay.includes('socket') || hay.includes('lost connection')) {
    return 'Нет связи с сервером соединения. Проверьте интернет и попробуйте ещё раз.';
  }
  if (hay.includes('disconnected') || hay.includes('reconnect')) {
    return 'Связь с сервером соединения оборвалась. Восстанавливаем.';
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

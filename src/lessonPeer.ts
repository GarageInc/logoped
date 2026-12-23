import type { Peer } from './p2p';

type LessonPeer = {
  room: string;
  peer: Peer;
  role: 'host' | 'guest';
};

let current: LessonPeer | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function registerLessonPeer(next: LessonPeer) {
  current = next;
  emit();
}

export function unregisterLessonPeer(peer: Peer | null) {
  if (!peer || current?.peer !== peer) return;
  current = null;
  emit();
}

export function getLessonPeer(room?: string) {
  if (!current) return null;
  if (room && current.room !== room) return null;
  return current;
}

export function subscribeLessonPeer(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

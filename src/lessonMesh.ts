export const LESSON_MAX_PEOPLE = 6;

export type LessonRosterPeer = {
  id: string;
  name: string;
};

export type RosterPacket = {
  kind: 'roster';
  peers: LessonRosterPeer[];
};

export type FullPacket = {
  kind: 'full';
};

export function lessonSeatsLeft(people: number) {
  return Math.max(0, LESSON_MAX_PEOPLE - people);
}

export function canAcceptLessonGuest(remoteCount: number) {
  return remoteCount + 1 < LESSON_MAX_PEOPLE;
}

export function shouldCallPeer(selfId: string, otherId: string, hostId: string) {
  if (!selfId || !otherId || selfId === otherId) return false;
  if (otherId === hostId) return selfId !== hostId;
  if (selfId === hostId) return false;
  return selfId < otherId;
}

export function isLessonName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 40;
}

export function isRosterPacket(value: unknown): value is RosterPacket {
  if (!value || typeof value !== 'object') return false;
  const packet = value as RosterPacket;
  if (packet.kind !== 'roster' || !Array.isArray(packet.peers)) return false;
  return packet.peers.every(
    (peer) =>
      peer &&
      typeof peer === 'object' &&
      typeof peer.id === 'string' &&
      peer.id.length >= 4 &&
      peer.id.length <= 64 &&
      isLessonName(peer.name),
  );
}

export function isFullPacket(value: unknown): value is FullPacket {
  return Boolean(value && typeof value === 'object' && (value as FullPacket).kind === 'full');
}

function peopleLabel(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} человек`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} человека`;
  return `${count} человек`;
}

export function lessonLiveStatus(remoteCount: number, waiting: string) {
  if (remoteCount <= 0) return waiting;
  if (remoteCount === 1) return 'Собеседник на связи.';
  return `На занятии ${peopleLabel(remoteCount + 1)}.`;
}

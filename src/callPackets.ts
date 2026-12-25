import type { ChatPacket } from './chatStore';
import type { FullPacket, RosterPacket } from './lessonMesh';

export type HelloPacket = { kind: 'hello'; name: string };
export type CallPacket = ChatPacket | HelloPacket | RosterPacket | FullPacket;

export function isHelloPacket(value: unknown): value is HelloPacket {
  if (!value || typeof value !== 'object') return false;
  const packet = value as HelloPacket;
  return packet.kind === 'hello' && typeof packet.name === 'string' && packet.name.trim().length > 0 && packet.name.length <= 40;
}

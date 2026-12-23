import { backendConfigured, chatSenderKey, fetchChatMessages, sendChatMessage } from './backend';
import { randomHex } from './ids';
import { rememberChatRoom } from './profileStore';
import { readLocal, writeLocal } from './storage';

export type ChatMessage = {
  id: string;
  name: string;
  text: string;
  at: number;
  mine?: boolean;
};

export type ChatPacket =
  | { kind: 'sync'; messages: ChatMessage[] }
  | { kind: 'msg'; message: ChatMessage }
  | { kind: 'react'; emoji: string; name: string; at: number };

export const CHAT_REACTIONS = ['👍', '❤️', '😊', '👏', '🎉'] as const;
export const CHAT_INSERT_EMOJI = ['😀', '🙂', '😉', '😅', '😢', '😮'] as const;
export const CHAT_INSERT_EMOJI_WIDE = ['😀', '🙂', '😉', '😅', '😢', '😮', '❤️', '👍'] as const;
export const CHAT_TEXT_LIMIT = 2000;
export const CHAT_NAME_LIMIT = 40;

export function clipChatName(value: string) {
  return value.trim().slice(0, CHAT_NAME_LIMIT);
}

export function reactionText(emoji: string) {
  return `реакция ${emoji}`;
}

export function makeOutgoingMessage(name: string, text: string): ChatMessage {
  return {
    id: makeMessageId(),
    name: clipChatName(name) || 'Гость',
    text,
    at: Date.now(),
    mine: true,
  };
}

export function appendDraftEmoji(draft: string, emoji: string) {
  return `${draft}${emoji}`.slice(0, CHAT_TEXT_LIMIT);
}

export function chatStorageKey(room: string) {
  return `mama-chat-${room}`;
}

export function isFiniteTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1e15;
}

export function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false;
  const item = value as ChatMessage;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    item.id.length <= 64 &&
    typeof item.name === 'string' &&
    item.name.length <= 40 &&
    typeof item.text === 'string' &&
    isFiniteTime(item.at) &&
    item.text.trim().length > 0 &&
    item.text.length <= 2000
  );
}

export function isReactionEmoji(value: unknown): value is (typeof CHAT_REACTIONS)[number] {
  return typeof value === 'string' && (CHAT_REACTIONS as readonly string[]).includes(value);
}

export function publicMessage(message: ChatMessage): ChatMessage {
  return { id: message.id, name: message.name, text: message.text, at: message.at };
}

export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const map = new Map<string, ChatMessage>();
  for (const item of [...current, ...incoming]) {
    if (!isChatMessage(item)) continue;
    const prev = map.get(item.id);
    map.set(item.id, { ...publicMessage(item), mine: Boolean(prev?.mine || item.mine) });
  }
  return [...map.values()].sort((a, b) => a.at - b.at).slice(-200);
}

export function loadMessages(room: string): ChatMessage[] {
  try {
    const raw = readLocal(chatStorageKey(room));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed.filter(isChatMessage) : [];
  } catch {
    return [];
  }
}

export function saveMessages(room: string, messages: ChatMessage[]) {
  const next = messages.slice(-200);
  const saved = writeLocal(chatStorageKey(room), JSON.stringify(next));
  if (saved) rememberChatRoom(room, next);
  return saved;
}

export function makeMessageId() {
  return randomHex(6);
}

export function formatTime(at: number) {
  if (!isFiniteTime(at)) return '';
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function chatSender() {
  return chatSenderKey();
}

export async function pullRemoteMessages(room: string, senderKey: string) {
  if (!backendConfigured() || !room) return null;
  return fetchChatMessages(room, senderKey);
}

export async function persistRemoteMessage(input: {
  id: string;
  room: string;
  name: string;
  text: string;
  senderKey: string;
  at: number;
}) {
  if (!backendConfigured()) return false;
  return sendChatMessage(input);
}

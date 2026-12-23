import type { FormEvent, ReactNode, RefObject } from 'react';
import { LocalOnlyNote } from './LocalOnlyNote';
import {
  CHAT_INSERT_EMOJI_WIDE,
  CHAT_NAME_LIMIT,
  CHAT_REACTIONS,
  CHAT_TEXT_LIMIT,
  type ChatMessage,
} from './chatStore';
import { ChatCompose, ChatInsertEmoji, ChatLog, ChatReactions } from './ChatWidgets';
import { roomKindLabel } from './rooms';

export type ChatRole = 'host' | 'guest';

export function ChatLobby({
  shared,
  role,
  name,
  room,
  status,
  onRole,
  onName,
  onRoom,
  onCreateRoom,
  onCopyInvite,
  onJoin,
}: {
  shared: boolean;
  role: ChatRole;
  name: string;
  room: string;
  status: string;
  onRole: (role: ChatRole) => void;
  onName: (value: string) => void;
  onRoom: (value: string) => void;
  onCreateRoom: () => void;
  onCopyInvite: () => void;
  onJoin: () => void;
}) {
  return (
    <div className="panel">
      <h2>Чат на сайте</h2>
      <p className="panel-lead">
        {shared
          ? 'Один чат для кабинета и занятия. Комнату чата создают здесь. Комнату занятия открывает логопед в Созвоне, сюда заходят по тому же коду. История сохраняется, её увидит тот, кто знает код.'
          : 'Переписка идёт напрямую между двумя браузерами. Можно написать логопеду или няне, если оба открыли одну комнату. Если чат не соединился, напишите в поддержку.'}
      </p>
      <div className="choice-row">
        <label>
          <input type="radio" name="chat-role" checked={role === 'host'} onChange={() => onRole('host')} />
          Я создаю комнату
        </label>
        <label>
          <input type="radio" name="chat-role" checked={role === 'guest'} onChange={() => onRole('guest')} />
          Я захожу по ссылке
        </label>
      </div>
      <label className="field">
        Имя в чате
        <input
          value={name}
          onChange={(event) => onName(event.target.value.slice(0, CHAT_NAME_LIMIT))}
          autoComplete="name"
          maxLength={CHAT_NAME_LIMIT}
        />
      </label>
      <label className="field">
        Код комнаты
        <input
          value={room}
          onChange={(event) => onRoom(event.target.value)}
          placeholder={role === 'guest' ? 'Код из ссылки' : 'Создайте комнату'}
          maxLength={64}
        />
      </label>
      <div className="dialog-actions">
        {role === 'host' && (
          <button type="button" className="xp-btn" onClick={onCreateRoom}>
            Создать комнату
          </button>
        )}
        <button type="button" className="xp-btn" onClick={onCopyInvite}>
          Скопировать ссылку
        </button>
        <button type="button" className="xp-btn is-primary" onClick={onJoin}>
          Войти в чат
        </button>
      </div>
      {status && <p className="status-line">{status}</p>}
    </div>
  );
}

export function ChatRoom({
  room,
  live,
  status,
  messages,
  draft,
  floatEmoji,
  logRef,
  onCopyInvite,
  onLeave,
  onDraft,
  onInsertEmoji,
  onSend,
  onReact,
}: {
  room: string;
  live: boolean;
  status: string;
  messages: ChatMessage[];
  draft: string;
  floatEmoji: string;
  logRef: RefObject<HTMLDivElement | null>;
  onCopyInvite: () => void;
  onLeave: () => void;
  onDraft: (value: string) => void;
  onInsertEmoji: (emoji: string) => void;
  onSend: (event: FormEvent) => void;
  onReact: (emoji: (typeof CHAT_REACTIONS)[number]) => void;
}) {
  const kind = roomKindLabel(room);
  const roomKind = kind === 'комната' ? '' : kind;
  return (
    <>
      <div className="chat-head">
        <strong>{room}</strong>
        {roomKind && <span className="chat-kind">{roomKind}</span>}
        <span>{live ? 'на связи' : 'ждём собеседника'}</span>
        <button type="button" className="xp-btn" onClick={onCopyInvite}>
          Ссылка
        </button>
        <button type="button" className="xp-btn" onClick={onLeave}>
          Выйти
        </button>
      </div>
      <ChatLog messages={messages} logRef={logRef} floatEmoji={floatEmoji} />
      <ChatReactions onReact={onReact} className="chat-reactions" buttonClassName="xp-btn chat-emoji-btn" />
      <ChatInsertEmoji
        emojis={CHAT_INSERT_EMOJI_WIDE}
        label="Смайлы в сообщение"
        onInsert={onInsertEmoji}
      />
      <ChatCompose draft={draft} onDraft={(value) => onDraft(value.slice(0, CHAT_TEXT_LIMIT))} onSubmit={onSend} />
      {status && <p className="status-line">{status}</p>}
    </>
  );
}

export function ChatShell({ shared, children }: { shared: boolean; children: ReactNode }) {
  return (
    <div className="chat-panel">
      <LocalOnlyNote
        extra={
          shared
            ? 'История комнаты сохраняется. Её может прочитать каждый, кто знает код комнаты.'
            : 'Другой человек увидит сообщения, только пока вы оба в одной комнате.'
        }
      />
      {children}
    </div>
  );
}

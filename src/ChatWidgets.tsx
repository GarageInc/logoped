import type { FormEvent, RefObject } from 'react';
import { CHAT_REACTIONS, formatTime, isFiniteTime, type ChatMessage } from './chatStore';

export function ChatLog({
  messages,
  logRef,
  floatEmoji,
}: {
  messages: ChatMessage[];
  logRef: RefObject<HTMLDivElement | null>;
  floatEmoji?: string;
}) {
  return (
    <div className="chat-log" ref={logRef} aria-live="polite">
      {messages.length === 0 && <p className="chat-empty">Пока нет сообщений. Напишите первое.</p>}
      {messages.map((item) => (
        <article key={item.id} className={item.mine ? 'is-mine' : ''}>
          <header>
            <strong>{item.name}</strong>
            <time dateTime={isFiniteTime(item.at) ? new Date(item.at).toISOString() : undefined}>{formatTime(item.at)}</time>
          </header>
          <p>{item.text}</p>
        </article>
      ))}
      {floatEmoji ? (
        <div className="chat-float" aria-hidden="true">
          {floatEmoji}
        </div>
      ) : null}
    </div>
  );
}

export function ChatReactions({
  onReact,
  className,
  buttonClassName = 'xp-btn',
}: {
  onReact: (emoji: (typeof CHAT_REACTIONS)[number]) => void;
  className: string;
  buttonClassName?: string;
}) {
  return (
    <div className={className} role="group" aria-label="Реакции">
      {CHAT_REACTIONS.map((emoji) => (
        <button key={emoji} type="button" className={buttonClassName} onClick={() => onReact(emoji)}>
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function ChatInsertEmoji({
  emojis,
  onInsert,
  label,
}: {
  emojis: readonly string[];
  onInsert: (emoji: string) => void;
  label: string;
}) {
  return (
    <div className="chat-emoji-row" role="group" aria-label={label}>
      {emojis.map((emoji) => (
        <button key={emoji} type="button" className="chat-emoji-btn" onClick={() => onInsert(emoji)}>
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function ChatCompose({
  draft,
  onDraft,
  onSubmit,
}: {
  draft: string;
  onDraft: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <form className="chat-compose" onSubmit={onSubmit}>
      <label className="field">
        Сообщение
        <input value={draft} onChange={(event) => onDraft(event.target.value)} maxLength={2000} />
      </label>
      <button type="submit" className="xp-btn is-primary">
        Отправить
      </button>
    </form>
  );
}

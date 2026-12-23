import type { FormEvent, ReactNode, RefObject } from 'react';
import { clinic } from './config';
import {
  CHAT_INSERT_EMOJI,
  CHAT_REACTIONS,
  type ChatMessage,
} from './chatStore';
import { ChatCompose, ChatInsertEmoji, ChatLog, ChatReactions } from './ChatWidgets';
import { LocalOnlyNote } from './LocalOnlyNote';

export type CallRole = 'patient' | 'therapist';

export function ZoomFallback({
  role,
  zoomLink,
  onZoomLink,
  onOpenZoom,
}: {
  role: CallRole;
  zoomLink: string;
  onZoomLink: (value: string) => void;
  onOpenZoom: () => void;
}) {
  return (
    <div className="call-fallback">
      <p>
        Прямой созвон может не пройти в этой сети. Откройте Zoom или напишите в поддержку:{' '}
        <a href={clinic.support.telegram} target="_blank" rel="noopener noreferrer">
          Telegram {clinic.support.telegramLabel}
        </a>
        .
      </p>
      {role === 'therapist' && (
        <label className="field">
          Ссылка Zoom
          <input value={zoomLink} onChange={(event) => onZoomLink(event.target.value)} placeholder="https://zoom.us/j/..." />
        </label>
      )}
      {role !== 'therapist' && clinic.zoomUrl ? <p>Если логопед прислал Zoom, вставьте ссылку ниже.</p> : null}
      {role !== 'therapist' && (
        <label className="field">
          Ссылка Zoom
          <input value={zoomLink} onChange={(event) => onZoomLink(event.target.value)} placeholder="https://zoom.us/j/..." />
        </label>
      )}
      <div className="dialog-actions">
        <button type="button" className="xp-btn is-primary" onClick={onOpenZoom}>
          Открыть Zoom
        </button>
      </div>
    </div>
  );
}

export function CallLobby({
  role,
  name,
  room,
  status,
  fallback,
  onRole,
  onName,
  onRoom,
  onCreateRoom,
  onCopyInvite,
  onStart,
}: {
  role: CallRole;
  name: string;
  room: string;
  status: string;
  fallback: ReactNode;
  onRole: (role: CallRole) => void;
  onName: (value: string) => void;
  onRoom: (value: string) => void;
  onCreateRoom: () => void;
  onCopyInvite: () => void;
  onStart: () => void;
}) {
  return (
    <div className="panel">
      <h2>Видеосвязь с логопедом</h2>
      <LocalOnlyNote extra="Камера включается только после входа в созвон. Прямая связь может не пройти в части сетей." />
      <p className="panel-lead">
        Занятие ведёт живой логопед. Мы сами логопеды, поэтому созвон сделали на своей платформе: видно лицо, губы
        и язык. Специалист открывает комнату, ученик заходит по ссылке.
      </p>
      <div className="choice-row">
        <label>
          <input type="radio" name="call-role" checked={role === 'patient'} onChange={() => onRole('patient')} />
          Я ученик или родитель
        </label>
        <label>
          <input type="radio" name="call-role" checked={role === 'therapist'} onChange={() => onRole('therapist')} />
          Я логопед
        </label>
      </div>
      <label className="field">
        Имя на занятии
        <input value={name} onChange={(event) => onName(event.target.value)} autoComplete="name" maxLength={40} />
      </label>
      <label className="field">
        Код комнаты
        <input
          value={room}
          onChange={(event) => onRoom(event.target.value)}
          placeholder={role === 'patient' ? 'Код из ссылки логопеда' : 'Создайте комнату'}
          maxLength={64}
        />
      </label>
      <div className="dialog-actions">
        {role === 'therapist' && (
          <button type="button" className="xp-btn" onClick={onCreateRoom}>
            Создать комнату
          </button>
        )}
        <button type="button" className="xp-btn" onClick={onCopyInvite}>
          Скопировать ссылку
        </button>
        <button type="button" className="xp-btn is-primary" onClick={onStart}>
          Войти в созвон
        </button>
      </div>
      {fallback}
      {status && <p className="status-line">{status}</p>}
    </div>
  );
}

export function CallStage({
  shared,
  name,
  remoteName,
  status,
  messages,
  draft,
  floatReact,
  micOn,
  camOn,
  remoteVideo,
  localVideo,
  logRef,
  onDraft,
  onInsertEmoji,
  onSend,
  onReact,
  onToggleMic,
  onToggleCam,
  onCopyInvite,
  onHangUp,
}: {
  shared: boolean;
  name: string;
  remoteName: string;
  status: string;
  messages: ChatMessage[];
  draft: string;
  floatReact: string;
  micOn: boolean;
  camOn: boolean;
  remoteVideo: RefObject<HTMLVideoElement | null>;
  localVideo: RefObject<HTMLVideoElement | null>;
  logRef: RefObject<HTMLDivElement | null>;
  onDraft: (value: string) => void;
  onInsertEmoji: (emoji: string) => void;
  onSend: (event: FormEvent) => void;
  onReact: (emoji: (typeof CHAT_REACTIONS)[number]) => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onCopyInvite: () => void;
  onHangUp: () => void;
}) {
  return (
    <>
      <div className="call-stage">
        <div className="video-grid">
          <figure>
            <video ref={remoteVideo} autoPlay playsInline />
            <figcaption>{remoteName}</figcaption>
          </figure>
          <figure className="is-local">
            <video ref={localVideo} autoPlay muted playsInline />
            <figcaption>{name.trim() || 'Вы'}</figcaption>
          </figure>
          {floatReact && <div className="call-reaction-float">{floatReact}</div>}
        </div>
        <div className="call-chat">
          <LocalOnlyNote
            extra={
              shared
                ? 'История этой комнаты сохраняется. Её увидит тот, кто знает код.'
                : 'Сообщения этой комнаты сохраняются в браузере. Собеседник получит их, пока вы оба на связи.'
            }
          />
          <ChatLog messages={messages} logRef={logRef} />
          <ChatReactions onReact={onReact} className="call-react-row" />
          <ChatInsertEmoji
            emojis={CHAT_INSERT_EMOJI}
            label="Emoji"
            onInsert={onInsertEmoji}
          />
          <ChatCompose draft={draft} onDraft={onDraft} onSubmit={onSend} />
        </div>
      </div>
      <div className="call-bar call-controls">
        <span>{status}</span>
        <button type="button" className={`xp-btn${micOn ? '' : ' is-off'}`} onClick={onToggleMic}>
          {micOn ? 'Выключить микрофон' : 'Включить микрофон'}
        </button>
        <button type="button" className={`xp-btn${camOn ? '' : ' is-off'}`} onClick={onToggleCam}>
          {camOn ? 'Выключить камеру' : 'Включить камеру'}
        </button>
        <button type="button" className="xp-btn" onClick={onCopyInvite}>
          Скопировать ссылку
        </button>
        <button type="button" className="xp-btn" onClick={onHangUp}>
          Завершить
        </button>
      </div>
    </>
  );
}

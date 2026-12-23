import type { FormEvent, ReactNode, RefObject } from 'react';
import { clinic } from './config';
import { CHAT_INSERT_EMOJI, CHAT_REACTIONS, type ChatMessage } from './chatStore';
import { ChatCompose, ChatInsertEmoji, ChatLog, ChatReactions } from './ChatWidgets';
import { useCompact } from './compact';
import { LocalOnlyNote } from './LocalOnlyNote';
import { LessonPractice } from './Practice';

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
  invite,
  preview,
  role,
  name,
  room,
  status,
  micOn,
  camOn,
  localVideo,
  fallback,
  onRole,
  onName,
  onRoom,
  onCreateRoom,
  onCopyInvite,
  onPreview,
  onToggleMic,
  onToggleCam,
  onFlipCamera,
  onStart,
  onLeave,
}: {
  invite: boolean;
  preview: boolean;
  role: CallRole;
  name: string;
  room: string;
  status: string;
  micOn: boolean;
  camOn: boolean;
  localVideo: RefObject<HTMLVideoElement | null>;
  fallback: ReactNode;
  onRole: (role: CallRole) => void;
  onName: (value: string) => void;
  onRoom: (value: string) => void;
  onCreateRoom: () => void;
  onCopyInvite: () => void;
  onPreview: () => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onFlipCamera: () => void;
  onStart: () => void;
  onLeave: () => void;
}) {
  return (
    <div className="lesson-join">
      <div className="lesson-join-card">
        <p className="launch-kicker">{invite ? 'Занятие с логопедом' : clinic.name}</p>
        <h1>{invite ? 'Вас ждут на занятии' : 'Созвон с логопедом'}</h1>
        <p className="panel-lead">
          {invite
            ? 'Напишите имя, проверьте камеру и войдите. Роль и код комнаты уже взяты из ссылки.'
            : 'Логопед создаёт комнату и копирует ссылку. Ученик открывает ссылку и входит. Камера включается только после проверки.'}
        </p>
        {!invite && (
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
        )}
        <label className="field">
          Имя на занятии
          <input value={name} onChange={(event) => onName(event.target.value)} autoComplete="name" maxLength={40} />
        </label>
        {!invite && (
          <label className="field">
            Код комнаты
            <input
              value={room}
              onChange={(event) => onRoom(event.target.value)}
              placeholder={role === 'patient' ? 'Код из ссылки логопеда' : 'Создайте комнату'}
              maxLength={64}
            />
          </label>
        )}
        {preview && (
          <div className="lesson-preview">
            <video ref={localVideo} autoPlay muted playsInline />
            <p>{camOn ? 'Вас видно. Можно войти.' : 'Камера выключена. Вас не видно.'}</p>
          </div>
        )}
        <div className="dialog-actions lesson-join-actions">
          {!invite && role === 'therapist' && (
            <button type="button" className="xp-btn" onClick={onCreateRoom}>
              Создать комнату
            </button>
          )}
          {!invite && (
            <button type="button" className="xp-btn" onClick={onCopyInvite}>
              Скопировать ссылку
            </button>
          )}
          {!preview && (
            <button type="button" className="xp-btn is-primary" onClick={onPreview}>
              Проверить камеру
            </button>
          )}
          {preview && (
            <>
              <button type="button" className={`xp-btn${micOn ? '' : ' is-off'}`} onClick={onToggleMic}>
                {micOn ? 'Микрофон включён' : 'Микрофон выключен'}
              </button>
              <button type="button" className={`xp-btn${camOn ? '' : ' is-off'}`} onClick={onToggleCam}>
                {camOn ? 'Камера включена' : 'Камера выключена'}
              </button>
              <button type="button" className="xp-btn" onClick={onFlipCamera}>
                Сменить камеру
              </button>
              <button type="button" className="xp-btn is-primary" onClick={onStart}>
                Войти
              </button>
            </>
          )}
          <button type="button" className="xp-btn" onClick={onLeave}>
            В кабинет
          </button>
        </div>
        {fallback}
        {status && <p className="status-line">{status}</p>}
        <LocalOnlyNote extra="Камера включается только после проверки. Прямая связь может не пройти в части сетей." />
      </div>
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
  chatOpen,
  practiceOpen,
  remoteVideo,
  localVideo,
  logRef,
  onDraft,
  onInsertEmoji,
  onSend,
  onReact,
  onToggleMic,
  onToggleCam,
  onFlipCamera,
  onToggleChat,
  onTogglePractice,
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
  chatOpen: boolean;
  practiceOpen: boolean;
  remoteVideo: RefObject<HTMLVideoElement | null>;
  localVideo: RefObject<HTMLVideoElement | null>;
  logRef: RefObject<HTMLDivElement | null>;
  onDraft: (value: string) => void;
  onInsertEmoji: (emoji: string) => void;
  onSend: (event: FormEvent) => void;
  onReact: (emoji: (typeof CHAT_REACTIONS)[number]) => void;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onFlipCamera: () => void;
  onToggleChat: () => void;
  onTogglePractice: () => void;
  onCopyInvite: () => void;
  onHangUp: () => void;
}) {
  const compact = useCompact();
  const sideChat = !compact && chatOpen;

  return (
    <div className={`lesson-live${sideChat ? ' has-chat' : ''}${practiceOpen ? ' has-practice' : ''}`}>
      <div className="lesson-main">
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
          <p className="lesson-status">{status}</p>
        </div>
        {practiceOpen && (
          <aside className="lesson-panel" aria-label="Упражнения">
            <LessonPractice />
          </aside>
        )}
        {chatOpen && (compact || sideChat) && (
          <aside className={`lesson-panel call-chat${compact ? ' is-sheet' : ''}`} aria-label="Чат занятия">
            <LocalOnlyNote
              extra={
                shared
                  ? 'История этой комнаты сохраняется. Её увидит тот, кто знает код.'
                  : 'Сообщения этой комнаты сохраняются в браузере. Собеседник получит их, пока вы оба на связи.'
              }
            />
            <ChatLog messages={messages} logRef={logRef} />
            <ChatReactions onReact={onReact} className="call-react-row" />
            <ChatInsertEmoji emojis={CHAT_INSERT_EMOJI} label="Emoji" onInsert={onInsertEmoji} />
            <ChatCompose draft={draft} onDraft={onDraft} onSubmit={onSend} />
            {compact && (
              <button type="button" className="xp-btn" onClick={onToggleChat}>
                Закрыть чат
              </button>
            )}
          </aside>
        )}
      </div>
      <div className="lesson-bar">
        <button type="button" className={`xp-btn${micOn ? '' : ' is-off'}`} onClick={onToggleMic}>
          {micOn ? 'Микрофон' : 'Микрофон выкл'}
        </button>
        <button type="button" className={`xp-btn${camOn ? '' : ' is-off'}`} onClick={onToggleCam}>
          {camOn ? 'Камера' : 'Камера выкл'}
        </button>
        <button type="button" className="xp-btn" onClick={onFlipCamera}>
          Сменить камеру
        </button>
        <button type="button" className={`xp-btn${chatOpen ? ' is-primary' : ''}`} onClick={onToggleChat}>
          Чат
        </button>
        <button type="button" className={`xp-btn${practiceOpen ? ' is-primary' : ''}`} onClick={onTogglePractice}>
          Упражнения
        </button>
        <button type="button" className="xp-btn" onClick={onCopyInvite}>
          Ссылка
        </button>
        <button type="button" className="xp-btn lesson-hangup" onClick={onHangUp}>
          Завершить
        </button>
      </div>
    </div>
  );
}

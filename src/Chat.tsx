import { useEffect, useRef, useState, type FormEvent } from 'react';
import { backendConfigured, chatSenderKey, fetchChatMessages, sendChatMessage } from './backend';
import { LocalOnlyNote } from './LocalOnlyNote';
import { chatFromLocation, chatInviteLink, makeChatCode } from './jitsi';
import { createPeer, peerErrorText, waitForPeer, type DataConnection, type Peer } from './p2p';

type ChatMessage = {
  id: string;
  name: string;
  text: string;
  at: number;
  mine?: boolean;
};

type ChatPacket =
  | { kind: 'sync'; messages: ChatMessage[] }
  | { kind: 'msg'; message: ChatMessage };

function readStored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode can block storage */
  }
}

function chatKey(room: string) {
  return `mama-chat-${room}`;
}

function loadMessages(room: string): ChatMessage[] {
  try {
    const raw = readStored(chatKey(room));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed.filter(isChatMessage) : [];
  } catch {
    return [];
  }
}

function saveMessages(room: string, messages: ChatMessage[]) {
  writeStored(chatKey(room), JSON.stringify(messages.slice(-200)));
}

function isFiniteTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1e15;
}

function isChatMessage(value: unknown): value is ChatMessage {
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

function publicMessage(message: ChatMessage): ChatMessage {
  return { id: message.id, name: message.name, text: message.text, at: message.at };
}

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const map = new Map<string, ChatMessage>();
  for (const item of [...current, ...incoming]) {
    if (!isChatMessage(item)) continue;
    const prev = map.get(item.id);
    map.set(item.id, { ...publicMessage(item), mine: Boolean(prev?.mine || item.mine) });
  }
  return [...map.values()].sort((a, b) => a.at - b.at).slice(-200);
}

function makeMessageId() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function formatTime(at: number) {
  if (!isFiniteTime(at)) return '';
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function ChatPanel() {
  const invited = chatFromLocation();
  const [role, setRole] = useState<'host' | 'guest'>(invited ? 'guest' : 'host');
  const [name, setName] = useState(() => readStored('mama-chat-name') ?? '');
  const [room, setRoom] = useState(invited);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  const [live, setLive] = useState(false);
  const [joined, setJoined] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const retryRef = useRef(0);
  const liveRef = useRef(false);
  const joinedRef = useRef(false);
  const aliveRef = useRef(true);
  const dialingRef = useRef(false);
  const roleRef = useRef(role);
  const roomRef = useRef(room);
  const nameRef = useRef(name);
  const logRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef(0);
  const shared = backendConfigured();
  const senderKeyRef = useRef(chatSenderKey());

  roomRef.current = room;
  nameRef.current = name;
  roleRef.current = role;
  joinedRef.current = joined;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      joinedRef.current = false;
      window.clearTimeout(retryRef.current);
      window.clearInterval(pollRef.current);
      connRef.current?.close();
      peerRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, joined]);

  const persist = (next: ChatMessage[]) => {
    setMessages(next);
    if (roomRef.current.trim()) saveMessages(roomRef.current.trim(), next);
  };

  const pullRemote = async (roomName: string) => {
    if (!shared || !roomName) return;
    const remote = await fetchChatMessages(roomName, senderKeyRef.current);
    if (!aliveRef.current || !remote) return;
    setMessages((current) => {
      const next = mergeMessages(current, remote);
      saveMessages(roomName, next);
      return next;
    });
  };

  const bindConnection = (conn: DataConnection) => {
    connRef.current = conn;
    dialingRef.current = true;
    conn.on('open', () => {
      if (connRef.current !== conn) return;
      liveRef.current = true;
      dialingRef.current = false;
      window.clearTimeout(retryRef.current);
      setLive(true);
      setStatus('Собеседник в чате.');
      const history = loadMessages(roomRef.current.trim()).map(publicMessage);
      conn.send({ kind: 'sync', messages: history } satisfies ChatPacket);
    });
    conn.on('data', (raw) => {
      const packet = raw as ChatPacket;
      if (!packet || typeof packet !== 'object') return;
      if (packet.kind === 'sync' && Array.isArray(packet.messages)) {
        setMessages((current) => {
          const next = mergeMessages(current, packet.messages);
          saveMessages(roomRef.current.trim(), next);
          return next;
        });
        return;
      }
      if (packet.kind === 'msg' && isChatMessage(packet.message)) {
        setMessages((current) => {
          const next = mergeMessages(current, [publicMessage(packet.message)]);
          saveMessages(roomRef.current.trim(), next);
          return next;
        });
      }
    });
    conn.on('close', () => {
      if (connRef.current !== conn) return;
      liveRef.current = false;
      dialingRef.current = false;
      setLive(false);
      if (!joinedRef.current) {
        setStatus(shared ? 'Собеседник вышел. История комнаты сохранена.' : 'Собеседник вышел. История осталась в этом браузере.');
        return;
      }
      setStatus('Связь оборвалась. Подключаемся снова...');
      if (roleRef.current === 'guest') {
        window.clearTimeout(retryRef.current);
        retryRef.current = window.setTimeout(() => {
          if (!liveRef.current) dialGuest(roomRef.current.trim());
        }, 1200);
      } else {
        setStatus(
          shared
            ? 'Собеседник вышел. История комнаты сохранена. Ждём повторного входа.'
            : 'Собеседник вышел. История осталась в этом браузере. Ждём повторного входа.',
        );
      }
    });
  };

  const leaveChat = () => {
    window.clearTimeout(retryRef.current);
    window.clearInterval(pollRef.current);
    joinedRef.current = false;
    dialingRef.current = false;
    connRef.current?.close();
    connRef.current = null;
    peerRef.current?.destroy();
    peerRef.current = null;
    liveRef.current = false;
    setLive(false);
    setJoined(false);
    setStatus(shared ? 'Чат закрыт. История комнаты сохранена.' : 'Чат закрыт. История осталась в этом браузере.');
  };

  const dialGuest = (roomName: string) => {
    const peer = peerRef.current;
    if (!peer || liveRef.current || !joinedRef.current) return;
    window.clearTimeout(retryRef.current);
    if (connRef.current?.open) {
      liveRef.current = true;
      setLive(true);
      return;
    }
    if (dialingRef.current && connRef.current && !connRef.current.open) {
      retryRef.current = window.setTimeout(() => {
        if (liveRef.current || connRef.current?.open) return;
        dialingRef.current = false;
        const prev = connRef.current;
        connRef.current = null;
        prev?.close();
        dialGuest(roomName);
      }, 8000);
      return;
    }
    dialingRef.current = true;
    const conn = peer.connect(roomName, { reliable: true });
    bindConnection(conn);
    setStatus('Подключаемся к чату...');
    retryRef.current = window.setTimeout(() => {
      if (!liveRef.current && !connRef.current?.open) dialGuest(roomName);
    }, 8000);
  };

  const joinChat = async () => {
    const displayName = name.trim();
    const roomName = room.trim();
    if (joinedRef.current) return;
    if (!displayName) {
      setStatus('Напишите, как вас показать в чате.');
      return;
    }
    if (!roomName) {
      setStatus('Создайте комнату или вставьте код из ссылки.');
      return;
    }
    if (shared && !/^MamaChat-[A-Za-z0-9_-]+$/.test(roomName)) {
      setStatus('Нужен код комнаты вида MamaChat-...');
      return;
    }
    writeStored('mama-chat-name', displayName);
    persist(loadMessages(roomName));
    joinedRef.current = true;
    setJoined(true);
    setStatus(role === 'host' ? 'Открываем комнату...' : 'Подключаемся к чату...');
    void pullRemote(roomName);
    window.clearInterval(pollRef.current);
    if (shared) {
      pollRef.current = window.setInterval(() => {
        void pullRemote(roomRef.current.trim());
      }, 2000);
    }

    try {
      if (role === 'host') {
        const peer = createPeer(roomName);
        peerRef.current = peer;
        peer.on('connection', (conn) => {
          const prev = connRef.current;
          connRef.current = null;
          prev?.close();
          bindConnection(conn);
        });
        peer.on('error', (error) => {
          setStatus(peerErrorText(error, 'Не получилось открыть чат. Если связь не появится, напишите в поддержку.'));
        });
        await waitForPeer(peer);
        if (!aliveRef.current) {
          peer.destroy();
          return;
        }
        if (!liveRef.current) {
          setStatus(
            shared
              ? 'Комната открыта. Сообщения сохраняются, собеседник увидит их по ссылке.'
              : 'Комната открыта. Ждём собеседника по ссылке.',
          );
        }
        return;
      }

      const peer = createPeer();
      peerRef.current = peer;
      peer.on('error', (error) => {
        if (!liveRef.current) {
          const text = peerErrorText(error, 'Ждём собеседника в комнате... Если связь не появится, напишите в поддержку.');
          setStatus(text === 'Собеседник ещё не в комнате.' ? 'Ждём собеседника в комнате...' : text);
        }
      });
      await waitForPeer(peer);
      if (!aliveRef.current) {
        peer.destroy();
        return;
      }
      dialGuest(roomName);
    } catch (error) {
      if (!aliveRef.current) return;
      if (shared) {
        setStatus('Прямая связь не открылась. Сообщения всё равно сохраняются в комнате.');
        return;
      }
      joinedRef.current = false;
      setJoined(false);
      window.clearInterval(pollRef.current);
      peerRef.current?.destroy();
      peerRef.current = null;
      setStatus(peerErrorText(error, 'Не получилось открыть чат. Напишите в поддержку, если связь не появится.'));
    }
  };

  const createRoom = () => {
    const next = makeChatCode();
    setRoom(next);
    setRole('host');
    setStatus('Комната создана. Скопируйте ссылку и отправьте собеседнику.');
  };

  const copyInvite = async () => {
    if (!room.trim()) {
      setStatus('Сначала создайте комнату или вставьте код.');
      return;
    }
    try {
      await navigator.clipboard.writeText(chatInviteLink(room.trim()));
      setStatus('Ссылка скопирована.');
    } catch {
      setStatus(chatInviteLink(room.trim()));
    }
  };

  const sendMessage = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const message: ChatMessage = {
      id: makeMessageId(),
      name: nameRef.current.trim() || 'Гость',
      text,
      at: Date.now(),
      mine: true,
    };
    persist(mergeMessages(messages, [message]));
    setDraft('');
    if (connRef.current?.open) {
      connRef.current.send({ kind: 'msg', message: publicMessage(message) } satisfies ChatPacket);
      setStatus('Собеседник в чате.');
    } else if (!shared) {
      setStatus('Сообщение сохранено здесь. Собеседник получит его, только если вы останетесь в комнате и он зайдёт.');
    }
    if (shared) {
      void sendChatMessage({
        id: message.id,
        room: roomNameSafe(),
        name: message.name,
        text: message.text,
        senderKey: senderKeyRef.current,
        at: message.at,
      }).then((sent) => {
        if (!aliveRef.current) return;
        if (sent) {
          if (!connRef.current?.open) setStatus('Сообщение сохранено в комнате. Собеседник увидит его, когда откроет эту ссылку.');
          return;
        }
        if (!connRef.current?.open) {
          setStatus('Сообщение осталось здесь. Комната сейчас не записалась, напишите в поддержку, если собеседник его не увидит.');
        }
      });
    }
  };

  const roomNameSafe = () => roomRef.current.trim();

  return (
    <div className="chat-panel">
      <LocalOnlyNote
        extra={
          shared
            ? 'История комнаты сохраняется. Её увидит тот, кто знает код комнаты.'
            : 'Другой человек увидит сообщения, только пока вы оба в одной комнате.'
        }
      />
      {!joined ? (
        <div className="panel">
          <h2>Чат на сайте</h2>
          <p className="panel-lead">
            {shared
              ? 'Можно написать логопеду или няне. Один человек создаёт комнату, второй заходит по ссылке. История комнаты сохраняется.'
              : 'Переписка идёт напрямую между двумя браузерами. Можно написать логопеду или няне, если оба открыли одну комнату. Если чат не соединился, напишите в поддержку.'}
          </p>
          <div className="choice-row">
            <label>
              <input type="radio" name="chat-role" checked={role === 'host'} onChange={() => setRole('host')} />
              Я создаю комнату
            </label>
            <label>
              <input type="radio" name="chat-role" checked={role === 'guest'} onChange={() => setRole('guest')} />
              Я захожу по ссылке
            </label>
          </div>
          <label className="field">
            Имя в чате
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={40} />
          </label>
          <label className="field">
            Код комнаты
            <input
              value={room}
              onChange={(event) => setRoom(event.target.value)}
              placeholder={role === 'guest' ? 'Код из ссылки' : 'Создайте комнату'}
              maxLength={64}
            />
          </label>
          <div className="dialog-actions">
            {role === 'host' && (
              <button type="button" className="xp-btn" onClick={createRoom}>
                Создать комнату
              </button>
            )}
            <button type="button" className="xp-btn" onClick={() => void copyInvite()}>
              Скопировать ссылку
            </button>
            <button type="button" className="xp-btn is-primary" onClick={() => void joinChat()}>
              Войти в чат
            </button>
          </div>
          {status && <p className="status-line">{status}</p>}
        </div>
      ) : (
        <>
          <div className="chat-head">
            <strong>{room}</strong>
            <span>{live ? 'на связи' : 'ждём собеседника'}</span>
            <button type="button" className="xp-btn" onClick={() => void copyInvite()}>
              Ссылка
            </button>
            <button type="button" className="xp-btn" onClick={leaveChat}>
              Выйти
            </button>
          </div>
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
          </div>
          <form className="chat-compose" onSubmit={sendMessage}>
            <label className="field">
              Сообщение
              <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} />
            </label>
            <button type="submit" className="xp-btn is-primary">
              Отправить
            </button>
          </form>
          {status && <p className="status-line">{status}</p>}
        </>
      )}
    </div>
  );
}

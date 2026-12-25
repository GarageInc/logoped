import { useEffect, useRef, useState, type FormEvent } from 'react';
import { track } from './analytics';
import { backendConfigured } from './backend';
import { ChatLobby, ChatRoom, ChatShell, type ChatRole } from './ChatViews';
import {
  CHAT_REACTIONS,
  appendDraftEmoji,
  chatSender,
  clipChatName,
  isChatMessage,
  isFiniteTime,
  isReactionEmoji,
  loadMessages,
  makeMessageId,
  makeOutgoingMessage,
  mergeMessages,
  persistRemoteMessage,
  publicMessage,
  pullRemoteMessages,
  reactionText,
  saveMessages,
  type ChatMessage,
  type ChatPacket,
} from './chatStore';
import { copyText } from './clipboard';
import { chatFromLocation, chatInviteLink, makeChatCode, roomFromLocation } from './jitsi';
import { inviteFromLocation, roomAllowed } from './chatInvite';
import { getLessonPeer, subscribeLessonPeer } from './lessonPeer';
import {
  createPeer,
  existingDataConnection,
  listDataConnections,
  isUnavailableId,
  peerErrorText,
  reconnectPeer,
  waitForPeer,
  type DataConnection,
  type Peer,
} from './p2p';
import { isLessonRoom } from './rooms';
import { readDraft, rememberName, rememberedName, useDraft, writeDraft } from './drafts';
import { writeLocal } from './storage';

const NAME_KEY = 'mama-chat-name';

export function ChatPanel() {
  const invited = inviteFromLocation();
  const savedChatRole = readDraft<ChatRole | ''>('chatRole', '');
  const [role, setRoleState] = useState<ChatRole>(
    invited.room ? invited.role : savedChatRole === 'guest' || savedChatRole === 'host' ? savedChatRole : invited.role,
  );
  const [name, setNameState] = useState(() => clipChatName(rememberedName()));
  const [room, setRoomState] = useState(() => invited.room || readDraft('chatRoom', ''));
  const [draft, setDraft] = useDraft('chatDraft', '');
  const setRole = (value: ChatRole) => {
    setRoleState(value);
    if (!invited.room) writeDraft('chatRole', value);
  };
  const setName = (value: string) => {
    const next = clipChatName(value);
    setNameState(next);
    rememberName(next);
  };
  const setRoom = (value: string) => {
    setRoomState(value);
    if (!invited.room) writeDraft('chatRoom', value);
  };
  const [status, setStatus] = useState('');
  const [live, setLive] = useState(false);
  const [joined, setJoined] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [floatEmoji, setFloatEmoji] = useState('');
  const peerRef = useRef<Peer | null>(null);
  const ownedPeerRef = useRef(false);
  const connRef = useRef<DataConnection | null>(null);
  const extraConnsRef = useRef(new Set<DataConnection>());
  const ownedConnRef = useRef(false);
  const boundConnsRef = useRef(new WeakSet<DataConnection>());
  const retryRef = useRef(0);
  const hostRetryRef = useRef(0);
  const occupyDelayRef = useRef(800);
  const occupyingRef = useRef(false);
  const liveRef = useRef(false);
  const joinedRef = useRef(false);
  const aliveRef = useRef(true);
  const dialingRef = useRef(false);
  const roleRef = useRef(role);
  const roomRef = useRef(room);
  const nameRef = useRef(name);
  const logRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef(0);
  const lessonScanRef = useRef(0);
  const genRef = useRef(0);
  const floatTimerRef = useRef(0);
  const connHandlerRef = useRef<((conn: DataConnection) => void) | null>(null);
  const peerErrorHandlerRef = useRef<((error: Error) => void) | null>(null);
  const peerDisconnectedHandlerRef = useRef<(() => void) | null>(null);
  const shared = backendConfigured();
  const senderKeyRef = useRef(chatSender());

  roomRef.current = room;
  nameRef.current = name;
  roleRef.current = role;
  joinedRef.current = joined;

  const showFloat = (emoji: string) => {
    if (!emoji) return;
    setFloatEmoji(emoji);
    window.clearTimeout(floatTimerRef.current);
    floatTimerRef.current = window.setTimeout(() => {
      if (aliveRef.current) setFloatEmoji('');
    }, 1800);
  };

  const persist = (next: ChatMessage[]) => {
    setMessages(next);
    if (roomRef.current.trim()) saveMessages(roomRef.current.trim(), next);
  };

  const applyIncoming = (incoming: ChatMessage[]) => {
    setMessages((current) => {
      const next = mergeMessages(current, incoming);
      saveMessages(roomRef.current.trim(), next);
      return next;
    });
  };

  const pullRemote = async (roomName: string) => {
    if (!shared || !roomName) return;
    const remote = await pullRemoteMessages(roomName, senderKeyRef.current);
    if (!aliveRef.current || !remote) return;
    const cleaned = remote
      .map((item) => ({
        id: item.id,
        name: clipChatName(item.name || 'Гость') || 'Гость',
        text: item.text,
        at: item.at,
        mine: Boolean(item.mine),
      }))
      .filter(isChatMessage);
    setMessages((current) => {
      const next = mergeMessages(current, cleaned);
      saveMessages(roomName, next);
      return next;
    });
  };

  const unbindPeerListeners = () => {
    const peer = peerRef.current;
    if (!peer) return;
    if (connHandlerRef.current) peer.off('connection', connHandlerRef.current);
    if (peerErrorHandlerRef.current) peer.off('error', peerErrorHandlerRef.current);
    if (peerDisconnectedHandlerRef.current) peer.off('disconnected', peerDisconnectedHandlerRef.current);
    connHandlerRef.current = null;
    peerErrorHandlerRef.current = null;
    peerDisconnectedHandlerRef.current = null;
  };

  const releaseOwnedPeer = () => {
    window.clearTimeout(retryRef.current);
    window.clearTimeout(hostRetryRef.current);
    unbindPeerListeners();
    if (ownedConnRef.current) connRef.current?.close();
    for (const extra of extraConnsRef.current) extra.close();
    extraConnsRef.current.clear();
    connRef.current = null;
    ownedConnRef.current = false;
    if (ownedPeerRef.current) peerRef.current?.destroy();
    peerRef.current = null;
    ownedPeerRef.current = false;
    dialingRef.current = false;
    liveRef.current = false;
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      joinedRef.current = false;
      genRef.current += 1;
      window.clearTimeout(retryRef.current);
      window.clearTimeout(hostRetryRef.current);
      window.clearTimeout(floatTimerRef.current);
      window.clearInterval(pollRef.current);
      window.clearInterval(lessonScanRef.current);
      releaseOwnedPeer();
    };
    // releaseOwnedPeer reads refs only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, joined]);

  const lessonGroup = () => isLessonRoom(roomRef.current.trim()) && roleRef.current === 'host';

  const openChatConns = () => {
    const found: DataConnection[] = [];
    if (connRef.current?.open) found.push(connRef.current);
    for (const extra of extraConnsRef.current) {
      if (extra.open && extra !== connRef.current) found.push(extra);
    }
    return found;
  };

  const sendChatPacket = (packet: ChatPacket, except?: DataConnection) => {
    for (const conn of openChatConns()) {
      if (except && conn === except) continue;
      conn.send(packet);
    }
  };

  const bindConnection = (conn: DataConnection, owned: boolean) => {
    if (lessonGroup() && connRef.current && connRef.current !== conn) {
      extraConnsRef.current.add(conn);
    } else {
      connRef.current = conn;
      ownedConnRef.current = owned;
    }
    dialingRef.current = true;
    if (boundConnsRef.current.has(conn)) {
      if (conn.open) {
        liveRef.current = true;
        dialingRef.current = false;
        setLive(true);
      }
      return;
    }
    boundConnsRef.current.add(conn);
    const onOpen = () => {
      if (connRef.current !== conn && !extraConnsRef.current.has(conn)) return;
      liveRef.current = true;
      dialingRef.current = false;
      window.clearTimeout(retryRef.current);
      setLive(true);
      setStatus('Собеседник в чате.');
      const history = loadMessages(roomRef.current.trim()).map(publicMessage);
      conn.send({ kind: 'sync', messages: history } satisfies ChatPacket);
    };
    conn.on('open', onOpen);
    conn.on('data', (raw) => {
      const packet = raw as ChatPacket;
      if (!packet || typeof packet !== 'object') return;
      if (packet.kind === 'sync' && Array.isArray(packet.messages)) {
        applyIncoming(packet.messages.filter(isChatMessage).map(publicMessage));
        return;
      }
      if (packet.kind === 'msg' && isChatMessage(packet.message)) {
        applyIncoming([publicMessage(packet.message)]);
        if (lessonGroup()) sendChatPacket({ kind: 'msg', message: publicMessage(packet.message) }, conn);
        return;
      }
      if (packet.kind === 'react' && isReactionEmoji(packet.emoji) && isFiniteTime(packet.at)) {
        showFloat(packet.emoji);
        if (lessonGroup()) sendChatPacket(packet, conn);
        const who = clipChatName(packet.name || 'Гость') || 'Гость';
        const text = reactionText(packet.emoji);
        window.setTimeout(() => {
          if (!aliveRef.current) return;
          setMessages((current) => {
            const already = current.some(
              (item) => item.text === text && item.name === who && Math.abs(item.at - packet.at) < 4000,
            );
            if (already) return current;
            const next = mergeMessages(current, [
              {
                id: makeMessageId(),
                name: who,
                text,
                at: packet.at,
              },
            ]);
            saveMessages(roomRef.current.trim(), next);
            return next;
          });
        }, 400);
      }
    });
    conn.on('close', () => {
      extraConnsRef.current.delete(conn);
      if (connRef.current !== conn) {
        if (openChatConns().length > 0) return;
      } else {
        connRef.current = extraConnsRef.current.values().next().value ?? null;
        extraConnsRef.current.delete(connRef.current as DataConnection);
        if (connRef.current?.open) return;
      }
      liveRef.current = false;
      dialingRef.current = false;
      setLive(false);
      if (!joinedRef.current) {
        setStatus(shared ? 'Собеседник вышел. История комнаты сохранена.' : 'Собеседник вышел. История осталась в этом браузере.');
        return;
      }
      if (roleRef.current === 'guest') {
        setStatus('Связь оборвалась. Подключаемся снова...');
        window.clearTimeout(retryRef.current);
        retryRef.current = window.setTimeout(() => {
          if (liveRef.current) return;
          if (getLessonPeer(roomRef.current.trim())) return;
          dialGuest(roomRef.current.trim());
        }, 1200);
        return;
      }
      setStatus(
        shared
          ? 'Собеседник вышел. История комнаты сохранена. Ждём повторного входа.'
          : 'Собеседник вышел. История осталась в этом браузере. Ждём повторного входа.',
      );
    });
    if (conn.open) onOpen();
  };

  const attachExistingOrListen = (peer: Peer, asHost: boolean, roomName: string) => {
    const existing = existingDataConnection(peer, asHost ? '' : roomName);
    if (existing) bindConnection(existing, false);
    if (asHost && isLessonRoom(roomName)) {
      for (const conn of listDataConnections(peer)) bindConnection(conn, false);
    }
    if (!asHost) {
      const reused = Boolean(getLessonPeer(roomName));
      if (!existing?.open && !reused) dialGuest(roomName);
      return;
    }
    const onConnection = (conn: DataConnection) => {
      if (isLessonRoom(roomRef.current.trim())) {
        bindConnection(conn, !getLessonPeer(roomRef.current.trim()));
        return;
      }
      const prev = connRef.current;
      const prevOwned = ownedConnRef.current;
      connRef.current = null;
      ownedConnRef.current = false;
      if (prevOwned) prev?.close();
      bindConnection(conn, !getLessonPeer(roomRef.current.trim()));
    };
    connHandlerRef.current = onConnection;
    peer.on('connection', onConnection);
  };

  const keepHostSignaling = (peer: Peer) => {
    const onDisconnected = () => {
      if (!joinedRef.current || peer.destroyed) return;
      setStatus('Связь с сервером оборвалась. Подключаемся снова и ждём собеседника.');
      reconnectPeer(peer);
      window.clearTimeout(hostRetryRef.current);
      hostRetryRef.current = window.setTimeout(() => {
        if (!joinedRef.current || peerRef.current !== peer) return;
        if (!peer.disconnected && !peer.destroyed) return;
        if (getLessonPeer(roomRef.current.trim())) return;
        if (isLessonRoom(roomRef.current.trim())) {
          void startOwnGuest(roomRef.current.trim(), genRef.current);
          return;
        }
        if (roleRef.current === 'host') void occupyHost(roomRef.current.trim(), genRef.current);
      }, 4000);
    };
    peerDisconnectedHandlerRef.current = onDisconnected;
    peer.on('disconnected', onDisconnected);
  };

  const dialGuest = (roomName: string) => {
    const peer = peerRef.current;
    if (!peer || liveRef.current || !joinedRef.current) return;
    if (getLessonPeer(roomName)) {
      const existing = existingDataConnection(peer, roomName);
      if (existing) bindConnection(existing, false);
      return;
    }
    window.clearTimeout(retryRef.current);
    if (connRef.current?.open) {
      liveRef.current = true;
      setLive(true);
      return;
    }
    const existing = existingDataConnection(peer, roomName);
    if (existing?.open) {
      bindConnection(existing, false);
      return;
    }
    if (dialingRef.current && connRef.current && !connRef.current.open) {
      retryRef.current = window.setTimeout(() => {
        if (liveRef.current || connRef.current?.open) return;
        dialingRef.current = false;
        const prev = connRef.current;
        const owned = ownedConnRef.current;
        connRef.current = null;
        ownedConnRef.current = false;
        if (owned) prev?.close();
        dialGuest(roomName);
      }, 8000);
      return;
    }
    dialingRef.current = true;
    const conn = peer.connect(roomName, { reliable: true });
    bindConnection(conn, true);
    setStatus('Подключаемся к чату...');
    retryRef.current = window.setTimeout(() => {
      if (!liveRef.current && !connRef.current?.open) dialGuest(roomName);
    }, 8000);
  };

  const scheduleHostRetry = (roomName: string, gen: number) => {
    window.clearTimeout(hostRetryRef.current);
    const delay = occupyDelayRef.current;
    occupyDelayRef.current = Math.min(delay * 2, 4000);
    setStatus(
      shared
        ? 'Комната занята. Пробуем открыть снова. История уже может читаться.'
        : 'Комната занята. Пробуем открыть снова...',
    );
    hostRetryRef.current = window.setTimeout(() => {
      void occupyHost(roomName, gen);
    }, delay);
  };

  const occupyHost = async (roomName: string, gen: number) => {
    if (!aliveRef.current || gen !== genRef.current || !joinedRef.current) return;
    if (occupyingRef.current) return;
    const lesson = getLessonPeer(roomName);
    if (lesson) {
      await reuseLessonPeer(roomName, gen);
      return;
    }
    if (isLessonRoom(roomName)) {
      await startOwnGuest(roomName, gen);
      return;
    }
    occupyingRef.current = true;
    unbindPeerListeners();
    if (ownedPeerRef.current) peerRef.current?.destroy();
    const peer = await createPeer(roomName);
    peerRef.current = peer;
    ownedPeerRef.current = true;
    attachExistingOrListen(peer, true, roomName);
    keepHostSignaling(peer);
    const onError = (error: Error) => {
      if (!aliveRef.current || gen !== genRef.current) return;
      if (isUnavailableId(error) && joinedRef.current) {
        occupyingRef.current = false;
        scheduleHostRetry(roomName, gen);
        return;
      }
      if (peer.disconnected && !peer.destroyed) {
        reconnectPeer(peer);
        return;
      }
      setStatus(peerErrorText(error, 'Не получилось открыть чат. Если связь не появится, напишите в поддержку.'));
    };
    peerErrorHandlerRef.current = onError;
    peer.on('error', onError);
    try {
      await waitForPeer(peer);
    } catch (error) {
      occupyingRef.current = false;
      if (!aliveRef.current || gen !== genRef.current) return;
      if (isUnavailableId(error) && joinedRef.current) {
        peer.destroy();
        if (peerRef.current === peer) {
          peerRef.current = null;
          ownedPeerRef.current = false;
        }
        scheduleHostRetry(roomName, gen);
        return;
      }
      throw error;
    }
    occupyingRef.current = false;
    if (!aliveRef.current || gen !== genRef.current) return;
    occupyDelayRef.current = 800;
    if (!liveRef.current) {
      setStatus(
        shared
          ? 'Комната открыта. Сообщения сохраняются, собеседник увидит их по ссылке.'
          : 'Комната открыта. Ждём собеседника по ссылке.',
      );
    }
  };

  const startOwnGuest = async (roomName: string, gen: number) => {
    unbindPeerListeners();
    if (ownedPeerRef.current) peerRef.current?.destroy();
    const peer = await createPeer();
    peerRef.current = peer;
    ownedPeerRef.current = true;
    const onError = (error: Error) => {
      if (!liveRef.current) {
        const text = peerErrorText(error, 'Ждём собеседника в комнате... Если связь не появится, напишите в поддержку.');
        setStatus(text === 'Собеседник ещё не в комнате.' ? 'Ждём собеседника в комнате...' : text);
      }
      if (peer.disconnected && !peer.destroyed && joinedRef.current) {
        reconnectPeer(peer);
      }
    };
    peerErrorHandlerRef.current = onError;
    peer.on('error', onError);
    keepHostSignaling(peer);
    await waitForPeer(peer);
    if (!aliveRef.current || gen !== genRef.current) return;
    dialGuest(roomName);
  };

  const reuseLessonPeer = async (roomName: string, gen: number) => {
    const lesson = getLessonPeer(roomName);
    if (!lesson) return false;
    if (ownedPeerRef.current && peerRef.current && peerRef.current !== lesson.peer) {
      releaseOwnedPeer();
    } else {
      unbindPeerListeners();
      if (ownedConnRef.current) connRef.current?.close();
      connRef.current = null;
      ownedConnRef.current = false;
    }
    peerRef.current = lesson.peer;
    ownedPeerRef.current = false;
    roleRef.current = lesson.role;
    setRole(lesson.role);
    keepHostSignaling(lesson.peer);
    const onError = (error: Error) => {
      if (!liveRef.current) {
        const text = peerErrorText(error, 'Ждём собеседника в комнате... Если связь не появится, напишите в поддержку.');
        setStatus(text === 'Собеседник ещё не в комнате.' ? 'Ждём собеседника в комнате...' : text);
      }
    };
    peerErrorHandlerRef.current = onError;
    lesson.peer.on('error', onError);
    await waitForPeer(lesson.peer);
    if (!aliveRef.current || gen !== genRef.current) return true;
    if (lesson.role === 'host') {
      attachExistingOrListen(lesson.peer, true, roomName);
      if (!liveRef.current) {
        setStatus(
          shared
            ? 'Чат занятия открыт. Сообщения сохраняются в этой комнате.'
            : 'Чат занятия открыт. Ждём собеседника.',
        );
      }
    } else {
      attachExistingOrListen(lesson.peer, false, roomName);
      if (!liveRef.current) setStatus('Подключаем чат к занятию...');
    }
    window.clearInterval(lessonScanRef.current);
    lessonScanRef.current = window.setInterval(() => {
      if (!joinedRef.current || liveRef.current) return;
      const current = getLessonPeer(roomRef.current.trim());
      if (!current || peerRef.current !== current.peer) return;
      if (current.role === 'host') {
        for (const conn of listDataConnections(current.peer)) bindConnection(conn, false);
        return;
      }
      const found = existingDataConnection(current.peer, roomRef.current.trim());
      if (found) bindConnection(found, false);
    }, 500);
    return true;
  };

  const attachPeer = async (roomName: string, gen: number) => {
    if (getLessonPeer(roomName)) {
      await reuseLessonPeer(roomName, gen);
      return;
    }
    if (isLessonRoom(roomName)) {
      roleRef.current = 'guest';
      setRole('guest');
      await startOwnGuest(roomName, gen);
      return;
    }
    if (roleRef.current === 'host') {
      await occupyHost(roomName, gen);
      return;
    }
    await startOwnGuest(roomName, gen);
  };

  useEffect(() => {
    return subscribeLessonPeer(() => {
      if (!joinedRef.current) {
        const lessonRoom = roomRef.current.trim() || roomFromLocation();
        const lesson = getLessonPeer(lessonRoom);
        if (lesson && isLessonRoom(lesson.room) && !chatFromLocation()) {
          setRoom(lesson.room);
          setRole(lesson.role);
        }
        return;
      }
      const roomName = roomRef.current.trim();
      const lesson = getLessonPeer(roomName);
      const gen = genRef.current;
      if (lesson && peerRef.current !== lesson.peer) {
        void reuseLessonPeer(roomName, gen);
        return;
      }
      if (!lesson) {
        void attachPeer(roomName, gen).catch(() => {
          if (!aliveRef.current) return;
          if (shared) setStatus('Прямая связь не открылась. Сообщения всё равно сохраняются в комнате.');
        });
      }
    });
    // reuseLessonPeer/attachPeer read refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared]);

  const leaveChat = () => {
    window.clearTimeout(retryRef.current);
    window.clearTimeout(hostRetryRef.current);
    window.clearInterval(pollRef.current);
    window.clearInterval(lessonScanRef.current);
    joinedRef.current = false;
    genRef.current += 1;
    occupyDelayRef.current = 800;
    occupyingRef.current = false;
    releaseOwnedPeer();
    setLive(false);
    setJoined(false);
    setStatus(shared ? 'Чат закрыт. История комнаты сохранена.' : 'Чат закрыт. История осталась в этом браузере.');
  };

  const joinChat = async () => {
    const displayName = clipChatName(name);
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
    if (!roomAllowed(roomName, shared)) {
      setStatus('Нужен код комнаты вида MamaChat-... или MamaKabinet-...');
      return;
    }
    const lesson = getLessonPeer(roomName);
    if (lesson) {
      setRole(lesson.role);
      roleRef.current = lesson.role;
    } else if (isLessonRoom(roomName) && roleRef.current === 'host') {
      setRole('guest');
      roleRef.current = 'guest';
      setStatus('Комнату занятия открывает логопед в Созвоне. Здесь можно зайти по тому же коду.');
    }
    writeLocal(NAME_KEY, displayName);
    setName(displayName);
    persist(loadMessages(roomName));
    joinedRef.current = true;
    setJoined(true);
    genRef.current += 1;
    const gen = genRef.current;
    occupyDelayRef.current = 800;
    setStatus(roleRef.current === 'host' ? 'Открываем комнату...' : 'Подключаемся к чату...');
    void pullRemote(roomName);
    window.clearInterval(pollRef.current);
    if (shared) {
      pollRef.current = window.setInterval(() => {
        void pullRemote(roomRef.current.trim());
      }, 2000);
    }

    try {
      await attachPeer(roomName, gen);
    } catch (error) {
      if (!aliveRef.current || gen !== genRef.current) return;
      if (shared) {
        setStatus('Прямая связь не открылась. Сообщения всё равно сохраняются в комнате.');
        return;
      }
      joinedRef.current = false;
      setJoined(false);
      window.clearInterval(pollRef.current);
      releaseOwnedPeer();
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
    const link = chatInviteLink(room.trim());
    setStatus((await copyText(link)) ? 'Ссылка скопирована.' : link);
  };

  const dispatchOutgoing = (message: ChatMessage, extra?: ChatPacket) => {
    applyIncoming([message]);
    track('chat_send');
    if (openChatConns().length > 0) {
      sendChatPacket({ kind: 'msg', message: publicMessage(message) } satisfies ChatPacket);
      if (extra) sendChatPacket(extra);
      setStatus('Собеседник в чате.');
    } else if (!shared) {
      setStatus('Сообщение сохранено здесь. Собеседник получит его, только если вы останетесь в комнате и он зайдёт.');
    }
    if (shared) {
      void persistRemoteMessage({
        id: message.id,
        room: roomRef.current.trim(),
        name: message.name,
        text: message.text,
        senderKey: senderKeyRef.current,
        at: message.at,
      }).then((sent) => {
        if (!aliveRef.current) return;
        if (sent) {
          if (openChatConns().length === 0) setStatus('Сообщение сохранено в комнате. Собеседник увидит его, когда откроет эту ссылку.');
          return;
        }
        if (openChatConns().length === 0) {
          setStatus('Сообщение осталось здесь. Комната сейчас не записалась, напишите в поддержку, если собеседник его не увидит.');
        }
      });
    }
  };

  const sendMessage = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const message = makeOutgoingMessage(nameRef.current, text);
    setDraft('');
    dispatchOutgoing(message);
  };

  const sendReaction = (emoji: (typeof CHAT_REACTIONS)[number]) => {
    const who = clipChatName(nameRef.current) || 'Гость';
    showFloat(emoji);
    const message = makeOutgoingMessage(who, reactionText(emoji));
    if (openChatConns().length > 0) {
      dispatchOutgoing(message, { kind: 'react', emoji, name: who, at: message.at });
      return;
    }
    dispatchOutgoing(message);
  };

  return (
    <ChatShell shared={shared}>
      {!joined ? (
        <ChatLobby
          shared={shared}
          role={role}
          name={name}
          room={room}
          status={status}
          onRole={setRole}
          onName={setName}
          onRoom={setRoom}
          onCreateRoom={createRoom}
          onCopyInvite={() => void copyInvite()}
          onJoin={() => void joinChat()}
        />
      ) : (
        <ChatRoom
          room={room}
          live={live}
          status={status}
          messages={messages}
          draft={draft}
          floatEmoji={floatEmoji}
          logRef={logRef}
          onCopyInvite={() => void copyInvite()}
          onLeave={leaveChat}
          onDraft={setDraft}
          onInsertEmoji={(emoji) => setDraft((current) => appendDraftEmoji(current, emoji))}
          onSend={sendMessage}
          onReact={sendReaction}
        />
      )}
    </ChatShell>
  );
}

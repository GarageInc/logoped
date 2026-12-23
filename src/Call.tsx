import { useEffect, useRef, useState, type FormEvent } from 'react';
import { track } from './analytics';
import { backendConfigured } from './backend';
import { CallLobby, CallStage, ZoomFallback, type CallRole } from './CallViews';
import {
  CHAT_REACTIONS,
  appendDraftEmoji,
  chatSender,
  isChatMessage,
  isReactionEmoji,
  loadMessages,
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
import { clinic } from './config';
import { copyText } from './clipboard';
import { inviteLink, isZoomUrl, makeRoomCode, roomFromLocation } from './jitsi';
import { registerLessonPeer, unregisterLessonPeer } from './lessonPeer';
import {
  attachStream,
  createPeer,
  existingDataConnection,
  isCameraError,
  isUnavailableId,
  openCamera,
  peerErrorText,
  reconnectPeer,
  replaceCameraTrack,
  replacePeerVideo,
  sleep,
  stopStream,
  waitForPeer,
  watchIce,
  type CameraFacing,
  type DataConnection,
  type MediaConnection,
  type Peer,
} from './p2p';
import { isCompactViewport } from './compact';
import { isLessonRoom, isStoredChatRoom } from './rooms';
import { rememberHistory } from './profileStore';
import { readLocal, readSession, writeLocal, writeSession } from './storage';

type HelloPacket = { kind: 'hello'; name: string };
type CallPacket = ChatPacket | HelloPacket;

function isHelloPacket(value: unknown): value is HelloPacket {
  if (!value || typeof value !== 'object') return false;
  const packet = value as HelloPacket;
  return packet.kind === 'hello' && typeof packet.name === 'string' && packet.name.trim().length > 0 && packet.name.length <= 40;
}

export function CallPanel({
  invite = false,
  onCallState,
  onLeave,
}: {
  invite?: boolean;
  onCallState?: (active: boolean) => void;
  onLeave?: () => void;
}) {
  const invited = roomFromLocation();
  const storedRole = readSession('logoped-call-role');
  const storedRoom = readSession('logoped-call-room');
  const restoredRole =
    invited && storedRoom === invited && (storedRole === 'therapist' || storedRole === 'patient') ? storedRole : null;
  const [role, setRole] = useState<CallRole>(invite && restoredRole !== 'therapist' ? 'patient' : (restoredRole ?? 'patient'));
  const [name, setName] = useState(() => readLocal('logoped-name') ?? '');
  const [room, setRoom] = useState(invited);
  const [status, setStatus] = useState(invite ? 'Напишите имя и проверьте камеру.' : '');
  const [preview, setPreview] = useState(false);
  const [facing, setFacing] = useState<CameraFacing>('user');
  const [chatOpen, setChatOpen] = useState(() => !isCompactViewport());
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [inCall, setInCall] = useState(false);
  const [zoomLink, setZoomLink] = useState(clinic.zoomUrl);
  const [showFallback, setShowFallback] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [remoteName, setRemoteName] = useState('Собеседник');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [floatReact, setFloatReact] = useState('');

  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const peerRef = useRef<Peer | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const retryRef = useRef(0);
  const dataRetryRef = useRef(0);
  const signalTimerRef = useRef(0);
  const iceTimerRef = useRef(0);
  const watchTimerRef = useRef(0);
  const pollRef = useRef(0);
  const reactTimerRef = useRef(0);
  const unwatchIceRef = useRef<(() => void) | null>(null);
  const connectedRef = useRef(false);
  const hadMediaRef = useRef(false);
  const droppedRef = useRef(false);
  const roleRef = useRef(role);
  const roomRef = useRef(room);
  const nameRef = useRef(name);
  const inCallRef = useRef(false);
  const dialingRef = useRef(false);
  const dataDialingRef = useRef(false);
  const startingRef = useRef(false);
  const recreatingRef = useRef(false);
  const aliveRef = useRef(true);
  const remotePeerRef = useRef('');
  const senderKeyRef = useRef(chatSender());
  const boundDataRef = useRef(new WeakSet<DataConnection>());
  const shared = backendConfigured();

  roleRef.current = role;
  roomRef.current = room;
  nameRef.current = name;
  inCallRef.current = inCall;

  useEffect(() => {
    onCallState?.(inCall);
  }, [inCall, onCallState]);

  useEffect(() => {
    attachStream(localVideo.current, localStream);
  }, [localStream, inCall, preview]);

  useEffect(() => {
    attachStream(remoteVideo.current, remoteStream);
  }, [remoteStream, inCall]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, inCall]);

  const persistChat = (next: ChatMessage[]) => {
    setMessages(next);
    const roomName = roomRef.current.trim();
    if (roomName) saveMessages(roomName, next);
  };

  const pullChat = async () => {
    const roomName = roomRef.current.trim();
    if (!shared || !isStoredChatRoom(roomName)) return;
    const remote = await pullRemoteMessages(roomName, senderKeyRef.current);
    if (!aliveRef.current || !remote) return;
    setMessages((current) => {
      const next = mergeMessages(current, remote);
      saveMessages(roomName, next);
      return next;
    });
  };

  const showReaction = (emoji: string) => {
    setFloatReact(emoji);
    window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => setFloatReact(''), 1800);
  };

  const stopWatch = () => {
    window.clearTimeout(iceTimerRef.current);
    unwatchIceRef.current?.();
    unwatchIceRef.current = null;
  };

  const sendPacket = (packet: CallPacket) => {
    if (connRef.current?.open) connRef.current.send(packet);
  };

  const bindData = (conn: DataConnection) => {
    const prev = connRef.current;
    if (prev && prev !== conn && prev.open) {
      prev.close();
    }
    if (boundDataRef.current.has(conn)) {
      connRef.current = conn;
      return;
    }
    if (prev && prev !== conn) {
      connRef.current = null;
      prev.close();
    }
    boundDataRef.current.add(conn);
    connRef.current = conn;
    dataDialingRef.current = true;
    conn.on('open', () => {
      if (connRef.current !== conn) return;
      dataDialingRef.current = false;
      window.clearTimeout(dataRetryRef.current);
      const roomName = roomRef.current.trim();
      sendPacket({ kind: 'hello', name: nameRef.current.trim() || 'Гость' });
      sendPacket({ kind: 'sync', messages: loadMessages(roomName).map(publicMessage) });
    });
    conn.on('data', (raw) => {
      const packet = raw as CallPacket;
      if (!packet || typeof packet !== 'object') return;
      if (isHelloPacket(packet)) {
        setRemoteName(packet.name.trim());
        return;
      }
      if (packet.kind === 'react' && isReactionEmoji(packet.emoji)) {
        showReaction(packet.emoji);
        return;
      }
      if (packet.kind === 'sync' && Array.isArray(packet.messages)) {
        setMessages((current) => {
          const next = mergeMessages(current, packet.messages);
          saveMessages(roomRef.current.trim(), next);
          return next;
        });
        return;
      }
      if (packet.kind === 'msg' && isChatMessage(packet.message)) {
        if (packet.message.name.trim()) setRemoteName((current) => (current === 'Собеседник' ? packet.message.name : current));
        setMessages((current) => {
          const next = mergeMessages(current, [publicMessage(packet.message)]);
          saveMessages(roomRef.current.trim(), next);
          return next;
        });
      }
    });
    conn.on('close', () => {
      if (connRef.current !== conn) return;
      connRef.current = null;
      dataDialingRef.current = false;
      if (!inCallRef.current || roleRef.current !== 'patient') return;
      window.clearTimeout(dataRetryRef.current);
      dataRetryRef.current = window.setTimeout(() => {
        if (!connRef.current?.open) connectData(roomRef.current.trim());
      }, 1200);
    });
  };

  const connectData = (roomName: string) => {
    const peer = peerRef.current;
    if (!peer || !inCallRef.current || roleRef.current !== 'patient' || !roomName) return;
    if (connRef.current?.open) return;
    const existing = existingDataConnection(peer, roomName);
    if (existing) {
      bindData(existing);
      return;
    }
    window.clearTimeout(dataRetryRef.current);
    if (dataDialingRef.current && connRef.current && !connRef.current.open) {
      dataRetryRef.current = window.setTimeout(() => {
        if (connRef.current?.open) return;
        dataDialingRef.current = false;
        const prev = connRef.current;
        connRef.current = null;
        prev?.close();
        connectData(roomName);
      }, 8000);
      return;
    }
    dataDialingRef.current = true;
    const conn = peer.connect(roomName, { reliable: true });
    bindData(conn);
    dataRetryRef.current = window.setTimeout(() => {
      if (!connRef.current?.open) connectData(roomName);
    }, 8000);
  };

  const handleMediaDrop = () => {
    if (!inCallRef.current || !aliveRef.current || !localRef.current) return;
    if (hadMediaRef.current) {
      droppedRef.current = true;
      connectedRef.current = false;
      dialingRef.current = false;
      setRemoteStream(null);
      setStatus('Связь восстанавливается');
    } else {
      connectedRef.current = false;
      dialingRef.current = false;
    }
    window.clearTimeout(retryRef.current);
    retryRef.current = window.setTimeout(() => {
      if (!inCallRef.current || connectedRef.current) return;
      recoverMedia();
    }, 1200);
  };

  const bindCall = (call: MediaConnection) => {
    const prev = callRef.current;
    if (prev && prev !== call) {
      callRef.current = null;
      prev.close();
    }
    callRef.current = call;
    if (call.peer) remotePeerRef.current = call.peer;
    dialingRef.current = true;
    stopWatch();
    unwatchIceRef.current = watchIce(call, () => {
      if (callRef.current !== call || !inCallRef.current) return;
      window.clearTimeout(iceTimerRef.current);
      iceTimerRef.current = window.setTimeout(() => {
        if (callRef.current !== call || !inCallRef.current) return;
        const ice = call.peerConnection?.iceConnectionState;
        const conn = call.peerConnection?.connectionState;
        if (ice === 'connected' || ice === 'completed' || conn === 'connected') return;
        call.close();
        handleMediaDrop();
      }, 1600);
    });
    call.on('stream', (stream) => {
      if (callRef.current !== call) return;
      const recovered = droppedRef.current;
      connectedRef.current = true;
      hadMediaRef.current = true;
      droppedRef.current = false;
      dialingRef.current = false;
      window.clearTimeout(retryRef.current);
      window.clearTimeout(watchTimerRef.current);
      setRemoteStream(stream);
      setShowFallback(false);
      setStatus('Собеседник на связи.');
      if (recovered) track('call_reconnect');
      sendPacket({ kind: 'hello', name: nameRef.current.trim() || 'Гость' });
    });
    call.on('close', () => {
      if (callRef.current !== call) return;
      stopWatch();
      handleMediaDrop();
    });
    call.on('error', () => {
      if (callRef.current !== call) return;
      handleMediaDrop();
    });
  };

  const dialPatient = (roomName: string) => {
    const peer = peerRef.current;
    const stream = localRef.current;
    if (!peer || !stream || connectedRef.current || !inCallRef.current) return;
    window.clearTimeout(retryRef.current);
    if (dialingRef.current && callRef.current) {
      retryRef.current = window.setTimeout(() => {
        if (connectedRef.current) return;
        dialingRef.current = false;
        const prev = callRef.current;
        callRef.current = null;
        stopWatch();
        prev?.close();
        dialPatient(roomName);
      }, 8000);
      return;
    }
    dialingRef.current = true;
    const call = peer.call(roomName, stream);
    bindCall(call);
    if (!hadMediaRef.current) setStatus('Звоним логопеду...');
    else setStatus('Связь восстанавливается');
    retryRef.current = window.setTimeout(() => {
      if (!connectedRef.current) dialPatient(roomName);
    }, 8000);
  };

  const recoverMedia = () => {
    if (!inCallRef.current || connectedRef.current || !localRef.current) return;
    const roomName = roomRef.current.trim();
    if (roleRef.current === 'patient') {
      dialPatient(roomName);
      connectData(roomName);
      return;
    }
    if (!hadMediaRef.current) setStatus('Ждём ученика');
    else setStatus('Связь восстанавливается');
  };

  const occupyHost = async (roomName: string) => {
    const started = Date.now();
    let attempt = 0;
    let lastError: unknown;
    while (aliveRef.current && inCallRef.current && Date.now() - started < 20000) {
      attempt += 1;
      const peer = createPeer(roomName);
      try {
        await waitForPeer(peer);
        return peer;
      } catch (error) {
        lastError = error;
        peer.destroy();
        if (!isUnavailableId(error)) throw error;
        setStatus('Комната ещё занята. Открываем ту же комнату снова...');
        await sleep(Math.min(500 * attempt, 2500));
      }
    }
    throw lastError ?? new Error('unavailable-id');
  };

  const bindPeer = (peer: Peer) => {
    peer.on('call', (incoming) => {
      const stream = localRef.current;
      if (!stream || !inCallRef.current || peerRef.current !== peer) {
        incoming.close();
        return;
      }
      const prev = callRef.current;
      callRef.current = null;
      stopWatch();
      prev?.close();
      incoming.answer(stream);
      bindCall(incoming);
    });
    peer.on('connection', (conn) => {
      if (!inCallRef.current || peerRef.current !== peer) {
        conn.close();
        return;
      }
      bindData(conn);
    });
    peer.on('disconnected', () => {
      if (!inCallRef.current || peerRef.current !== peer) return;
      setStatus('Связь восстанавливается');
      const ok = reconnectPeer(peer);
      window.clearTimeout(signalTimerRef.current);
      signalTimerRef.current = window.setTimeout(() => {
        if (!inCallRef.current || peerRef.current !== peer) return;
        if (peer.disconnected || peer.destroyed) void recreatePeer();
      }, ok ? 4000 : 400);
    });
    peer.on('error', (error) => {
      if (!inCallRef.current || peerRef.current !== peer) return;
      const text = peerErrorText(error, 'Связь восстанавливается');
      if (text === 'Собеседник ещё не в комнате.') {
        if (roleRef.current === 'patient' && !connectedRef.current) {
          setStatus(hadMediaRef.current ? 'Связь восстанавливается' : 'Ждём логопеда');
        }
        return;
      }
      if (isUnavailableId(error)) {
        void recreatePeer();
        return;
      }
      if (!connectedRef.current) setStatus(text);
    });
    peer.on('close', () => {
      if (!inCallRef.current || peerRef.current !== peer) return;
      void recreatePeer();
    });
  };

  const recreatePeer = async () => {
    if (recreatingRef.current || !inCallRef.current || !aliveRef.current) return;
    recreatingRef.current = true;
    setStatus('Связь восстанавливается');
    try {
      const old = peerRef.current;
      unregisterLessonPeer(old);
      peerRef.current = null;
      const prevConn = connRef.current;
      connRef.current = null;
      prevConn?.close();
      const prevCall = callRef.current;
      callRef.current = null;
      stopWatch();
      prevCall?.close();
      old?.destroy();
      connectedRef.current = false;
      dialingRef.current = false;
      dataDialingRef.current = false;
      if (hadMediaRef.current) {
        droppedRef.current = true;
        setRemoteStream(null);
      }

      const roomName = roomRef.current.trim();
      if (roleRef.current === 'therapist') {
        const peer = await occupyHost(roomName);
        if (!aliveRef.current || !inCallRef.current) {
          peer.destroy();
          return;
        }
        peerRef.current = peer;
        bindPeer(peer);
        registerLessonPeer({ room: roomName, peer, role: 'host' });
        if (!connectedRef.current) {
          setStatus(hadMediaRef.current ? 'Связь восстанавливается' : 'Ждём ученика');
        }
        window.clearTimeout(retryRef.current);
        retryRef.current = window.setTimeout(() => recoverMedia(), 800);
        return;
      }

      const peer = createPeer();
      peerRef.current = peer;
      bindPeer(peer);
      await waitForPeer(peer);
      if (!aliveRef.current || !inCallRef.current) {
        peer.destroy();
        return;
      }
      registerLessonPeer({ room: roomName, peer, role: 'guest' });
      connectData(roomName);
      dialPatient(roomName);
    } catch {
      setShowFallback(true);
      setStatus('Связь не восстановилась. Можно открыть Zoom или написать в поддержку.');
    } finally {
      recreatingRef.current = false;
    }
  };

  const releaseCall = (endedText: string, updateUi = true) => {
    window.clearTimeout(retryRef.current);
    window.clearTimeout(dataRetryRef.current);
    window.clearTimeout(signalTimerRef.current);
    window.clearTimeout(iceTimerRef.current);
    window.clearTimeout(watchTimerRef.current);
    window.clearTimeout(reactTimerRef.current);
    window.clearInterval(pollRef.current);
    stopWatch();
    inCallRef.current = false;
    startingRef.current = false;
    recreatingRef.current = false;
    const hadMedia = hadMediaRef.current;
    const prevCall = callRef.current;
    callRef.current = null;
    prevCall?.close();
    const prevConn = connRef.current;
    connRef.current = null;
    prevConn?.close();
    const peer = peerRef.current;
    peerRef.current = null;
    unregisterLessonPeer(peer);
    peer?.destroy();
    stopStream(localRef.current);
    localRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    connectedRef.current = false;
    hadMediaRef.current = false;
    droppedRef.current = false;
    dialingRef.current = false;
    dataDialingRef.current = false;
    remotePeerRef.current = '';
    if (updateUi) {
      setInCall(false);
      setPreview(false);
      setFacing('user');
      setPracticeOpen(false);
      setMicOn(true);
      setCamOn(true);
      setRemoteName('Собеседник');
      setFloatReact('');
      setStatus(endedText);
    }
    if (hadMedia) track('call_drop');
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      startingRef.current = false;
      releaseCall('Созвон завершён.', false);
    };
    // releaseCall uses refs and is safe on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leaveLesson = () => {
    releaseCall('Созвон завершён.');
    onLeave?.();
  };

  const preparePreview = async () => {
    const displayName = name.trim();
    const roomName = room.trim();
    if (!displayName) {
      setStatus('Напишите, как вас показать на занятии.');
      return;
    }
    if (!roomName) {
      setStatus('Вставьте код комнаты или создайте новую.');
      return;
    }
    if (!isLessonRoom(roomName)) {
      setStatus('Нужен код комнаты вида MamaKabinet-...');
      return;
    }
    setShowFallback(false);
    setStatus('Подключаем камеру и микрофон...');
    try {
      const stream = localRef.current ?? (await openCamera(facing));
      if (!aliveRef.current) {
        stopStream(stream);
        return;
      }
      localRef.current = stream;
      setLocalStream(stream);
      setPreview(true);
      setMicOn(true);
      setCamOn(true);
      setStatus('Камера готова. Можно войти.');
    } catch (error) {
      if (isCameraError(error)) {
        track('camera_fail');
        setShowFallback(true);
        setStatus(`${peerErrorText(error, 'Не получилось включить камеру и микрофон.')} Можно открыть Zoom или написать в поддержку.`);
        return;
      }
      setStatus(peerErrorText(error, 'Не получилось включить камеру и микрофон.'));
    }
  };

  const flipCamera = async () => {
    const stream = localRef.current;
    if (!stream) return;
    const nextFacing: CameraFacing = facing === 'user' ? 'environment' : 'user';
    try {
      const track = await replaceCameraTrack(stream, nextFacing);
      if (inCallRef.current) await replacePeerVideo(callRef.current, track);
      setFacing(nextFacing);
      setLocalStream(stream);
      attachStream(localVideo.current, stream);
      setStatus(nextFacing === 'environment' ? 'Включена задняя камера.' : 'Включена фронтальная камера.');
    } catch (error) {
      setStatus(peerErrorText(error, 'Не получилось сменить камеру.'));
    }
  };

  const startCall = async () => {
    const displayName = name.trim();
    const roomName = room.trim();
    if (inCallRef.current || startingRef.current) return;
    if (!displayName) {
      setStatus('Напишите, как вас показать на занятии.');
      return;
    }
    if (!roomName) {
      setStatus('Вставьте код комнаты или создайте новую.');
      return;
    }
    if (!isLessonRoom(roomName)) {
      setStatus('Нужен код комнаты вида MamaKabinet-...');
      return;
    }
    writeLocal('logoped-name', displayName);
    writeSession('logoped-call-role', role);
    writeSession('logoped-call-room', roomName);
    startingRef.current = true;
    connectedRef.current = false;
    hadMediaRef.current = false;
    droppedRef.current = false;
    dialingRef.current = false;
    dataDialingRef.current = false;
    setShowFallback(false);
    setStatus('Входим на занятие...');
    try {
      const stream = localRef.current ?? (await openCamera(facing));
      if (!aliveRef.current || !startingRef.current) {
        stopStream(stream);
        return;
      }
      localRef.current = stream;
      setLocalStream(stream);
      persistChat(loadMessages(roomName));
      setInCall(true);
      inCallRef.current = true;
      track('call_join');
      rememberHistory({
        kind: 'lesson',
        title: `Занятие ${roomName}`,
        detail: role === 'therapist' ? 'Логопед' : 'Ученик или родитель',
        ref: roomName,
      });
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomName);
      window.history.replaceState(null, '', url);
      void pullChat();
      window.clearInterval(pollRef.current);
      if (shared) {
        pollRef.current = window.setInterval(() => {
          void pullChat();
        }, 2000);
      }
      window.clearTimeout(watchTimerRef.current);
      watchTimerRef.current = window.setTimeout(() => {
        if (!connectedRef.current && inCallRef.current) {
          track('call_fail');
          setShowFallback(true);
          setStatus('Прямой созвон пока не соединился. Можно открыть Zoom или написать в поддержку.');
        }
      }, 20000);

      if (role === 'therapist') {
        const peer = await occupyHost(roomName);
        if (!aliveRef.current || !inCallRef.current) {
          peer.destroy();
          stopStream(stream);
          return;
        }
        peerRef.current = peer;
        bindPeer(peer);
        registerLessonPeer({ room: roomName, peer, role: 'host' });
        if (!connectedRef.current) setStatus('Ждём ученика');
        startingRef.current = false;
        return;
      }

      const peer = createPeer();
      peerRef.current = peer;
      bindPeer(peer);
      await waitForPeer(peer);
      if (!aliveRef.current || !inCallRef.current) {
        peer.destroy();
        stopStream(stream);
        return;
      }
      registerLessonPeer({ room: roomName, peer, role: 'guest' });
      startingRef.current = false;
      setStatus('Ждём логопеда');
      connectData(roomName);
      dialPatient(roomName);
    } catch (error) {
      startingRef.current = false;
      inCallRef.current = false;
      window.clearTimeout(retryRef.current);
      window.clearTimeout(watchTimerRef.current);
      window.clearInterval(pollRef.current);
      const prevCall = callRef.current;
      callRef.current = null;
      prevCall?.close();
      const prevConn = connRef.current;
      connRef.current = null;
      prevConn?.close();
      const peer = peerRef.current;
      peerRef.current = null;
      unregisterLessonPeer(peer);
      peer?.destroy();
      stopStream(localRef.current);
      localRef.current = null;
      setLocalStream(null);
      setRemoteStream(null);
      setInCall(false);
      if (isCameraError(error)) {
        track('camera_fail');
        setShowFallback(true);
        setStatus(`${peerErrorText(error, 'Не получилось включить камеру и микрофон.')} Можно открыть Zoom или написать в поддержку.`);
        return;
      }
      if (isUnavailableId(error)) {
        track('call_fail');
        setShowFallback(true);
        setStatus('Не получилось занять комнату за 20 секунд. Закройте старую вкладку с этой комнатой и войдите снова. Если не выйдет, откройте Zoom или напишите в поддержку.');
        return;
      }
      setStatus(peerErrorText(error, 'Не получилось начать созвон. Разрешите камеру и микрофон.'));
    }
  };

  const createRoom = () => {
    const next = makeRoomCode();
    setRoom(next);
    setRole('therapist');
    writeSession('logoped-call-role', 'therapist');
    writeSession('logoped-call-room', next);
    const url = new URL(window.location.href);
    url.searchParams.set('room', next);
    window.history.replaceState(null, '', url);
    setStatus('Комната создана. Скопируйте ссылку и отправьте ученику.');
  };

  const copyInvite = async () => {
    if (!room.trim()) {
      setStatus('Сначала создайте комнату или вставьте код.');
      return;
    }
    const link = inviteLink(room.trim());
    setStatus((await copyText(link)) ? 'Ссылка скопирована.' : link);
  };

  const openZoom = () => {
    const value = zoomLink.trim();
    if (!isZoomUrl(value)) {
      setStatus('Вставьте ссылку вида https://zoom.us/j/...');
      return;
    }
    window.open(value, '_blank', 'noopener,noreferrer');
    setStatus('Zoom открыт в новой вкладке.');
  };

  const toggleTrack = (kind: 'audio' | 'video', enabled: boolean) => {
    const stream = localRef.current;
    if (!stream) return;
    const tracks = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
    tracks.forEach((mediaTrack) => {
      mediaTrack.enabled = enabled;
    });
  };

  const persistOutgoing = (message: ChatMessage) => {
    const roomName = roomRef.current.trim();
    setMessages((current) => {
      const next = mergeMessages(current, [message]);
      if (roomName) saveMessages(roomName, next);
      return next;
    });
    if (shared && isStoredChatRoom(roomName)) {
      void persistRemoteMessage({
        id: message.id,
        room: roomName,
        name: message.name,
        text: message.text,
        senderKey: senderKeyRef.current,
        at: message.at,
      });
    }
  };

  const sendMessage = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const message = makeOutgoingMessage(nameRef.current, text);
    persistOutgoing(message);
    setDraft('');
    sendPacket({ kind: 'msg', message: publicMessage(message) });
  };

  const sendReaction = (emoji: (typeof CHAT_REACTIONS)[number]) => {
    const message = makeOutgoingMessage(nameRef.current, reactionText(emoji));
    showReaction(emoji);
    persistOutgoing(message);
    sendPacket({ kind: 'react', emoji, name: message.name, at: message.at });
    sendPacket({ kind: 'msg', message: publicMessage(message) });
  };

  const fallbackBox = showFallback ? (
    <ZoomFallback role={role} zoomLink={zoomLink} onZoomLink={setZoomLink} onOpenZoom={openZoom} />
  ) : null;

  const toggleMic = () => {
    const next = !micOn;
    toggleTrack('audio', next);
    setMicOn(next);
  };

  const toggleCam = () => {
    const next = !camOn;
    toggleTrack('video', next);
    setCamOn(next);
  };

  return (
    <div className={`call-panel${inCall ? ' is-live' : ''}`}>
      {!inCall && (
        <CallLobby
          invite={invite}
          preview={preview}
          role={role}
          name={name}
          room={room}
          status={status}
          micOn={micOn}
          camOn={camOn}
          localVideo={localVideo}
          fallback={fallbackBox}
          onRole={setRole}
          onName={setName}
          onRoom={setRoom}
          onCreateRoom={createRoom}
          onCopyInvite={() => void copyInvite()}
          onPreview={() => void preparePreview()}
          onToggleMic={toggleMic}
          onToggleCam={toggleCam}
          onFlipCamera={() => void flipCamera()}
          onStart={() => void startCall()}
          onLeave={leaveLesson}
        />
      )}
      {inCall && (
        <>
          <CallStage
            shared={shared}
            name={name}
            remoteName={remoteName}
            status={status}
            messages={messages}
            draft={draft}
            floatReact={floatReact}
            micOn={micOn}
            camOn={camOn}
            chatOpen={chatOpen}
            practiceOpen={practiceOpen}
            remoteVideo={remoteVideo}
            localVideo={localVideo}
            logRef={logRef}
            onDraft={setDraft}
            onInsertEmoji={(emoji) => setDraft((current) => appendDraftEmoji(current, emoji))}
            onSend={sendMessage}
            onReact={sendReaction}
            onToggleMic={toggleMic}
            onToggleCam={toggleCam}
            onFlipCamera={() => void flipCamera()}
            onToggleChat={() => setChatOpen((value) => !value)}
            onTogglePractice={() => setPracticeOpen((value) => !value)}
            onCopyInvite={() => void copyInvite()}
            onHangUp={leaveLesson}
          />
          {fallbackBox}
        </>
      )}
    </div>
  );
}

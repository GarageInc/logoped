import { useEffect, useRef, useState, type FormEvent } from 'react';
import { track } from './analytics';
import { backendConfigured } from './backend';
import { CallLobby, CallStage, ZoomFallback, type CallRole, type RemoteTile } from './CallViews';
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
} from './chatStore';
import { isHelloPacket, type CallPacket } from './callPackets';
import {
  canAcceptLessonGuest,
  isFullPacket,
  isRosterPacket,
  lessonLiveStatus,
  shouldCallPeer,
  type LessonRosterPeer,
} from './lessonMesh';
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
import { readDraft, rememberName, rememberedName, useDraft, writeDraft } from './drafts';
import { readSession, writeLocal, writeSession } from './storage';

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
  const savedRole = readDraft<CallRole | ''>('callRole', '');
  const [role, setRoleState] = useState<CallRole>(
    invite && restoredRole !== 'therapist'
      ? 'patient'
      : (restoredRole ?? (invite ? 'patient' : savedRole === 'patient' || savedRole === 'therapist' ? savedRole : 'therapist')),
  );
  const [name, setNameState] = useState(() => rememberedName());
  const [room, setRoomState] = useState(() => invited || readDraft('callRoom', ''));
  const setRole = (value: CallRole) => {
    setRoleState(value);
    if (!invite) writeDraft('callRole', value);
  };
  const setName = (value: string) => {
    setNameState(value);
    rememberName(value);
  };
  const setRoom = (value: string) => {
    setRoomState(value);
    if (!invited) writeDraft('callRoom', value);
  };
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState(false);
  const [facing, setFacing] = useState<CameraFacing>('user');
  const [chatOpen, setChatOpen] = useState(() => !isCompactViewport());
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [inCall, setInCall] = useState(false);
  const [zoomLink, setZoomLink] = useDraft('zoomLink', clinic.zoomUrl);
  const [showFallback, setShowFallback] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remotes, setRemotes] = useState<RemoteTile[]>([]);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useDraft('callChatDraft', '');
  const [floatReact, setFloatReact] = useState('');

  const localVideo = useRef<HTMLVideoElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const peerRef = useRef<Peer | null>(null);
  const callsRef = useRef(new Map<string, MediaConnection>());
  const connsRef = useRef(new Map<string, DataConnection>());
  const remotesRef = useRef<RemoteTile[]>([]);
  const namesRef = useRef(new Map<string, string>());
  const rosterRef = useRef<LessonRosterPeer[]>([]);
  const iceStopsRef = useRef(new Map<string, () => void>());
  const iceTimersRef = useRef(new Map<string, number>());
  const meshRetryRef = useRef(0);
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
  const fullRef = useRef(false);
  const senderKeyRef = useRef(chatSender());
  const boundDataRef = useRef(new WeakSet<DataConnection>());
  const boundCallsRef = useRef(new WeakSet<MediaConnection>());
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
    remotesRef.current = remotes;
  }, [remotes]);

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

  const stopWatch = (peerId?: string) => {
    if (peerId) {
      window.clearTimeout(iceTimersRef.current.get(peerId));
      iceTimersRef.current.delete(peerId);
      iceStopsRef.current.get(peerId)?.();
      iceStopsRef.current.delete(peerId);
      return;
    }
    window.clearTimeout(iceTimerRef.current);
    unwatchIceRef.current?.();
    unwatchIceRef.current = null;
    for (const stop of iceStopsRef.current.values()) stop();
    iceStopsRef.current.clear();
    for (const timer of iceTimersRef.current.values()) window.clearTimeout(timer);
    iceTimersRef.current.clear();
  };

  const sendPacket = (packet: CallPacket, exceptPeer?: string) => {
    for (const [peerId, conn] of connsRef.current) {
      if (exceptPeer && peerId === exceptPeer) continue;
      if (conn.open) conn.send(packet);
    }
  };

  const hostId = () => roomRef.current.trim();

  const selfId = () => peerRef.current?.id || '';

  const publishRemotes = () => {
    setRemotes(remotesRef.current.map((item) => ({ ...item })));
  };

  const upsertRemote = (id: string, patch: Partial<RemoteTile>) => {
    const current = remotesRef.current;
    const index = current.findIndex((item) => item.id === id);
    const next: RemoteTile = {
      id,
      name: patch.name ?? current[index]?.name ?? namesRef.current.get(id) ?? 'Собеседник',
      stream: patch.stream === undefined ? (current[index]?.stream ?? null) : patch.stream,
    };
    remotesRef.current = index >= 0 ? current.map((item, at) => (at === index ? next : item)) : [...current, next];
    publishRemotes();
  };

  const removeRemote = (id: string) => {
    remotesRef.current = remotesRef.current.filter((item) => item.id !== id);
    namesRef.current.delete(id);
    publishRemotes();
  };

  const rosterNow = (): LessonRosterPeer[] => {
    const me = { id: selfId(), name: nameRef.current.trim() || 'Гость' };
    const others = remotesRef.current.map((item) => ({
      id: item.id,
      name: item.name.trim() || namesRef.current.get(item.id) || 'Собеседник',
    }));
    return [me, ...others.filter((item) => item.id !== me.id)];
  };

  const sendRoster = () => {
    if (roleRef.current !== 'therapist') return;
    const peers = rosterNow();
    rosterRef.current = peers;
    sendPacket({ kind: 'roster', peers });
  };

  const refreshLiveStatus = () => {
    const count = remotesRef.current.filter((item) => item.stream).length;
    connectedRef.current = count > 0;
    if (count > 0) {
      hadMediaRef.current = true;
      setShowFallback(false);
    }
    setStatus(lessonLiveStatus(count, roleRef.current === 'therapist' ? 'Ждём ученика' : 'Ждём логопеда'));
  };

  const relayPacket = (fromPeer: string, packet: CallPacket) => {
    if (roleRef.current !== 'therapist') return;
    if (packet.kind === 'hello' || packet.kind === 'roster' || packet.kind === 'full') return;
    sendPacket(packet, fromPeer);
  };

  const hasRemoteStream = (peerId: string) => remotesRef.current.some((item) => item.id === peerId && item.stream);

  const takeRemoteStream = (call: MediaConnection) => {
    const remote = call.remoteStream;
    if (!remote || !inCallRef.current) return false;
    if (callsRef.current.get(call.peer) !== call) return false;
    if (hasRemoteStream(call.peer) && remotesRef.current.some((item) => item.id === call.peer && item.stream === remote)) {
      return true;
    }
    const recovered = droppedRef.current && remotesRef.current.every((item) => !item.stream || item.id === call.peer);
    hadMediaRef.current = true;
    droppedRef.current = false;
    dialingRef.current = false;
    window.clearTimeout(retryRef.current);
    window.clearTimeout(watchTimerRef.current);
    upsertRemote(call.peer, { stream: remote, name: namesRef.current.get(call.peer) });
    refreshLiveStatus();
    if (recovered) track('call_reconnect');
    sendPacket({ kind: 'hello', name: nameRef.current.trim() || 'Гость' });
    sendRoster();
    return true;
  };

  const meshCall = (otherId: string) => {
    const peer = peerRef.current;
    const stream = localRef.current;
    if (!peer || !stream || !inCallRef.current || !otherId) return;
    if (!shouldCallPeer(selfId(), otherId, hostId())) return;
    if (hasRemoteStream(otherId)) return;
    const pending = callsRef.current.get(otherId);
    if (pending) {
      takeRemoteStream(pending);
      return;
    }
    const call = peer.call(otherId, stream);
    bindCall(call);
  };

  const retryMissingMesh = () => {
    window.clearTimeout(meshRetryRef.current);
    meshRetryRef.current = window.setTimeout(() => {
      if (!inCallRef.current) return;
      for (const item of rosterRef.current) {
        if (item.id === selfId() || item.id === hostId()) continue;
        const pending = callsRef.current.get(item.id);
        if (pending && takeRemoteStream(pending)) continue;
        if (hasRemoteStream(item.id)) continue;
        if (!shouldCallPeer(selfId(), item.id, hostId())) continue;
        if (pending) continue;
        meshCall(item.id);
      }
    }, 2500);
  };

  const meshFromRoster = (peers: LessonRosterPeer[]) => {
    rosterRef.current = peers;
    for (const item of peers) {
      if (item.id === selfId()) continue;
      namesRef.current.set(item.id, item.name);
      if (remotesRef.current.some((remote) => remote.id === item.id)) {
        upsertRemote(item.id, { name: item.name });
      }
      meshCall(item.id);
    }
    retryMissingMesh();
  };

  const bindData = (conn: DataConnection) => {
    const peerId = conn.peer;
    const prev = connsRef.current.get(peerId);
    if (prev && prev !== conn && prev.open) prev.close();
    if (boundDataRef.current.has(conn)) {
      connsRef.current.set(peerId, conn);
      return;
    }
    boundDataRef.current.add(conn);
    connsRef.current.set(peerId, conn);
    dataDialingRef.current = true;
    conn.on('open', () => {
      if (connsRef.current.get(peerId) !== conn) return;
      dataDialingRef.current = false;
      window.clearTimeout(dataRetryRef.current);
      const roomName = roomRef.current.trim();
      conn.send({ kind: 'hello', name: nameRef.current.trim() || 'Гость' });
      conn.send({ kind: 'sync', messages: loadMessages(roomName).map(publicMessage) });
      if (roleRef.current === 'therapist') sendRoster();
    });
    conn.on('data', (raw) => {
      const packet = raw as CallPacket;
      if (!packet || typeof packet !== 'object') return;
      if (isFullPacket(packet)) {
        fullRef.current = true;
        setShowFallback(true);
        setStatus('На занятии уже 6 человек. Подождите или напишите в поддержку.');
        return;
      }
      if (isRosterPacket(packet)) {
        meshFromRoster(packet.peers);
        return;
      }
      if (isHelloPacket(packet)) {
        namesRef.current.set(peerId, packet.name.trim());
        upsertRemote(peerId, { name: packet.name.trim() });
        sendRoster();
        return;
      }
      if (packet.kind === 'react' && isReactionEmoji(packet.emoji)) {
        showReaction(packet.emoji);
        relayPacket(peerId, packet);
        return;
      }
      if (packet.kind === 'sync' && Array.isArray(packet.messages)) {
        setMessages((current) => {
          const next = mergeMessages(current, packet.messages);
          saveMessages(roomRef.current.trim(), next);
          return next;
        });
        relayPacket(peerId, packet);
        return;
      }
      if (packet.kind === 'msg' && isChatMessage(packet.message)) {
        if (packet.message.name.trim() && !namesRef.current.has(peerId)) {
          namesRef.current.set(peerId, packet.message.name);
          upsertRemote(peerId, { name: packet.message.name });
        }
        setMessages((current) => {
          const next = mergeMessages(current, [publicMessage(packet.message)]);
          saveMessages(roomRef.current.trim(), next);
          return next;
        });
        relayPacket(peerId, packet);
      }
    });
    conn.on('close', () => {
      if (connsRef.current.get(peerId) !== conn) return;
      connsRef.current.delete(peerId);
      dataDialingRef.current = false;
      if (!inCallRef.current || roleRef.current !== 'patient' || peerId !== hostId()) return;
      window.clearTimeout(dataRetryRef.current);
      dataRetryRef.current = window.setTimeout(() => {
        if (!connsRef.current.get(hostId())?.open) connectData(roomRef.current.trim());
      }, 1200);
    });
  };

  const connectData = (roomName: string) => {
    const peer = peerRef.current;
    if (!peer || !inCallRef.current || roleRef.current !== 'patient' || !roomName) return;
    if (connsRef.current.get(roomName)?.open) return;
    const existing = existingDataConnection(peer, roomName);
    if (existing) {
      bindData(existing);
      return;
    }
    window.clearTimeout(dataRetryRef.current);
    const pending = connsRef.current.get(roomName);
    if (dataDialingRef.current && pending && !pending.open) {
      dataRetryRef.current = window.setTimeout(() => {
        if (connsRef.current.get(roomName)?.open) return;
        dataDialingRef.current = false;
        connsRef.current.delete(roomName);
        pending.close();
        connectData(roomName);
      }, 8000);
      return;
    }
    dataDialingRef.current = true;
    const conn = peer.connect(roomName, { reliable: true });
    bindData(conn);
    dataRetryRef.current = window.setTimeout(() => {
      if (!connsRef.current.get(roomName)?.open) connectData(roomName);
    }, 8000);
  };

  const handleMediaDrop = (peerId: string) => {
    if (!inCallRef.current || !aliveRef.current || !localRef.current) return;
    const hadThis = remotesRef.current.some((item) => item.id === peerId && item.stream);
    removeRemote(peerId);
    const stillLive = remotesRef.current.some((item) => item.stream);
    if (hadThis && !stillLive) {
      droppedRef.current = true;
      connectedRef.current = false;
      dialingRef.current = false;
      setStatus('Связь восстанавливается');
    } else if (!stillLive) {
      connectedRef.current = false;
      dialingRef.current = false;
    } else {
      refreshLiveStatus();
    }
    window.clearTimeout(retryRef.current);
    retryRef.current = window.setTimeout(() => {
      if (!inCallRef.current) return;
      if (peerId === hostId() || roleRef.current === 'therapist') recoverMedia();
      else meshFromRoster(rosterRef.current);
    }, 1200);
  };

  const bindCall = (call: MediaConnection) => {
    const peerId = call.peer;
    const prev = callsRef.current.get(peerId);
    callsRef.current.set(peerId, call);
    if (prev && prev !== call) {
      stopWatch(peerId);
      prev.close();
    }
    upsertRemote(peerId, { name: namesRef.current.get(peerId) });
    dialingRef.current = true;
    if (!boundCallsRef.current.has(call)) {
      boundCallsRef.current.add(call);
      stopWatch(peerId);
      iceStopsRef.current.set(
        peerId,
        watchIce(call, () => {
          if (callsRef.current.get(peerId) !== call || !inCallRef.current) return;
          window.clearTimeout(iceTimersRef.current.get(peerId));
          iceTimersRef.current.set(
            peerId,
            window.setTimeout(() => {
              if (callsRef.current.get(peerId) !== call || !inCallRef.current) return;
              const ice = call.peerConnection?.iceConnectionState;
              const conn = call.peerConnection?.connectionState;
              if (ice === 'connected' || ice === 'completed' || conn === 'connected') return;
              call.close();
              handleMediaDrop(peerId);
            }, 1600),
          );
        }),
      );
      call.on('stream', (stream) => {
        if (callsRef.current.get(peerId) !== call) return;
        takeRemoteStream(call);
        if (!hasRemoteStream(peerId) && stream) {
          upsertRemote(peerId, { stream, name: namesRef.current.get(peerId) });
          refreshLiveStatus();
        }
      });
      call.on('close', () => {
        if (callsRef.current.get(peerId) !== call) return;
        callsRef.current.delete(peerId);
        stopWatch(peerId);
        removeRemote(peerId);
        handleMediaDrop(peerId);
      });
      call.on('error', () => {
        if (callsRef.current.get(peerId) !== call) return;
        handleMediaDrop(peerId);
      });
    }
    takeRemoteStream(call);
  };

  const dialPatient = (roomName: string) => {
    const peer = peerRef.current;
    const stream = localRef.current;
    if (!peer || !stream || !inCallRef.current || fullRef.current) return;
    if (callsRef.current.get(roomName) && remotesRef.current.some((item) => item.id === roomName && item.stream)) return;
    window.clearTimeout(retryRef.current);
    const pending = callsRef.current.get(roomName);
    if (dialingRef.current && pending) {
      retryRef.current = window.setTimeout(() => {
        if (remotesRef.current.some((item) => item.id === roomName && item.stream)) return;
        dialingRef.current = false;
        callsRef.current.delete(roomName);
        stopWatch(roomName);
        pending.close();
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
      if (!remotesRef.current.some((item) => item.id === roomName && item.stream)) dialPatient(roomName);
    }, 8000);
  };

  const recoverMedia = () => {
    if (!inCallRef.current || !localRef.current) return;
    const roomName = roomRef.current.trim();
    if (roleRef.current === 'patient') {
      if (!remotesRef.current.some((item) => item.id === roomName && item.stream)) {
        dialPatient(roomName);
        connectData(roomName);
      }
      meshFromRoster(rosterRef.current);
      return;
    }
    refreshLiveStatus();
  };

  const occupyHost = async (roomName: string) => {
    const started = Date.now();
    let attempt = 0;
    let lastError: unknown;
    while (aliveRef.current && inCallRef.current && Date.now() - started < 20000) {
      attempt += 1;
      const peer = await createPeer(roomName);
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
      if (roleRef.current === 'therapist' && !callsRef.current.has(incoming.peer) && !canAcceptLessonGuest(callsRef.current.size)) {
        const data = connsRef.current.get(incoming.peer);
        if (data?.open) data.send({ kind: 'full' });
        incoming.close();
        return;
      }
      const pending = callsRef.current.get(incoming.peer);
      if (pending && pending !== incoming) {
        if (pending.remoteStream || hasRemoteStream(incoming.peer)) {
          takeRemoteStream(pending);
          incoming.close();
          return;
        }
        if (shouldCallPeer(selfId(), incoming.peer, hostId())) {
          incoming.close();
          return;
        }
      }
      bindCall(incoming);
      incoming.answer(stream);
    });
    peer.on('connection', (conn) => {
      if (!inCallRef.current || peerRef.current !== peer) {
        conn.close();
        return;
      }
      if (roleRef.current === 'therapist' && !connsRef.current.has(conn.peer) && !canAcceptLessonGuest(connsRef.current.size)) {
        const refuse = () => {
          conn.send({ kind: 'full' });
          conn.close();
        };
        if (conn.open) refuse();
        else conn.on('open', refuse);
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
      for (const conn of connsRef.current.values()) conn.close();
      connsRef.current.clear();
      for (const call of callsRef.current.values()) call.close();
      callsRef.current.clear();
      stopWatch();
      old?.destroy();
      connectedRef.current = false;
      dialingRef.current = false;
      dataDialingRef.current = false;
      remotesRef.current = [];
      setRemotes([]);
      if (hadMediaRef.current) {
        droppedRef.current = true;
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
        sendRoster();
        window.clearTimeout(retryRef.current);
        retryRef.current = window.setTimeout(() => recoverMedia(), 800);
        return;
      }

      const peer = await createPeer();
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
      meshFromRoster(rosterRef.current);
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
    window.clearTimeout(meshRetryRef.current);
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
    for (const call of callsRef.current.values()) call.close();
    callsRef.current.clear();
    for (const conn of connsRef.current.values()) conn.close();
    connsRef.current.clear();
    const peer = peerRef.current;
    peerRef.current = null;
    unregisterLessonPeer(peer);
    peer?.destroy();
    stopStream(localRef.current);
    localRef.current = null;
    setLocalStream(null);
    remotesRef.current = [];
    setRemotes([]);
    namesRef.current.clear();
    rosterRef.current = [];
    fullRef.current = false;
    connectedRef.current = false;
    hadMediaRef.current = false;
    droppedRef.current = false;
    dialingRef.current = false;
    dataDialingRef.current = false;
    if (updateUi) {
      setInCall(false);
      setPreview(false);
      setFacing('user');
      setPracticeOpen(false);
      setMicOn(true);
      setCamOn(true);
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
      if (inCallRef.current) await replacePeerVideo([...callsRef.current.values()], track);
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
      window.history.replaceState(window.history.state, '', url);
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

      const peer = await createPeer();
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
      for (const call of callsRef.current.values()) call.close();
      callsRef.current.clear();
      for (const conn of connsRef.current.values()) conn.close();
      connsRef.current.clear();
      const peer = peerRef.current;
      peerRef.current = null;
      unregisterLessonPeer(peer);
      peer?.destroy();
      stopStream(localRef.current);
      localRef.current = null;
      setLocalStream(null);
      remotesRef.current = [];
      setRemotes([]);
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
    window.history.replaceState(window.history.state, '', url);
    setStatus('Комната создана. Скопируйте ссылку и отправьте ученикам.');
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
            remotes={remotes}
            status={status}
            messages={messages}
            draft={draft}
            floatReact={floatReact}
            micOn={micOn}
            camOn={camOn}
            chatOpen={chatOpen}
            practiceOpen={practiceOpen}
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

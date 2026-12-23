import { useEffect, useRef, useState } from 'react';
import { clinic } from './config';
import { LocalOnlyNote } from './LocalOnlyNote';
import { inviteLink, isZoomUrl, makeRoomCode, roomFromLocation } from './jitsi';
import {
  attachStream,
  createPeer,
  openCamera,
  peerErrorText,
  stopStream,
  waitForPeer,
  type MediaConnection,
  type Peer,
} from './p2p';
import {
  AGE_LABEL,
  DISTRICTS,
  SCHEDULE_LABEL,
  allNannies,
  savePostedNanny,
  type ChildAge,
  type Nanny,
  type Schedule,
} from './nannies';
import { backendConfigured, fetchCheckedNannies, makeNannyId, submitBooking, submitNanny, submitNannyRequest } from './backend';

const PRACTICE = [
  {
    id: 'breath',
    title: 'Дыхание',
    lead: 'Спокойный вдох и длинный выдох. Держите плечи мягкими.',
    items: ['Вдох на 3 счета, выдох на 6', 'Выдох через трубочку губ', 'Произнесите с-с-с на одном выдохе'],
  },
  {
    id: 'sounds',
    title: 'Звуки',
    lead: 'Повторяйте медленно. На созвоне логопед поправит положение языка.',
    items: ['ра-ро-ру-ры', 'ла-ло-лу-лы', 'ша-шо-шу-ши', 'са-со-су-сы'],
  },
  {
    id: 'words',
    title: 'Слова',
    lead: 'Сначала отдельно, потом в короткой фразе.',
    items: ['рыба, рука, ракета', 'лампа, ложка, лимон', 'шапка, шишка, машина', 'сок, сумка, лиса'],
  },
  {
    id: 'twisters',
    title: 'Скороговорки',
    lead: 'Сначала шёпотом, потом обычным голосом.',
    items: [
      'Карл у Клары украл кораллы',
      'Шла Саша по шоссе и сосала сушку',
      'На дворе трава, на траве дрова',
    ],
  },
];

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
    return true;
  } catch {
    return false;
  }
}

export function CabinetPanel({
  onOpenCall,
  onOpenNannies,
}: {
  onOpenCall: () => void;
  onOpenNannies: () => void;
}) {
  return (
    <div className="panel">
      <h2>{clinic.name}</h2>
      <p className="panel-role">Помощь мамам в Казани</p>
      <p className="panel-lead">
        Сервис важен, потому что маме нужен живой человек рядом с ребёнком и на занятии. Мы сами логопеды и сами делаем
        эту платформу.
      </p>
      <ul className="why-list">
        <li>Нянь и логопедов проверяем сами, до того как человек попадает к семье. В поиске пока примеры анкет, живые появятся после проверки.</li>
        <li>Занятия ведут логопеды. На созвоне видно лицо, губы и язык.</li>
        <li>Платформу разрабатываем сами, поэтому созвон и поиск живут в одном кабинете.</li>
        <li>Поддержка тоже живая: можно написать человеку, а не ждать автоответ.</li>
      </ul>
      <div className="home-cards">
        <article>
          <h3>Няня</h3>
          <p>Подберите человека по району, возрасту ребёнка, графику и ставке. В списке пока примеры анкет, живые няни появятся после проверки.</p>
          <button type="button" className="xp-btn is-primary" onClick={onOpenNannies}>
            Найти няню
          </button>
        </article>
        <article>
          <h3>Логопед</h3>
          <p>Занятие идёт с живым логопедом по видеосвязи. Комнату открывает специалист и присылает ссылку.</p>
          <button type="button" className="xp-btn" onClick={onOpenCall}>
            Открыть созвон
          </button>
        </article>
      </div>
    </div>
  );
}

export function NanniesPanel() {
  const [nannies, setNannies] = useState<Nanny[]>(() => allNannies());
  const shared = backendConfigured();
  const [query, setQuery] = useState('');
  const [district, setDistrict] = useState('');
  const [age, setAge] = useState<ChildAge | ''>('');
  const [schedule, setSchedule] = useState<Schedule | ''>('');
  const [maxRate, setMaxRate] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'search' | 'post'>('search');
  const [requestName, setRequestName] = useState('');
  const [requestContact, setRequestContact] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [requestSaved, setRequestSaved] = useState('');
  const [postName, setPostName] = useState('');
  const [postDistrict, setPostDistrict] = useState(DISTRICTS[0]);
  const [postRate, setPostRate] = useState('450');
  const [postAbout, setPostAbout] = useState('');
  const [postContact, setPostContact] = useState('');
  const [postAges, setPostAges] = useState<ChildAge[]>(['1-3']);
  const [postSchedule, setPostSchedule] = useState<Schedule[]>(['day']);
  const [postSaved, setPostSaved] = useState('');
  const [postCopy, setPostCopy] = useState('');

  const filtered = nannies.filter((nanny) => {
    const hay = `${nanny.name} ${nanny.district} ${nanny.about} ${nanny.duties.join(' ')}`.toLowerCase();
    if (query.trim() && !hay.includes(query.trim().toLowerCase())) return false;
    if (district && nanny.district !== district) return false;
    if (age && !nanny.ages.includes(age)) return false;
    if (schedule && !nanny.schedule.includes(schedule)) return false;
    if (maxRate && nanny.rate > Number(maxRate)) return false;
    return true;
  });
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0] ?? null;

  useEffect(() => {
    setRequestSaved('');
  }, [selected?.id]);

  useEffect(() => {
    let alive = true;
    void fetchCheckedNannies().then((rows) => {
      if (!alive || !rows) return;
      setNannies(allNannies(rows));
    });
    return () => {
      alive = false;
    };
  }, []);

  const sendRequest = async () => {
    if (!selected) return;
    if (!requestName.trim() || !requestContact.trim()) {
      setRequestSaved('Укажите имя и как с вами связаться.');
      return;
    }
    const text = [
      `Няня: ${selected.name}, ${selected.district}`,
      `Мама: ${requestName.trim()}`,
      `Контакт: ${requestContact.trim()}`,
      requestNote.trim(),
    ]
      .filter(Boolean)
      .join('\n');
    const localOk = writeStored(`mama-nanny-request-${selected.id}`, text);
    if (shared) {
      const sent = await submitNannyRequest({
        nannyId: selected.id,
        nannyName: selected.name,
        district: selected.district,
        momName: requestName.trim(),
        contact: requestContact.trim(),
        note: requestNote.trim(),
      });
      if (sent) {
        setRequestSaved(`${text}\n\nЗаявку отправили команде. Няне её передадут после проверки.`);
        return;
      }
    }
    if (!localOk) {
      setRequestSaved('Не получилось сохранить заявку. Скопируйте текст и пришлите в поддержку.');
      return;
    }
    setRequestSaved(text);
  };

  const copySaved = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* the text is already on screen */
    }
  };

  const postNanny = async () => {
    if (!postName.trim() || !postAbout.trim() || !postContact.trim() || postAges.length === 0 || postSchedule.length === 0) {
      setPostSaved('Напишите имя, телефон или Telegram, о себе, возраст детей и график.');
      return;
    }
    const nanny: Nanny = {
      id: shared ? makeNannyId() : `local-${Date.now()}`,
      name: postName.trim(),
      district: postDistrict,
      ages: postAges,
      schedule: postSchedule,
      rate: Math.round(Number(postRate)) || 450,
      experienceYears: 1,
      duties: ['по договорённости'],
      about: postAbout.trim(),
      demo: false,
      checked: false,
      contact: postContact.trim(),
    };
    const localOk = savePostedNanny(nanny);
    const remoteOk = shared ? await submitNanny(nanny) : false;
    if (!localOk && !remoteOk) {
      setPostSaved('Не получилось сохранить анкету. Напишите в поддержку.');
      setPostCopy('');
      return;
    }
    const text = [
      `Анкета няни: ${nanny.name}`,
      `Контакт: ${nanny.contact}`,
      `Район: ${nanny.district}`,
      `Ставка: ${nanny.rate} ₽/час`,
      `Возраст: ${nanny.ages.map((item) => AGE_LABEL[item]).join(', ')}`,
      `График: ${nanny.schedule.map((item) => SCHEDULE_LABEL[item]).join(', ')}`,
      nanny.about,
    ].join('\n');
    setNannies(allNannies());
    setPostCopy(text);
    setPostSaved(
      remoteOk
        ? 'Анкету отправили на проверку. В поиск она попадёт после проверки.'
        : 'Анкету сохранили в этом браузере. В поиск она попадёт после проверки. Чтобы её разобрали, скопируйте текст и пришлите в поддержку.',
    );
  };

  return (
    <div className="nanny-panel">
      <div className="tab-row">
        <button type="button" className={tab === 'search' ? 'is-active' : ''} onClick={() => setTab('search')}>
          Найти няню
        </button>
        <button type="button" className={tab === 'post' ? 'is-active' : ''} onClick={() => setTab('post')}>
          Оставить анкету
        </button>
      </div>
      {tab === 'post' ? (
        <div className="panel">
          <h2>Анкета няни</h2>
          <p className="panel-lead">
            Нянь проверяем сами. Анкета в поиск не попадает, пока её не проверят.
            {shared ? ' Контакт остаётся у команды и в поиске не показывается.' : ' После сохранения пришлите текст в поддержку.'}
          </p>
          <LocalOnlyNote extra={shared ? 'Другие посетители эту анкету не увидят, пока её не проверят.' : 'Другие посетители эту анкету не увидят.'} />
          <label className="field">
            Имя
            <input value={postName} onChange={(event) => setPostName(event.target.value)} />
          </label>
          <label className="field">
            Телефон или Telegram
            <input value={postContact} onChange={(event) => setPostContact(event.target.value)} />
          </label>
          <label className="field">
            Район
            <select value={postDistrict} onChange={(event) => setPostDistrict(event.target.value)}>
              {DISTRICTS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Ставка, ₽/час
            <input value={postRate} onChange={(event) => setPostRate(event.target.value)} />
          </label>
          <fieldset className="field">
            <legend>Возраст детей</legend>
            {(Object.keys(AGE_LABEL) as ChildAge[]).map((item) => (
              <label key={item}>
                <input
                  type="checkbox"
                  checked={postAges.includes(item)}
                  onChange={() =>
                    setPostAges((current) => (current.includes(item) ? current.filter((ageItem) => ageItem !== item) : [...current, item]))
                  }
                />
                {AGE_LABEL[item]}
              </label>
            ))}
          </fieldset>
          <fieldset className="field">
            <legend>График</legend>
            {(Object.keys(SCHEDULE_LABEL) as Schedule[]).map((item) => (
              <label key={item}>
                <input
                  type="checkbox"
                  checked={postSchedule.includes(item)}
                  onChange={() =>
                    setPostSchedule((current) =>
                      current.includes(item) ? current.filter((slot) => slot !== item) : [...current, item],
                    )
                  }
                />
                {SCHEDULE_LABEL[item]}
              </label>
            ))}
          </fieldset>
          <label className="field">
            О себе
            <textarea value={postAbout} onChange={(event) => setPostAbout(event.target.value)} rows={4} />
          </label>
          <button type="button" className="xp-btn is-primary" onClick={() => void postNanny()}>
            {shared ? 'Отправить анкету' : 'Сохранить анкету'}
          </button>
          {postSaved && <p className="status-line">{postSaved}</p>}
          {postCopy && (
            <>
              <pre className="saved-note">{postCopy}</pre>
              <button type="button" className="xp-btn" onClick={() => void copySaved(postCopy)}>
                Скопировать анкету
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <p className="nanny-note">
            Нянь проверяем до знакомства с семьёй. Сейчас в списке примеры анкет, чтобы было видно, как устроен поиск.
          </p>
          <div className="nanny-filters">
            <label className="filter-field">
              Поиск
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Имя, район, навык" />
            </label>
            <label className="filter-field">
              Район
              <select value={district} onChange={(event) => setDistrict(event.target.value)}>
                <option value="">Все районы</option>
                {DISTRICTS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              Возраст
              <select value={age} onChange={(event) => setAge(event.target.value as ChildAge | '')}>
                <option value="">Любой возраст</option>
                {(Object.keys(AGE_LABEL) as ChildAge[]).map((item) => (
                  <option key={item} value={item}>
                    {AGE_LABEL[item]}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              График
              <select value={schedule} onChange={(event) => setSchedule(event.target.value as Schedule | '')}>
                <option value="">Любой график</option>
                {(Object.keys(SCHEDULE_LABEL) as Schedule[]).map((item) => (
                  <option key={item} value={item}>
                    {SCHEDULE_LABEL[item]}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              Ставка до, ₽
              <input value={maxRate} onChange={(event) => setMaxRate(event.target.value)} placeholder="Например 500" />
            </label>
          </div>
          <div className="nanny-split">
            <ul className="nanny-list">
              {filtered.map((nanny) => (
                <li key={nanny.id}>
                  <button
                    type="button"
                    className={selected?.id === nanny.id ? 'is-active' : ''}
                    onClick={() => {
                      setSelectedId(nanny.id);
                      setRequestSaved('');
                    }}
                  >
                    <strong>{nanny.name}</strong>
                    <span>
                      {nanny.district} · {nanny.rate} ₽/час
                    </span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="nanny-empty">По этим условиям никого нет. Смягчите фильтр.</li>}
            </ul>
            {selected && (
              <div className="panel nanny-card">
                <h2>{selected.name}</h2>
                <p className="panel-role">
                  {selected.district}, {clinic.city}
                  {selected.demo ? ' · пример анкеты' : selected.checked ? ' · проверена' : ''}
                </p>
                <p>{selected.about}</p>
                <p>
                  Опыт {selected.experienceYears} {selected.experienceYears === 1 ? 'год' : selected.experienceYears < 5 ? 'года' : 'лет'} ·{' '}
                  {selected.rate} ₽/час
                </p>
                <p>Возраст: {selected.ages.map((item) => AGE_LABEL[item]).join(', ')}</p>
                <p>График: {selected.schedule.map((item) => SCHEDULE_LABEL[item]).join(', ')}</p>
                <p>Может: {selected.duties.join(', ')}</p>
                <LocalOnlyNote
                  extra={
                    shared
                      ? 'Заявку увидит команда. Няне её передадут после проверки.'
                      : 'Няня не увидит заявку, пока вы сами не пришлёте текст в поддержку. Имя и контакт остаются в этом браузере.'
                  }
                />
                <label className="field">
                  Ваше имя
                  <input value={requestName} onChange={(event) => setRequestName(event.target.value)} maxLength={80} />
                </label>
                <label className="field">
                  Телефон или Telegram
                  <input value={requestContact} onChange={(event) => setRequestContact(event.target.value)} maxLength={80} />
                </label>
                <label className="field">
                  Когда нужна помощь
                  <textarea value={requestNote} onChange={(event) => setRequestNote(event.target.value)} rows={3} />
                </label>
                <div className="nanny-card-actions">
                  <button type="button" className="xp-btn is-primary" onClick={() => void sendRequest()}>
                    {shared ? 'Отправить заявку' : 'Сохранить текст заявки'}
                  </button>
                </div>
                {requestSaved && (
                  <>
                    <pre className="saved-note">{requestSaved}</pre>
                    {requestSaved.includes('Контакт:') && !requestSaved.includes('Заявку отправили команде') && (
                      <button type="button" className="xp-btn" onClick={() => void copySaved(requestSaved)}>
                        Скопировать текст
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function CallPanel({ onCallState }: { onCallState?: (active: boolean) => void }) {
  const invited = roomFromLocation();
  const [tab, setTab] = useState<'meet' | 'zoom'>('meet');
  const [role, setRole] = useState<'patient' | 'therapist'>('patient');
  const [name, setName] = useState(() => readStored('logoped-name') ?? '');
  const [room, setRoom] = useState(invited);
  const [status, setStatus] = useState('');
  const [inCall, setInCall] = useState(false);
  const [zoomLink, setZoomLink] = useState(clinic.zoomUrl);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const peerRef = useRef<Peer | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const retryRef = useRef(0);
  const connectedRef = useRef(false);
  const roleRef = useRef(role);
  const inCallRef = useRef(false);
  const dialingRef = useRef(false);
  const startingRef = useRef(false);
  const aliveRef = useRef(true);
  roleRef.current = role;
  inCallRef.current = inCall;

  useEffect(() => {
    onCallState?.(inCall);
  }, [inCall, onCallState]);

  useEffect(() => {
    attachStream(localVideo.current, localStream);
  }, [localStream, inCall]);

  useEffect(() => {
    attachStream(remoteVideo.current, remoteStream);
  }, [remoteStream, inCall]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      startingRef.current = false;
      window.clearTimeout(retryRef.current);
      callRef.current?.close();
      peerRef.current?.destroy();
      stopStream(localRef.current);
    };
  }, []);

  const stopCall = () => {
    window.clearTimeout(retryRef.current);
    inCallRef.current = false;
    startingRef.current = false;
    const prev = callRef.current;
    callRef.current = null;
    prev?.close();
    peerRef.current?.destroy();
    peerRef.current = null;
    stopStream(localRef.current);
    localRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    connectedRef.current = false;
    dialingRef.current = false;
    setInCall(false);
    setStatus('Созвон завершён.');
  };

  const bindCall = (call: MediaConnection) => {
    callRef.current = call;
    dialingRef.current = true;
    call.on('stream', (stream) => {
      if (callRef.current !== call) return;
      connectedRef.current = true;
      dialingRef.current = false;
      window.clearTimeout(retryRef.current);
      setRemoteStream(stream);
      setStatus('Собеседник на связи.');
    });
    call.on('close', () => {
      if (callRef.current !== call) return;
      connectedRef.current = false;
      dialingRef.current = false;
      setRemoteStream(null);
      if (!inCallRef.current || !localRef.current) return;
      if (roleRef.current === 'patient') {
        setStatus('Связь оборвалась. Звоним снова...');
        window.clearTimeout(retryRef.current);
        retryRef.current = window.setTimeout(() => {
          if (!connectedRef.current) dialPatient(room.trim());
        }, 1200);
        return;
      }
      setStatus('Собеседник вышел. Ждём повторного входа.');
    });
  };

  const dialPatient = (roomName: string) => {
    const peer = peerRef.current;
    const stream = localRef.current;
    if (!peer || !stream || connectedRef.current) return;
    window.clearTimeout(retryRef.current);
    if (dialingRef.current && callRef.current) {
      retryRef.current = window.setTimeout(() => {
        if (connectedRef.current) return;
        dialingRef.current = false;
        const prev = callRef.current;
        callRef.current = null;
        prev?.close();
        dialPatient(roomName);
      }, 8000);
      return;
    }
    dialingRef.current = true;
    const call = peer.call(roomName, stream);
    bindCall(call);
    setStatus('Звоним логопеду...');
    retryRef.current = window.setTimeout(() => {
      if (!connectedRef.current) dialPatient(roomName);
    }, 8000);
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
    writeStored('logoped-name', displayName);
    startingRef.current = true;
    connectedRef.current = false;
    dialingRef.current = false;
    setStatus('Подключаем камеру и микрофон...');
    try {
      const stream = await openCamera();
      if (!aliveRef.current) {
        stopStream(stream);
        return;
      }
      localRef.current = stream;
      setLocalStream(stream);
      setInCall(true);
      inCallRef.current = true;
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomName);
      window.history.replaceState(null, '', url);

      if (role === 'therapist') {
        const peer = createPeer(roomName);
        peerRef.current = peer;
        peer.on('call', (call) => {
          const prev = callRef.current;
          callRef.current = null;
          prev?.close();
          call.answer(stream);
          bindCall(call);
        });
        peer.on('error', (error) => {
          setStatus(peerErrorText(error, 'Не получилось открыть комнату.'));
        });
        await waitForPeer(peer);
        if (!aliveRef.current) {
          peer.destroy();
          return;
        }
        if (!connectedRef.current) setStatus('Комната открыта. Ждём ученика по ссылке.');
        startingRef.current = false;
        return;
      }

      const peer = createPeer();
      peerRef.current = peer;
      peer.on('error', (error) => {
        if (!connectedRef.current) {
          const text = peerErrorText(error, 'Ждём логопеда в комнате...');
          setStatus(text === 'Собеседник ещё не в комнате.' ? 'Ждём логопеда в комнате...' : text);
        }
      });
      await waitForPeer(peer);
      if (!aliveRef.current) {
        peer.destroy();
        return;
      }
      startingRef.current = false;
      dialPatient(roomName);
    } catch (error) {
      startingRef.current = false;
      inCallRef.current = false;
      window.clearTimeout(retryRef.current);
      const prev = callRef.current;
      callRef.current = null;
      prev?.close();
      peerRef.current?.destroy();
      peerRef.current = null;
      stopStream(localRef.current);
      localRef.current = null;
      setLocalStream(null);
      setRemoteStream(null);
      setInCall(false);
      setStatus(peerErrorText(error, 'Не получилось начать созвон. Разрешите камеру и микрофон.'));
    }
  };

  const createRoom = () => {
    const next = makeRoomCode();
    setRoom(next);
    setRole('therapist');
    setStatus('Комната создана. Скопируйте ссылку и отправьте ученику.');
  };

  const copyInvite = async () => {
    if (!room.trim()) {
      setStatus('Сначала создайте комнату или вставьте код.');
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteLink(room.trim()));
      setStatus('Ссылка скопирована.');
    } catch {
      setStatus(inviteLink(room.trim()));
    }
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

  return (
    <div className={`call-panel${inCall ? ' is-live' : ''}`}>
      {!inCall && (
        <>
          <div className="tab-row">
            <button type="button" className={tab === 'meet' ? 'is-active' : ''} onClick={() => setTab('meet')}>
              Созвон на сайте
            </button>
            <button type="button" className={tab === 'zoom' ? 'is-active' : ''} onClick={() => setTab('zoom')}>
              Zoom
            </button>
          </div>
          {tab === 'meet' ? (
            <div className="panel">
              <h2>Видеосвязь с логопедом</h2>
              <p className="panel-lead">
                Занятие ведёт живой логопед. Мы сами логопеды, поэтому созвон сделали на своей платформе: видно лицо, губы
                и язык. Специалист открывает комнату, ученик заходит по ссылке.
              </p>
              <div className="choice-row">
                <label>
                  <input type="radio" name="call-role" checked={role === 'patient'} onChange={() => setRole('patient')} />
                  Я ученик или родитель
                </label>
                <label>
                  <input type="radio" name="call-role" checked={role === 'therapist'} onChange={() => setRole('therapist')} />
                  Я логопед
                </label>
              </div>
              <label className="field">
                Имя на занятии
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={40} />
              </label>
              <label className="field">
                Код комнаты
                <input
                  value={room}
                  onChange={(event) => setRoom(event.target.value)}
                  placeholder={role === 'patient' ? 'Код из ссылки логопеда' : 'Создайте комнату'}
                />
              </label>
              <div className="dialog-actions">
                {role === 'therapist' && (
                  <button type="button" className="xp-btn" onClick={createRoom}>
                    Создать комнату
                  </button>
                )}
                <button type="button" className="xp-btn" onClick={() => void copyInvite()}>
                  Скопировать ссылку
                </button>
                <button type="button" className="xp-btn is-primary" onClick={() => void startCall()}>
                  Войти в созвон
                </button>
              </div>
              {status && <p className="status-line">{status}</p>}
            </div>
          ) : (
            <div className="panel">
              <h2>Встреча в Zoom</h2>
              <p className="panel-lead">
                Если занятие уже назначено в Zoom, вставьте ссылку. Браузер откроет встречу в новой вкладке.
              </p>
              <label className="field">
                Ссылка Zoom
                <input
                  value={zoomLink}
                  onChange={(event) => setZoomLink(event.target.value)}
                  placeholder="https://zoom.us/j/..."
                />
              </label>
              <div className="dialog-actions">
                <button type="button" className="xp-btn is-primary" onClick={openZoom}>
                  Открыть Zoom
                </button>
              </div>
              {status && <p className="status-line">{status}</p>}
            </div>
          )}
        </>
      )}
      {inCall && (
        <>
          <div className="video-grid">
            <figure>
              <video ref={remoteVideo} autoPlay playsInline />
              <figcaption>Собеседник</figcaption>
            </figure>
            <figure className="is-local">
              <video ref={localVideo} autoPlay muted playsInline />
              <figcaption>{name.trim() || 'Вы'}</figcaption>
            </figure>
          </div>
          <div className="call-bar">
            <span>{status}</span>
            <button type="button" className="xp-btn" onClick={() => void copyInvite()}>
              Ссылка ученику
            </button>
            <button type="button" className="xp-btn" onClick={stopCall}>
              Завершить
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function PracticePanel() {
  const [active, setActive] = useState(PRACTICE[0].id);
  const current = PRACTICE.find((item) => item.id === active) ?? PRACTICE[0];
  return (
    <div className="split">
      <ul className="split-nav">
        {PRACTICE.map((item) => (
          <li key={item.id}>
            <button type="button" className={item.id === current.id ? 'is-active' : ''} onClick={() => setActive(item.id)}>
              {item.title}
            </button>
          </li>
        ))}
      </ul>
      <div className="split-main panel">
        <h2>{current.title}</h2>
        <p className="panel-lead">{current.lead}</p>
        <p>Это текст для самостоятельной тренировки. На занятии логопед поправит звук вживую.</p>
        <ol>
          {current.items.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function BookingPanel() {
  const shared = backendConfigured();
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [when, setWhen] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(() => readStored('logoped-booking') ?? '');

  const submit = async () => {
    if (!name.trim() || !contact.trim()) {
      setSaved('Укажите имя и как с вами связаться.');
      return;
    }
    const text = [`Заявка: ${name.trim()}`, `Контакт: ${contact.trim()}`, when.trim() ? `Когда удобно: ${when.trim()}` : '', note.trim()]
      .filter(Boolean)
      .join('\n');
    const localOk = writeStored('logoped-booking', text);
    if (shared) {
      const sent = await submitBooking({
        name: name.trim(),
        contact: contact.trim(),
        when: when.trim(),
        note: note.trim(),
      });
      if (sent) {
        setSaved(`${text}\n\nЗаявку отправили команде.`);
        return;
      }
    }
    if (!localOk) {
      setSaved('Не получилось сохранить заявку. Скопируйте текст и пришлите в поддержку.');
      return;
    }
    setSaved(text);
  };

  return (
    <div className="panel">
      <h2>Запись на занятие</h2>
      <LocalOnlyNote
        extra={
          shared
            ? 'Заявку увидит команда. Созвон заявку сам не отправляет.'
            : 'Логопед не увидит заявку, пока вы сами не пришлёте текст в поддержку. Созвон заявку сам не отправляет.'
        }
      />
      <label className="field">
        Имя
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
      </label>
      <label className="field">
        Телефон или Telegram
        <input value={contact} onChange={(event) => setContact(event.target.value)} maxLength={80} />
      </label>
      <label className="field">
        Когда удобно
        <input value={when} onChange={(event) => setWhen(event.target.value)} placeholder="Будни после 17:00" />
      </label>
      <label className="field">
        Что беспокоит
        <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={4} />
      </label>
      <div className="dialog-actions">
        <button type="button" className="xp-btn is-primary" onClick={() => void submit()}>
          {shared ? 'Отправить заявку' : 'Сохранить заявку'}
        </button>
        {saved.includes('Контакт:') && !saved.includes('Заявку отправили команде') && (
          <button
            type="button"
            className="xp-btn"
            onClick={() => {
              void navigator.clipboard.writeText(saved).catch(() => undefined);
            }}
          >
            Скопировать текст
          </button>
        )}
      </div>
      {saved && <pre className="saved-note">{saved}</pre>}
    </div>
  );
}

export function NotesPanel() {
  const [note, setNote] = useState(() => readStored('logoped-notes') ?? 'Домашнее задание:\n');
  useEffect(() => {
    writeStored('logoped-notes', note);
  }, [note]);
  return (
    <div className="notes-panel">
      <LocalOnlyNote local extra="Блокнот остаётся в этом браузере." />
      <textarea value={note} onChange={(event) => setNote(event.target.value)} aria-label="Домашнее задание" />
    </div>
  );
}

export function HelpPanel() {
  const shared = backendConfigured();
  return (
    <div className="panel">
      <h2>Как пользоваться кабинетом</h2>
      <p>
        Мы сами логопеды и сами делаем платформу. Нянь и логопедов проверяем. Маме нужен живой человек: на занятии и рядом
        с ребёнком.
      </p>
      <ol>
        <li>Справка уже внутри запущенного кабинета. На первом экране нажмите Запустить, если стол ещё не открыт.</li>
        <li>Для няни откройте программу Няни, задайте район, возраст и график. В списке пока примеры анкет.</li>
        <li>
          {shared
            ? 'Отправьте заявку няне. Команда её увидит и передаст няне после проверки.'
            : 'Сохраните текст заявки и пришлите его в поддержку. Няня сама заявку из браузера не получит.'}
        </li>
        <li>Для логопеда откройте Созвон. Логопед создаёт комнату и копирует ссылку.</li>
        <li>Мама открывает ссылку, пишет имя и входит.</li>
        <li>
          {shared
            ? 'Для переписки откройте Чат. Один человек создаёт комнату, второй заходит по ссылке. История комнаты сохраняется, её увидит тот, кто знает код.'
            : 'Для переписки откройте Чат. Один человек создаёт комнату, второй заходит по ссылке. Если чат не соединился, напишите в поддержку.'}
        </li>
        <li>Разрешите камеру и микрофон. Для звуков лучше наушники.</li>
      </ol>
      <p>
        Если прямой созвон не соединился, проверьте сеть и вкладку Zoom: туда можно вставить ссылку уже назначенной
        встречи. Часть сетей соединяется только через запасной путь.
      </p>
      <p>
        {shared
          ? 'Личных кабинетов пока нет. Заявки, анкеты и чат хранятся у сервиса. Блокнот остаётся в этом браузере.'
          : 'Данные сохраняются только в этом браузере. Личных кабинетов пока нет.'}
      </p>
      <p>
        Поддержка в правом нижнем углу: Telegram {clinic.support.telegramLabel} и Instagram {clinic.support.instagramLabel}.
      </p>
    </div>
  );
}

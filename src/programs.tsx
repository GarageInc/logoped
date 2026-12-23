import { useEffect, useRef, useState } from 'react';
import { clinic } from './config';
import { inviteLink, isZoomUrl, makeRoomCode, roomFromLocation } from './jitsi';
import { attachStream, createPeer, openCamera, stopStream, waitForPeer, type MediaConnection, type Peer } from './p2p';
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
    lead: 'Повторяйте медленно, глядя в камеру. Логопед поправит положение языка.',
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
  } catch {
    /* private mode can block storage */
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
        Здесь можно найти няню на нужные часы и выйти на занятие с логопедом по видеосвязи.
      </p>
      <div className="home-cards">
        <article>
          <h3>Няня</h3>
          <p>Подберите человека по району, возрасту ребёнка, графику и ставке. Заявку можно оставить прямо в карточке.</p>
          <button type="button" className="xp-btn is-primary" onClick={onOpenNannies}>
            Найти няню
          </button>
        </article>
        <article>
          <h3>Логопед</h3>
          <p>Созвон идёт на сайте: видно лицо, губы и язык. Логопед создаёт комнату и присылает ссылку.</p>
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
  const [postAges, setPostAges] = useState<ChildAge[]>(['1-3']);
  const [postSchedule, setPostSchedule] = useState<Schedule[]>(['day']);
  const [postSaved, setPostSaved] = useState('');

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

  const sendRequest = () => {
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
    writeStored(`mama-nanny-request-${selected.id}`, text);
    setRequestSaved(text);
  };

  const postNanny = () => {
    if (!postName.trim() || !postAbout.trim() || postAges.length === 0 || postSchedule.length === 0) {
      setPostSaved('Напишите имя, о себе, возраст детей и график.');
      return;
    }
    const nanny: Nanny = {
      id: `local-${Date.now()}`,
      name: postName.trim(),
      district: postDistrict,
      ages: postAges,
      schedule: postSchedule,
      rate: Number(postRate) || 450,
      experienceYears: 1,
      duties: ['по договорённости'],
      about: postAbout.trim(),
      demo: false,
    };
    savePostedNanny(nanny);
    setNannies(allNannies());
    setSelectedId(nanny.id);
    setTab('search');
    setPostSaved('Анкета сохранена в этом браузере и появилась в поиске.');
  };

  return (
    <div className="nanny-panel">
      <div className="tab-row">
        <button type="button" className={tab === 'search' ? 'is-active' : ''} onClick={() => setTab('search')}>
          Найти няню
        </button>
        <button type="button" className={tab === 'post' ? 'is-active' : ''} onClick={() => setTab('post')}>
          Я няня
        </button>
      </div>
      {tab === 'post' ? (
        <div className="panel">
          <h2>Анкета няни</h2>
          <p className="panel-lead">Анкета остаётся в этом браузере и сразу попадает в поиск на этом компьютере.</p>
          <label className="field">
            Имя
            <input value={postName} onChange={(event) => setPostName(event.target.value)} />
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
          <button type="button" className="xp-btn is-primary" onClick={postNanny}>
            Опубликовать
          </button>
          {postSaved && <p className="status-line">{postSaved}</p>}
        </div>
      ) : (
        <>
          <div className="nanny-filters">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Имя, район, навык" />
            <select value={district} onChange={(event) => setDistrict(event.target.value)}>
              <option value="">Все районы</option>
              {DISTRICTS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select value={age} onChange={(event) => setAge(event.target.value as ChildAge | '')}>
              <option value="">Любой возраст</option>
              {(Object.keys(AGE_LABEL) as ChildAge[]).map((item) => (
                <option key={item} value={item}>
                  {AGE_LABEL[item]}
                </option>
              ))}
            </select>
            <select value={schedule} onChange={(event) => setSchedule(event.target.value as Schedule | '')}>
              <option value="">Любой график</option>
              {(Object.keys(SCHEDULE_LABEL) as Schedule[]).map((item) => (
                <option key={item} value={item}>
                  {SCHEDULE_LABEL[item]}
                </option>
              ))}
            </select>
            <input value={maxRate} onChange={(event) => setMaxRate(event.target.value)} placeholder="Ставка до, ₽" />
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
                  {selected.demo ? ' · пример анкеты' : ''}
                </p>
                <p>{selected.about}</p>
                <p>
                  Опыт {selected.experienceYears} {selected.experienceYears === 1 ? 'год' : selected.experienceYears < 5 ? 'года' : 'лет'} ·{' '}
                  {selected.rate} ₽/час
                </p>
                <p>Возраст: {selected.ages.map((item) => AGE_LABEL[item]).join(', ')}</p>
                <p>График: {selected.schedule.map((item) => SCHEDULE_LABEL[item]).join(', ')}</p>
                <p>Может: {selected.duties.join(', ')}</p>
                <label className="field">
                  Ваше имя
                  <input value={requestName} onChange={(event) => setRequestName(event.target.value)} />
                </label>
                <label className="field">
                  Телефон или Telegram
                  <input value={requestContact} onChange={(event) => setRequestContact(event.target.value)} />
                </label>
                <label className="field">
                  Когда нужна помощь
                  <textarea value={requestNote} onChange={(event) => setRequestNote(event.target.value)} rows={3} />
                </label>
                <button type="button" className="xp-btn is-primary" onClick={sendRequest}>
                  Оставить заявку
                </button>
                {requestSaved && <pre className="saved-note">{requestSaved}</pre>}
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
    return () => {
      window.clearTimeout(retryRef.current);
      callRef.current?.close();
      peerRef.current?.destroy();
      stopStream(localRef.current);
    };
  }, []);

  const stopCall = () => {
    window.clearTimeout(retryRef.current);
    callRef.current?.close();
    callRef.current = null;
    peerRef.current?.destroy();
    peerRef.current = null;
    stopStream(localRef.current);
    localRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    connectedRef.current = false;
    setInCall(false);
    setStatus('Созвон завершён.');
  };

  const bindCall = (call: MediaConnection) => {
    callRef.current = call;
    call.on('stream', (stream) => {
      connectedRef.current = true;
      window.clearTimeout(retryRef.current);
      setRemoteStream(stream);
      setStatus('Собеседник на связи.');
    });
    call.on('close', () => {
      connectedRef.current = false;
      setRemoteStream(null);
      setStatus('Собеседник вышел. Можно подождать повторного входа.');
    });
  };

  const startCall = async () => {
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
    writeStored('logoped-name', displayName);
    connectedRef.current = false;
    setStatus('Подключаем камеру и микрофон...');
    try {
      const stream = await openCamera();
      localRef.current = stream;
      setLocalStream(stream);
      setInCall(true);
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomName);
      window.history.replaceState(null, '', url);

      if (role === 'therapist') {
        const peer = createPeer(roomName);
        peerRef.current = peer;
        peer.on('call', (call) => {
          call.answer(stream);
          bindCall(call);
        });
        peer.on('error', (error) => {
          setStatus(error.message || 'Не получилось открыть комнату.');
        });
        await waitForPeer(peer);
        setStatus('Комната открыта. Ждём ученика по ссылке.');
        return;
      }

      const peer = createPeer();
      peerRef.current = peer;
      peer.on('error', () => {
        if (!connectedRef.current) setStatus('Ждём логопеда в комнате...');
      });
      await waitForPeer(peer);

      const dial = () => {
        if (!peerRef.current || !localRef.current || connectedRef.current) return;
        callRef.current?.close();
        const call = peer.call(roomName, localRef.current);
        bindCall(call);
        setStatus('Звоним логопеду...');
        retryRef.current = window.setTimeout(() => {
          if (!connectedRef.current) dial();
        }, 2500);
      };
      dial();
    } catch (error) {
      stopStream(localRef.current);
      localRef.current = null;
      setLocalStream(null);
      setInCall(false);
      setStatus(error instanceof Error ? error.message : 'Не получилось начать созвон.');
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
                Звонок идёт напрямую между двумя браузерами на этом сайте. Логопед открывает комнату, ученик заходит по
                ссылке.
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
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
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
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [when, setWhen] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(() => readStored('logoped-booking') ?? '');

  const submit = () => {
    if (!name.trim() || !contact.trim()) {
      setSaved('Укажите имя и как с вами связаться.');
      return;
    }
    const text = [`Заявка: ${name.trim()}`, `Контакт: ${contact.trim()}`, when.trim() ? `Когда удобно: ${when.trim()}` : '', note.trim()]
      .filter(Boolean)
      .join('\n');
    writeStored('logoped-booking', text);
    setSaved(text);
  };

  return (
    <div className="panel">
      <h2>Запись на занятие</h2>
      <p className="panel-lead">Заявка сохраняется в этом браузере. Логопед увидит её, когда вы пришлёте текст или зайдёте на созвон.</p>
      <label className="field">
        Имя
        <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="field">
        Телефон или Telegram
        <input value={contact} onChange={(event) => setContact(event.target.value)} />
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
        <button type="button" className="xp-btn is-primary" onClick={submit}>
          Сохранить заявку
        </button>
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
      <textarea value={note} onChange={(event) => setNote(event.target.value)} aria-label="Домашнее задание" />
    </div>
  );
}

export function HelpPanel() {
  return (
    <div className="panel">
      <h2>Как пользоваться кабинетом</h2>
      <ol>
        <li>Нажмите Запустить на первом экране.</li>
        <li>Для няни откройте программу Няни, задайте район, возраст и график.</li>
        <li>Для логопеда откройте Созвон. Логопед создаёт комнату и копирует ссылку.</li>
        <li>Мама открывает ссылку, пишет имя и входит.</li>
        <li>Разрешите камеру и микрофон. Для звуков лучше наушники.</li>
      </ol>
      <p>
        Если прямой созвон не соединился, проверьте сеть и вкладку Zoom: туда можно вставить ссылку уже назначенной
        встречи.
      </p>
    </div>
  );
}

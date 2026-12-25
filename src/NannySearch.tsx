import { useEffect, useState } from 'react';
import { track } from './analytics';
import { useCompact } from './compact';
import { backendConfigured, fetchCheckedNannies, makeNannyId, submitNanny, submitNannyRequest } from './backend';
import { LocalOnlyNote } from './LocalOnlyNote';
import { clinic } from './config';
import {
  AGE_LABEL,
  DEFAULT_CITY,
  DISTRICTS,
  KIND_LABEL,
  LATER_ABOUT,
  NEED_LABEL,
  SCHEDULE_LABEL,
  UNSPECIFIED_DISTRICT,
  allNannies,
  isKazanCity,
  savePostedNanny,
  yearsLabel,
  type CareNeed,
  type ChildAge,
  type Nanny,
  type NannyKind,
  type Schedule,
} from './nannies';
import { rememberName, rememberedCity, rememberedContact, rememberedName, useDraft, writeDraft } from './drafts';
import { pushScreenSnap, readScreenSnap, startScreenHistory, subscribeScreenSnap } from './screenHistory';
import { SavedNote } from './SavedNote';
import { VerifiedBadge } from './VerifiedBadge';
import { rememberHistory } from './profileStore';
import { readLocal, writeLocal } from './storage';

function toggleItem<T>(list: T[], item: T) {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

export function NanniesPanel() {
  const [nannies, setNannies] = useState<Nanny[]>(() => allNannies());
  const [sharedNannies, setSharedNannies] = useState<Nanny[]>([]);
  const shared = backendConfigured();
  const [requestNeed, setRequestNeed] = useDraft<CareNeed>('requestNeed', 'sit');
  const [selectedId, setSelectedId] = useState<string | null>(() => readScreenSnap().nannyId);
  const [tab, setTab] = useState<'list' | 'post'>(() => readScreenSnap().nannyTab);
  const [requestName, setRequestNameState] = useState(() => rememberedName());
  const [requestContact, setRequestContactState] = useState(() => rememberedContact());
  const [requestCity, setRequestCityState] = useState(() => rememberedCity(DEFAULT_CITY));
  const [requestNote, setRequestNote] = useDraft('requestNote', '');
  const [requestMore, setRequestMore] = useState(false);
  const [requestSaved, setRequestSaved] = useState('');
  const [postName, setPostName] = useDraft('postName', '');
  const [postCity, setPostCity] = useDraft('postCity', DEFAULT_CITY);
  const [postDistrict, setPostDistrict] = useDraft('postDistrict', UNSPECIFIED_DISTRICT);
  const [postRate, setPostRate] = useDraft('postRate', '450');
  const [postAbout, setPostAbout] = useDraft('postAbout', '');
  const [postContact, setPostContact] = useDraft('postContact', '');
  const [postAges, setPostAges] = useDraft<ChildAge[]>('postAges', ['1-3']);
  const [postSchedule, setPostSchedule] = useDraft<Schedule[]>('postSchedule', ['day']);
  const [postMore, setPostMore] = useState(false);
  const [postSaved, setPostSaved] = useState('');
  const [postCopy, setPostCopy] = useState('');
  const [savedBind, setSavedBind] = useState(() => readLocal('mama-nanny-bind') || '');
  const [postKind, setPostKind] = useDraft<NannyKind>('postKind', 'nanny');
  const setRequestName = (value: string) => {
    setRequestNameState(value);
    rememberName(value);
  };
  const setRequestContact = (value: string) => {
    setRequestContactState(value);
    writeDraft('contact', value);
  };
  const setRequestCity = (value: string) => {
    setRequestCityState(value);
    writeDraft('city', value);
  };
  const compact = useCompact();
  const [detailOpen, setDetailOpen] = useState(() => readScreenSnap().nannyDetail);
  const selected = nannies.find((item) => item.id === selectedId) ?? nannies[0] ?? null;

  useEffect(() => {
    setRequestSaved('');
    setRequestMore(false);
  }, [selected?.id]);

  useEffect(() => {
    let alive = true;
    void fetchCheckedNannies().then((rows) => {
      if (!alive || !rows) return;
      setSharedNannies(rows);
      setNannies(allNannies(rows));
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!compact || !detailOpen || !selectedId) return;
    if (!nannies.some((item) => item.id === selectedId)) setDetailOpen(false);
  }, [compact, detailOpen, nannies, selectedId]);

  useEffect(() => startScreenHistory(), []);

  useEffect(() => {
    return subscribeScreenSnap((snap) => {
      setTab(snap.nannyTab);
      setSelectedId(snap.nannyId);
      setDetailOpen(snap.nannyDetail);
    });
  }, []);

  const openNannyTab = (next: 'list' | 'post') => {
    if (next === tab) return;
    setTab(next);
    if (next === 'list' && readScreenSnap().nannyTab === 'post') {
      window.history.back();
      return;
    }
    pushScreenSnap({ nannyTab: next, nannyDetail: false });
  };

  const openNannyCard = (nanny: Nanny) => {
    setSelectedId(nanny.id);
    setRequestSaved('');
    if (nanny.kind === 'therapist') setRequestNeed('lesson');
    else if (nanny.kind === 'both') setRequestNeed('both');
    else setRequestNeed('sit');
    if (compact) {
      setDetailOpen(true);
      pushScreenSnap({ nannyTab: 'list', nannyId: nanny.id, nannyDetail: true });
    }
  };

  const closeNannyCard = () => {
    if (readScreenSnap().nannyDetail) {
      window.history.back();
      return;
    }
    setDetailOpen(false);
  };

  const sendRequest = async () => {
    if (!selected) return;
    const cityName = requestCity.trim() || DEFAULT_CITY;
    if (!requestName.trim() || !requestContact.trim()) {
      setRequestSaved('Укажите имя и как с вами связаться.');
      return;
    }
    const text = [
      `${KIND_LABEL[selected.kind]}: ${selected.name}, ${selected.city}, ${selected.district}`,
      `Нужно: ${NEED_LABEL[requestNeed]}`,
      `Мама: ${requestName.trim()}`,
      `Город: ${cityName}`,
      `Контакт: ${requestContact.trim()}`,
      requestNote.trim(),
    ]
      .filter(Boolean)
      .join('\n');
    const localOk = writeLocal(`mama-nanny-request-${selected.id}`, text);
    rememberHistory({
      kind: 'nanny_request',
      title: `Заявка: ${selected.name}`,
      detail: text,
      ref: selected.id,
    });
    if (shared) {
      const sent = await submitNannyRequest({
        nannyId: selected.id,
        nannyName: selected.name,
        city: cityName,
        district: selected.district,
        momName: requestName.trim(),
        contact: requestContact.trim(),
        note: requestNote.trim(),
        need: requestNeed,
      });
      if (sent) {
        track('submit_nanny_request');
        const status = selected.demo || !selected.checked
          ? 'Заявку отправили команде. Специалисту её передадут после проверки.'
          : 'Заявку отправили. Если специалист открыл бота, он ответит там кнопкой. Контакт откроется после ответа Беру. Иначе поможет команда.';
        setRequestSaved(`${text}\n\n${status}`);
        return;
      }
    }
    if (!localOk) {
      setRequestSaved('Не получилось сохранить заявку. Скопируйте текст и пришлите в поддержку.');
      return;
    }
    track('submit_nanny_request');
    setRequestSaved(text);
  };

  const changePostCity = (value: string) => {
    const wasKazan = isKazanCity(postCity);
    const nextKazan = isKazanCity(value);
    setPostCity(value);
    if (nextKazan && (!wasKazan || (postDistrict !== UNSPECIFIED_DISTRICT && !(DISTRICTS as readonly string[]).includes(postDistrict)))) {
      setPostDistrict(UNSPECIFIED_DISTRICT);
      return;
    }
    if (!nextKazan && wasKazan) setPostDistrict(UNSPECIFIED_DISTRICT);
  };

  const postNanny = async () => {
    const cityName = postCity.trim() || DEFAULT_CITY;
    const districtName = postDistrict.trim() || UNSPECIFIED_DISTRICT;
    const about = postAbout.trim() || LATER_ABOUT;
    const ages = postAges.length ? postAges : (['1-3'] as ChildAge[]);
    const schedule = postSchedule.length ? postSchedule : (['day'] as Schedule[]);
    if (!postName.trim() || !postContact.trim()) {
      setPostSaved('Напишите имя и телефон или Telegram.');
      return;
    }
    const nanny: Nanny = {
      id: shared ? makeNannyId() : `local-${Date.now()}`,
      name: postName.trim(),
      city: cityName,
      district: districtName,
      ages,
      schedule,
      rate: Math.round(Number(postRate)) || 450,
      experienceYears: 1,
      duties: ['по договорённости'],
      about,
      demo: false,
      checked: false,
      kind: postKind,
      contact: postContact.trim(),
    };
    const localOk = savePostedNanny(nanny);
    rememberHistory({
      kind: 'nanny_profile',
      title: `Анкета: ${nanny.name}`,
      detail: `${nanny.city}, ${nanny.district}`,
      ref: nanny.id,
    });
    const remote = shared ? await submitNanny(nanny) : false;
    const remoteOk = Boolean(remote);
    const bindCode = typeof remote === 'string' ? remote : '';
    if (bindCode) {
      writeLocal('mama-nanny-bind', bindCode);
      setSavedBind(bindCode);
    }
    if (!localOk && !remoteOk) {
      setPostSaved('Не получилось сохранить анкету. Напишите в поддержку.');
      setPostCopy('');
      return;
    }
    track('submit_nanny');
    const text = [
      `Анкета: ${nanny.name}, ${KIND_LABEL[nanny.kind]}`,
      `Контакт: ${nanny.contact}`,
      `Город: ${nanny.city}`,
      `Район: ${nanny.district}`,
      `Ставка: ${nanny.rate} ₽/час`,
      `Возраст: ${nanny.ages.map((item) => AGE_LABEL[item]).join(', ')}`,
      `График: ${nanny.schedule.map((item) => SCHEDULE_LABEL[item]).join(', ')}`,
      bindCode ? `Код для бота: ${bindCode}` : '',
      nanny.about,
    ]
      .filter(Boolean)
      .join('\n');
    setNannies(allNannies(sharedNannies));
    setPostCopy(text);
    setPostSaved(
      remoteOk
        ? bindCode
          ? `Анкету отправили на проверку. В список она попадёт после проверки. Чтобы получать заявки в Telegram, откройте бота и пришлите код ${bindCode}.`
          : 'Анкету отправили на проверку. В список она попадёт после проверки.'
        : 'Анкету сохранили в этом браузере. В список она попадёт после проверки. Чтобы её разобрали, скопируйте текст и пришлите в поддержку.',
    );
  };

  return (
    <div className="nanny-panel">
      <div className="tab-row">
        <button type="button" className={tab === 'list' ? 'is-active' : ''} onClick={() => openNannyTab('list')}>
          Список
        </button>
        <button type="button" className={tab === 'post' ? 'is-active' : ''} onClick={() => openNannyTab('post')}>
          Оставить анкету
        </button>
      </div>
      {tab === 'post' ? (
        <div className="panel">
          <h2>Анкета специалиста</h2>
          <p className="panel-lead">
            Сначала имя и как с вами связаться. Остальное можно дописать позже.
            {shared ? ' Контакт остаётся у команды и в списке не показывается.' : ' После сохранения пришлите текст в поддержку.'}
            {' '}
            Анкету можно оставить и в Telegram: {clinic.careBot.label}.
          </p>
          <LocalOnlyNote extra={shared ? 'Другие посетители эту анкету не увидят, пока её не проверят.' : 'Другие посетители эту анкету не увидят.'} />
          <label className="field">
            Кто вы
            <select value={postKind} onChange={(event) => setPostKind(event.target.value as NannyKind)}>
              {(Object.keys(KIND_LABEL) as NannyKind[]).map((item) => (
                <option key={item} value={item}>
                  {KIND_LABEL[item]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Имя
            <input value={postName} onChange={(event) => setPostName(event.target.value)} autoComplete="name" />
          </label>
          <label className="field">
            Телефон или Telegram
            <input value={postContact} onChange={(event) => setPostContact(event.target.value)} autoComplete="tel" />
          </label>
          {postMore && (
            <>
              <label className="field">
                Город
                <input value={postCity} onChange={(event) => changePostCity(event.target.value)} maxLength={80} />
              </label>
              <label className="field">
                Район
                {isKazanCity(postCity) ? (
                  <select value={postDistrict} onChange={(event) => setPostDistrict(event.target.value)}>
                    <option value={UNSPECIFIED_DISTRICT}>{UNSPECIFIED_DISTRICT}</option>
                    {DISTRICTS.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                ) : (
                  <input value={postDistrict} onChange={(event) => setPostDistrict(event.target.value)} maxLength={40} />
                )}
              </label>
              <label className="field">
                Ставка, ₽/час
                <input value={postRate} onChange={(event) => setPostRate(event.target.value)} inputMode="numeric" />
              </label>
              <fieldset className="field">
                <legend>Возраст детей</legend>
                {(Object.keys(AGE_LABEL) as ChildAge[]).map((item) => (
                  <label key={item}>
                    <input
                      type="checkbox"
                      checked={postAges.includes(item)}
                      onChange={() => setPostAges((current) => toggleItem(current, item))}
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
                      onChange={() => setPostSchedule((current) => toggleItem(current, item))}
                    />
                    {SCHEDULE_LABEL[item]}
                  </label>
                ))}
              </fieldset>
              <label className="field">
                О себе
                <textarea value={postAbout} onChange={(event) => setPostAbout(event.target.value)} rows={4} />
              </label>
            </>
          )}
          <div className="nanny-card-actions">
            <button type="button" className="xp-btn more-toggle" onClick={() => setPostMore((value) => !value)}>
              {postMore ? 'Скрыть остальное' : 'Остальное можно заполнить позже'}
            </button>
            <button type="button" className="xp-btn is-primary" onClick={() => void postNanny()}>
              {shared ? 'Отправить анкету' : 'Сохранить анкету'}
            </button>
          </div>
          {savedBind && !postSaved ? <p className="status-line">Код для бота: {savedBind}. Его можно прислать в Telegram, чтобы получать заявки.</p> : null}
          {postSaved && <p className="status-line">{postSaved}</p>}
          <SavedNote text={postCopy} canCopy={Boolean(postCopy)} copyLabel="Скопировать анкету" />
        </div>
      ) : (
        <>
          {!(compact && detailOpen) && (
            <p className="nanny-note">
              В списке все анкеты. Нянь и логопедов проверяем до знакомства с семьёй. Заявку и анкету можно оставить в Telegram:{' '}
              <a href={clinic.careBot.url} target="_blank" rel="noreferrer">
                {clinic.careBot.label}
              </a>
              .
            </p>
          )}
          <div className={`nanny-split${compact && detailOpen ? ' is-detail' : ''}${compact && !detailOpen ? ' is-list' : ''}`}>
            <ul className="nanny-list">
              {nannies.map((nanny) => (
                <li key={nanny.id}>
                  <button
                    type="button"
                    className={selected?.id === nanny.id ? 'is-active' : ''}
                    onClick={() => openNannyCard(nanny)}
                  >
                    <strong>{nanny.name}</strong>
                    <VerifiedBadge checked={nanny.checked} demo={nanny.demo} />
                    <span>
                      {KIND_LABEL[nanny.kind]} · {nanny.city}, {nanny.district} · {nanny.rate} ₽/час
                    </span>
                  </button>
                </li>
              ))}
              {nannies.length === 0 && <li className="nanny-empty">Пока в списке никого нет.</li>}
            </ul>
            {selected && (!compact || detailOpen) && (
              <div className="panel nanny-card">
                {compact && (
                  <button type="button" className="xp-btn nanny-back" onClick={() => closeNannyCard()}>
                    К списку
                  </button>
                )}
                <h2>{selected.name}</h2>
                <p className="panel-role">
                  {KIND_LABEL[selected.kind]} · {selected.district}, {selected.city}
                </p>
                <VerifiedBadge checked={selected.checked} demo={selected.demo} />
                <p>{selected.about}</p>
                <p>
                  Опыт {selected.experienceYears} {yearsLabel(selected.experienceYears)} · {selected.rate} ₽/час
                </p>
                <p>Возраст: {selected.ages.map((item) => AGE_LABEL[item]).join(', ')}</p>
                <p>График: {selected.schedule.map((item) => SCHEDULE_LABEL[item]).join(', ')}</p>
                <p>Может: {selected.duties.join(', ')}</p>
                <LocalOnlyNote
                  extra={
                    shared
                      ? selected.demo
                        ? 'Это пример анкеты. Заявку увидит команда.'
                        : 'Заявку получит специалист в Telegram, если он открыл бота. Контакт родителя откроется после кнопки Беру. Иначе поможет команда.'
                      : 'Специалист не увидит заявку, пока вы сами не пришлёте текст в поддержку. Имя и контакт остаются в этом браузере.'
                  }
                />
                <label className="field">
                  Ваше имя
                  <input
                    value={requestName}
                    onChange={(event) => setRequestName(event.target.value)}
                    autoComplete="name"
                    maxLength={80}
                  />
                </label>
                <label className="field">
                  Телефон или Telegram
                  <input
                    value={requestContact}
                    onChange={(event) => setRequestContact(event.target.value)}
                    autoComplete="tel"
                    maxLength={80}
                  />
                </label>
                {requestMore && (
                  <>
                    <label className="field">
                      Город
                      <input value={requestCity} onChange={(event) => setRequestCity(event.target.value)} maxLength={80} />
                    </label>
                    <label className="field">
                      Какая помощь нужна
                      <select value={requestNeed} onChange={(event) => setRequestNeed(event.target.value as CareNeed)}>
                        {(Object.keys(NEED_LABEL) as CareNeed[]).map((item) => (
                          <option key={item} value={item}>
                            {NEED_LABEL[item]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Когда нужна помощь
                      <textarea value={requestNote} onChange={(event) => setRequestNote(event.target.value)} rows={3} />
                    </label>
                  </>
                )}
                <div className="nanny-card-actions">
                  <button type="button" className="xp-btn more-toggle" onClick={() => setRequestMore((value) => !value)}>
                    {requestMore ? 'Скрыть остальное' : 'Остальное можно заполнить позже'}
                  </button>
                  <button type="button" className="xp-btn is-primary" onClick={() => void sendRequest()}>
                    {shared ? 'Отправить заявку' : 'Сохранить текст заявки'}
                  </button>
                </div>
                <SavedNote
                  text={requestSaved}
                  canCopy={requestSaved.includes('Контакт:') && !requestSaved.includes('Заявку отправили')}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

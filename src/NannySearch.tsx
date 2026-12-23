import { useEffect, useState } from 'react';
import { track } from './analytics';
import { useCompact } from './compact';
import { backendConfigured, fetchCheckedNannies, makeNannyId, submitNanny, submitNannyRequest } from './backend';
import { LocalOnlyNote } from './LocalOnlyNote';
import {
  AGE_LABEL,
  DEFAULT_CITY,
  DISTRICTS,
  SCHEDULE_LABEL,
  allNannies,
  filterNannies,
  isKazanCity,
  savePostedNanny,
  usesKazanDistricts,
  yearsLabel,
  type ChildAge,
  type Nanny,
  type Schedule,
} from './nannies';
import { SavedNote } from './SavedNote';
import { VerifiedBadge } from './VerifiedBadge';
import { rememberHistory } from './profileStore';
import { writeLocal } from './storage';

function toggleItem<T>(list: T[], item: T) {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

export function NanniesPanel() {
  const [nannies, setNannies] = useState<Nanny[]>(() => allNannies());
  const [sharedNannies, setSharedNannies] = useState<Nanny[]>([]);
  const shared = backendConfigured();
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [age, setAge] = useState<ChildAge | ''>('');
  const [schedule, setSchedule] = useState<Schedule | ''>('');
  const [maxRate, setMaxRate] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'search' | 'post'>('search');
  const [requestName, setRequestName] = useState('');
  const [requestContact, setRequestContact] = useState('');
  const [requestCity, setRequestCity] = useState(DEFAULT_CITY);
  const [requestNote, setRequestNote] = useState('');
  const [requestSaved, setRequestSaved] = useState('');
  const [postName, setPostName] = useState('');
  const [postCity, setPostCity] = useState(DEFAULT_CITY);
  const [postDistrict, setPostDistrict] = useState<string>(DISTRICTS[0]);
  const [postRate, setPostRate] = useState('450');
  const [postAbout, setPostAbout] = useState('');
  const [postContact, setPostContact] = useState('');
  const [postAges, setPostAges] = useState<ChildAge[]>(['1-3']);
  const [postSchedule, setPostSchedule] = useState<Schedule[]>(['day']);
  const [postSaved, setPostSaved] = useState('');
  const [postCopy, setPostCopy] = useState('');
  const compact = useCompact();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const cityChoices = Array.from(new Set([DEFAULT_CITY, ...nannies.map((item) => item.city).filter(Boolean)]));
  const filtered = filterNannies(nannies, { query, city, district, age, schedule, maxRate });
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0] ?? null;

  useEffect(() => {
    setRequestSaved('');
    if (selected?.city) setRequestCity(selected.city);
  }, [selected?.id, selected?.city]);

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
    if (!filtered.some((item) => item.id === selectedId)) setDetailOpen(false);
  }, [compact, detailOpen, filtered, selectedId]);

  const sendRequest = async () => {
    if (!selected) return;
    if (!requestName.trim() || !requestContact.trim() || !requestCity.trim()) {
      setRequestSaved('Укажите имя, город и как с вами связаться.');
      return;
    }
    const text = [
      `Няня: ${selected.name}, ${selected.city}, ${selected.district}`,
      `Мама: ${requestName.trim()}`,
      `Город: ${requestCity.trim()}`,
      `Контакт: ${requestContact.trim()}`,
      requestNote.trim(),
    ]
      .filter(Boolean)
      .join('\n');
    const localOk = writeLocal(`mama-nanny-request-${selected.id}`, text);
    rememberHistory({
      kind: 'nanny_request',
      title: `Заявка няне ${selected.name}`,
      detail: text,
      ref: selected.id,
    });
    if (shared) {
      const sent = await submitNannyRequest({
        nannyId: selected.id,
        nannyName: selected.name,
        city: requestCity.trim(),
        district: selected.district,
        momName: requestName.trim(),
        contact: requestContact.trim(),
        note: requestNote.trim(),
      });
      if (sent) {
        track('submit_nanny_request');
        setRequestSaved(`${text}\n\nЗаявку отправили команде. Няне её передадут после проверки.`);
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
    if (nextKazan && (!wasKazan || !(DISTRICTS as readonly string[]).includes(postDistrict))) {
      setPostDistrict(DISTRICTS[0]);
      return;
    }
    if (!nextKazan && wasKazan) setPostDistrict('');
  };

  const postNanny = async () => {
    const cityName = postCity.trim() || DEFAULT_CITY;
    const districtName = postDistrict.trim();
    if (
      !postName.trim() ||
      !postAbout.trim() ||
      !postContact.trim() ||
      !cityName ||
      !districtName ||
      postAges.length === 0 ||
      postSchedule.length === 0
    ) {
      setPostSaved('Напишите имя, телефон или Telegram, город, район, о себе, возраст детей и график.');
      return;
    }
    const nanny: Nanny = {
      id: shared ? makeNannyId() : `local-${Date.now()}`,
      name: postName.trim(),
      city: cityName,
      district: districtName,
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
    rememberHistory({
      kind: 'nanny_profile',
      title: `Анкета няни: ${nanny.name}`,
      detail: `${nanny.city}, ${nanny.district}`,
      ref: nanny.id,
    });
    const remoteOk = shared ? await submitNanny(nanny) : false;
    if (!localOk && !remoteOk) {
      setPostSaved('Не получилось сохранить анкету. Напишите в поддержку.');
      setPostCopy('');
      return;
    }
    track('submit_nanny');
    const text = [
      `Анкета няни: ${nanny.name}`,
      `Контакт: ${nanny.contact}`,
      `Город: ${nanny.city}`,
      `Район: ${nanny.district}`,
      `Ставка: ${nanny.rate} ₽/час`,
      `Возраст: ${nanny.ages.map((item) => AGE_LABEL[item]).join(', ')}`,
      `График: ${nanny.schedule.map((item) => SCHEDULE_LABEL[item]).join(', ')}`,
      nanny.about,
    ].join('\n');
    setNannies(allNannies(sharedNannies));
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
            <input value={postName} onChange={(event) => setPostName(event.target.value)} autoComplete="name" />
          </label>
          <label className="field">
            Телефон или Telegram
            <input value={postContact} onChange={(event) => setPostContact(event.target.value)} autoComplete="tel" />
          </label>
          <label className="field">
            Город
            <input value={postCity} onChange={(event) => changePostCity(event.target.value)} maxLength={80} />
          </label>
          <label className="field">
            Район
            {isKazanCity(postCity) ? (
              <select value={postDistrict} onChange={(event) => setPostDistrict(event.target.value)}>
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
          <div className="nanny-card-actions">
            <button type="button" className="xp-btn is-primary" onClick={() => void postNanny()}>
              {shared ? 'Отправить анкету' : 'Сохранить анкету'}
            </button>
          </div>
          {postSaved && <p className="status-line">{postSaved}</p>}
          <SavedNote text={postCopy} canCopy={Boolean(postCopy)} copyLabel="Скопировать анкету" />
        </div>
      ) : (
        <>
          {!(compact && detailOpen) && (
            <p className="nanny-note">Нянь проверяем до знакомства с семьёй.</p>
          )}
          {compact && !detailOpen && (
            <div className="nanny-filter-toggle">
              <button type="button" className="xp-btn" onClick={() => setFiltersOpen((value) => !value)}>
                {filtersOpen ? 'Скрыть фильтры' : 'Фильтры'}
              </button>
            </div>
          )}
          {!(compact && detailOpen) && (
          <div className="nanny-filters">
            <label className="filter-field">
              Поиск
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Имя, город, район, навык" />
            </label>
            {(!compact || filtersOpen) && (
            <>
            <label className="filter-field filter-city nanny-filter-extra">
              Город
              <input
                value={city}
                onChange={(event) => {
                  const next = event.target.value;
                  const wasKazan = usesKazanDistricts(city);
                  const nextKazan = usesKazanDistricts(next);
                  setCity(next);
                  if (wasKazan !== nextKazan) setDistrict('');
                }}
                list="nanny-city-list"
                placeholder="Все города"
                maxLength={80}
              />
              <datalist id="nanny-city-list">
                {cityChoices.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
            <label className="filter-field filter-district nanny-filter-extra">
              Район
              {usesKazanDistricts(city) ? (
                <select value={district} onChange={(event) => setDistrict(event.target.value)}>
                  <option value="">Все районы</option>
                  {DISTRICTS.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              ) : (
                <input value={district} onChange={(event) => setDistrict(event.target.value)} placeholder="Район" maxLength={40} />
              )}
            </label>
            <label className="filter-field nanny-filter-extra">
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
            <label className="filter-field nanny-filter-extra">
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
            <label className="filter-field nanny-filter-extra">
              Ставка до, ₽
              <input
                value={maxRate}
                onChange={(event) => setMaxRate(event.target.value)}
                placeholder="Например 500"
                inputMode="numeric"
              />
            </label>
            </>
            )}
          </div>
          )}
          <div className={`nanny-split${compact && detailOpen ? ' is-detail' : ''}${compact && !detailOpen ? ' is-list' : ''}`}>
            <ul className="nanny-list">
              {filtered.map((nanny) => (
                <li key={nanny.id}>
                  <button
                    type="button"
                    className={selected?.id === nanny.id ? 'is-active' : ''}
                    onClick={() => {
                      setSelectedId(nanny.id);
                      setRequestSaved('');
                      if (compact) setDetailOpen(true);
                    }}
                  >
                    <strong>{nanny.name}</strong>
                    <VerifiedBadge checked={nanny.checked} demo={nanny.demo} />
                    <span>
                      {nanny.city}, {nanny.district} · {nanny.rate} ₽/час
                    </span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="nanny-empty">По этим условиям никого нет. Смягчите фильтр.</li>}
            </ul>
            {selected && (!compact || detailOpen) && (
              <div className="panel nanny-card">
                {compact && (
                  <button type="button" className="xp-btn nanny-back" onClick={() => setDetailOpen(false)}>
                    К списку
                  </button>
                )}
                <h2>{selected.name}</h2>
                <p className="panel-role">
                  {selected.district}, {selected.city}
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
                      ? 'Заявку увидит команда. Няне её передадут после проверки.'
                      : 'Няня не увидит заявку, пока вы сами не пришлёте текст в поддержку. Имя и контакт остаются в этом браузере.'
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
                <label className="field">
                  Город
                  <input value={requestCity} onChange={(event) => setRequestCity(event.target.value)} maxLength={80} />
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
                <SavedNote
                  text={requestSaved}
                  canCopy={requestSaved.includes('Контакт:') && !requestSaved.includes('Заявку отправили команде')}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

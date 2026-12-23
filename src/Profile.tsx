import { useEffect, useMemo, useState } from 'react';
import { track } from './analytics';
import { copyText } from './clipboard';
import {
  exportProfileJson,
  importProfileJson,
  loadProfile,
  migrateProfileToAccount,
  profileRoleLabel,
  saveProfileCard,
  type ProfileRole,
} from './profileStore';

const ROLES: ProfileRole[] = ['mama', 'nanny', 'therapist'];

function formatWhen(at: number) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function ProfilePanel() {
  const initial = useMemo(() => loadProfile(), []);
  const [snapshot, setSnapshot] = useState(initial);
  const [name, setName] = useState(initial.profile.name);
  const [role, setRole] = useState<ProfileRole>(initial.profile.role);
  const [city, setCity] = useState(initial.profile.city);
  const [contact, setContact] = useState(initial.profile.contact);
  const [status, setStatus] = useState('');

  const refresh = () => setSnapshot(loadProfile());

  useEffect(() => {
    const onChange = () => {
      const next = loadProfile();
      setSnapshot((current) => (current.updatedAt === next.updatedAt && current.profileId === next.profileId ? current : next));
    };
    window.addEventListener('mama-profile-changed', onChange);
    return () => window.removeEventListener('mama-profile-changed', onChange);
  }, []);

  const save = () => {
    setSnapshot(saveProfileCard({ name, role, city, contact }));
    track('save_profile');
    setStatus('Карточка сохранена в этом браузере.');
  };

  const download = () => {
    const blob = new Blob([exportProfileJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lichnyy-kabinet.json';
    link.click();
    URL.revokeObjectURL(url);
    setStatus('Файл истории скачан. Его можно открыть в другом браузере.');
  };

  const copyExport = async () => {
    const ok = await copyText(exportProfileJson());
    setStatus(ok ? 'История скопирована.' : 'Не получилось скопировать историю.');
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const raw = await file.text();
    if (!importProfileJson(raw)) {
      setStatus('Этот файл не похож на историю личного кабинета.');
      return;
    }
    const next = loadProfile();
    setSnapshot(next);
    setName(next.profile.name);
    setRole(next.profile.role);
    setCity(next.profile.city);
    setContact(next.profile.contact);
    setStatus('История загружена в этот браузер.');
  };

  const migration = migrateProfileToAccount(snapshot.profileId);

  return (
    <div className="panel profile-panel">
      <h2>Личный кабинет</h2>
      <p className="panel-lead">
        Здесь хранится ваша история: заявки, анкета, занятия, чат и блокнот. Регистрации пока нет, всё лежит в этом
        браузере. Позже эту историю можно будет перенести в аккаунт.
      </p>
      <div className="choice-row">
        {ROLES.map((item) => (
          <label key={item}>
            <input type="radio" name="profile-role" checked={role === item} onChange={() => setRole(item)} />
            {profileRoleLabel(item)}
          </label>
        ))}
      </div>
      <label className="field">
        Имя
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoComplete="name" />
      </label>
      <label className="field">
        Город
        <input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} />
      </label>
      <label className="field">
        Телефон или Telegram
        <input value={contact} onChange={(event) => setContact(event.target.value)} maxLength={80} />
      </label>
      <div className="dialog-actions">
        <button type="button" className="xp-btn is-primary" onClick={save}>
          Сохранить карточку
        </button>
        <button type="button" className="xp-btn" onClick={refresh}>
          Обновить историю
        </button>
      </div>
      <h3>История</h3>
      {snapshot.events.length === 0 ? (
        <p>Пока пусто. Заявки, занятия, чат и анкета появятся здесь.</p>
      ) : (
        <ul className="profile-history">
          {snapshot.events.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <time dateTime={new Date(item.at).toISOString()}>{formatWhen(item.at)}</time>
              <p>{item.detail}</p>
            </li>
          ))}
        </ul>
      )}
      <h3>Перенос</h3>
      <p>
        Сейчас история живёт только здесь. Файл можно сохранить и загрузить в другом браузере. Когда появятся аккаунты,
        этот же снимок уйдёт в перенос.
      </p>
      <div className="dialog-actions">
        <button type="button" className="xp-btn" onClick={download}>
          Скачать историю
        </button>
        <button type="button" className="xp-btn" onClick={() => void copyExport()}>
          Скопировать историю
        </button>
      </div>
      <label className="field">
        Загрузить историю
        <input
          type="file"
          accept="application/json,.json"
          onChange={(event) => void importFile(event.target.files?.[0])}
        />
      </label>
      {!migration.ok && <p className="status-line">Перенос в аккаунт ещё не включён. Снимок для него уже собирается.</p>}
      {status && <p className="status-line">{status}</p>}
    </div>
  );
}

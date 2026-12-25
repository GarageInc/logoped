import { useEffect, useMemo, useState } from 'react';
import {
  accountsConfigured,
  currentAccount,
  loadCloudCabinet,
  saveCloudCabinet,
  signInAccount,
  signOutAccount,
  signUpAccount,
} from './accountApi';
import { track } from './analytics';
import { copyText } from './clipboard';
import { readDraft, rememberName, rememberedCity, rememberedContact, rememberedName, useDraft, writeDraft } from './drafts';
import {
  exportProfileJson,
  importProfileJson,
  loadProfile,
  mergeAccountSnapshot,
  migrateProfileToAccount,
  profileRoleLabel,
  isProfileRole,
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
  const [name, setNameState] = useState(() => rememberedName() || initial.profile.name);
  const [role, setRoleState] = useState<ProfileRole>(() => {
    const saved = readDraft('profileRole', initial.profile.role);
    return isProfileRole(saved) ? saved : initial.profile.role;
  });
  const [city, setCityState] = useState(() => rememberedCity(initial.profile.city));
  const [contact, setContactState] = useState(() => rememberedContact() || initial.profile.contact);
  const [status, setStatus] = useState('');
  const [email, setEmail] = useDraft('accountEmail', '');
  const [password, setPassword] = useState('');
  const setName = (value: string) => {
    setNameState(value);
    rememberName(value);
  };
  const setRole = (value: ProfileRole) => {
    setRoleState(value);
    writeDraft('profileRole', value);
  };
  const setCity = (value: string) => {
    setCityState(value);
    writeDraft('city', value);
  };
  const setContact = (value: string) => {
    setContactState(value);
    writeDraft('contact', value);
  };
  const [accountEmail, setAccountEmail] = useState('');
  const [more, setMore] = useState(false);

  const refresh = () => {
    const next = loadProfile();
    setSnapshot(next);
    setNameState(next.profile.name);
    setRoleState(next.profile.role);
    setCityState(next.profile.city);
    setContactState(next.profile.contact);
  };

  const syncCloud = async (accountId: string) => {
    const migration = migrateProfileToAccount(accountId);
    if (!migration.ok) return;
    const remote = await loadCloudCabinet();
    const merged = mergeAccountSnapshot(remote);
    await saveCloudCabinet(merged);
    refresh();
  };

  useEffect(() => {
    const onChange = () => {
      const next = loadProfile();
      setSnapshot((current) => (current.updatedAt === next.updatedAt && current.profileId === next.profileId ? current : next));
    };
    window.addEventListener('mama-profile-changed', onChange);
    return () => window.removeEventListener('mama-profile-changed', onChange);
  }, []);

  useEffect(() => {
    if (!accountsConfigured()) return;
    void currentAccount().then(async (account) => {
      if (!account) return;
      setAccountEmail(account.email);
      await syncCloud(account.id);
    });
  }, []);

  const save = async () => {
    const next = saveProfileCard({ name, role, city, contact });
    setSnapshot(next);
    track('save_profile');
    const account = await currentAccount();
    if (account) {
      const saved = await saveCloudCabinet(next);
      setStatus(saved ? 'Карточка сохранена в аккаунте.' : 'Карточка сохранена в этом браузере. В аккаунт сейчас не записалась.');
      return;
    }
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
    refresh();
    const account = await currentAccount();
    if (account) await saveCloudCabinet(loadProfile());
    setStatus('История загружена в этот браузер.');
  };

  const enterAccount = async (mode: 'in' | 'up') => {
    const result = mode === 'up' ? await signUpAccount(email, password) : await signInAccount(email, password);
    if (!result.ok) {
      setStatus(result.reason === 'no-backend' ? 'Аккаунт сейчас недоступен. История остаётся в этом браузере.' : 'Не получилось войти. Проверьте почту и пароль.');
      return;
    }
    if ('needsConfirm' in result && result.needsConfirm) {
      setStatus('Проверьте почту и подтвердите аккаунт. Потом войдите здесь же.');
      return;
    }
    const account = await currentAccount();
    if (!account) {
      setStatus('Не получилось открыть аккаунт.');
      return;
    }
    setAccountEmail(account.email);
    setPassword('');
    await syncCloud(account.id);
    setStatus('Вы вошли. История из этого браузера перенесена в аккаунт.');
  };

  const leaveAccount = async () => {
    await signOutAccount();
    setAccountEmail('');
    setStatus('Вы вышли. История остаётся в этом браузере.');
  };

  return (
    <div className="panel profile-panel">
      <h2>Личный кабинет</h2>
      <p className="panel-lead">
        Здесь хранится ваша история: заявки, анкета, занятия, чат и блокнот. Без входа всё лежит в этом браузере. Если
        войти, ту же историю можно открыть в другом браузере.
      </p>
      {accountsConfigured() && (
        <div className="profile-account">
          <h3>Аккаунт</h3>
          {accountEmail ? (
            <>
              <p>Вы вошли как {accountEmail}.</p>
              <button type="button" className="xp-btn" onClick={() => void leaveAccount()}>
                Выйти
              </button>
            </>
          ) : (
            <>
              <label className="field">
                Почта
                <input value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
              </label>
              <label className="field">
                Пароль
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                />
              </label>
              <div className="dialog-actions">
                <button type="button" className="xp-btn is-primary" onClick={() => void enterAccount('in')}>
                  Войти
                </button>
                <button type="button" className="xp-btn" onClick={() => void enterAccount('up')}>
                  Создать аккаунт
                </button>
              </div>
              <p>Для аккаунта нужны только почта и пароль. Имя, город и контакт можно дописать ниже.</p>
            </>
          )}
        </div>
      )}
      <label className="field">
        Имя
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoComplete="name" />
      </label>
      {more && (
        <>
          <div className="choice-row">
            {ROLES.map((item) => (
              <label key={item}>
                <input type="radio" name="profile-role" checked={role === item} onChange={() => setRole(item)} />
                {profileRoleLabel(item)}
              </label>
            ))}
          </div>
          <label className="field">
            Город
            <input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} />
          </label>
          <label className="field">
            Телефон или Telegram
            <input value={contact} onChange={(event) => setContact(event.target.value)} maxLength={80} />
          </label>
        </>
      )}
      <div className="dialog-actions">
        <button type="button" className="xp-btn more-toggle" onClick={() => setMore((value) => !value)}>
          {more ? 'Скрыть остальное' : 'Остальное можно заполнить позже'}
        </button>
        <button type="button" className="xp-btn is-primary" onClick={() => void save()}>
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
      <p>Файл можно сохранить и загрузить в другом браузере. Если войти в аккаунт, история уйдёт туда же.</p>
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
      {status && <p className="status-line">{status}</p>}
    </div>
  );
}

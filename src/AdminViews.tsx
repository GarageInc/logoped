import type { FormEvent, ReactNode } from 'react';
import type {
  AdminBooking,
  AdminChatMessage,
  AdminChatRoom,
  AdminEvent,
  AdminNanny,
  AdminOverview,
  AdminRequest,
  AdminStaff,
  AdminVisitor,
} from './adminApi';
import { agesLabel, eventLabel, kindLabel, requestStatusLabel, roomTitle, scheduleLabel, visitorTitle, whenLabel } from './adminLabels';
import { useDraft } from './drafts';
import { staffRoleLabel } from './staff';
import { VerifiedBadge } from './VerifiedBadge';

export type AdminTab = 'overview' | 'requests' | 'bookings' | 'nannies' | 'staff' | 'chats' | 'visitors' | 'activity';

const TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'overview', label: 'Сводка' },
  { id: 'requests', label: 'Заявки няням' },
  { id: 'bookings', label: 'Записи к логопеду' },
  { id: 'nannies', label: 'Анкеты нянь' },
  { id: 'staff', label: 'Персонал' },
  { id: 'chats', label: 'Переписка' },
  { id: 'visitors', label: 'Посетители' },
  { id: 'activity', label: 'Что делали на сайте' },
];

function Card({ children }: { children: ReactNode }) {
  return <article className="admin-item">{children}</article>;
}

export function AdminLogin({
  email,
  password,
  status,
  busy,
  onEmail,
  onPassword,
  onSubmit,
}: {
  email: string;
  password: string;
  status: string;
  busy: boolean;
  onEmail: (value: string) => void;
  onPassword: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <div className="admin-card">
      <p className="admin-kicker">Мамин кабинет</p>
      <h1>Вход для команды</h1>
      <p>Здесь заявки, анкеты и то, как люди пользуются сайтом. На рабочем столе мамы этой страницы нет.</p>
      <form onSubmit={onSubmit}>
        <label className="field">
          Почта
          <input
            type="email"
            value={email}
            onChange={(event) => onEmail(event.target.value)}
            autoComplete="username"
            maxLength={120}
          />
        </label>
        <label className="field">
          Пароль
          <input
            type="password"
            value={password}
            onChange={(event) => onPassword(event.target.value)}
            autoComplete="current-password"
            maxLength={120}
          />
        </label>
        <button type="submit" className="xp-btn is-primary" disabled={busy}>
          Войти
        </button>
      </form>
      {status && <p className="status-line">{status}</p>}
    </div>
  );
}

export function AdminShell({
  email,
  tab,
  onTab,
  onSignOut,
  children,
}: {
  email: string;
  tab: AdminTab;
  onTab: (tab: AdminTab) => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  return (
    <div className="admin-shell">
      <header className="admin-head">
        <div>
          <p className="admin-kicker">Мамин кабинет</p>
          <h1>Кабинет команды</h1>
          <p>Вы вошли как {email}</p>
        </div>
        <button type="button" className="xp-btn" onClick={onSignOut}>
          Выйти
        </button>
      </header>
      <nav className="admin-tabs" aria-label="Разделы админки">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'is-active' : ''}
            onClick={() => onTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {children}
    </div>
  );
}

export function AdminOverview({
  overview,
  onOpen,
}: {
  overview: AdminOverview;
  onOpen: (tab: AdminTab) => void;
}) {
  const tasks = [
    overview.nanniesWaiting > 0 ? `Проверьте анкеты нянь: ${overview.nanniesWaiting}` : '',
    overview.nannyRequests > 0 ? `Свяжитесь с мамами по заявкам няням: ${overview.nannyRequests}` : '',
    overview.bookings > 0 ? `Свяжитесь по записям к логопеду: ${overview.bookings}` : '',
  ].filter(Boolean);

  return (
    <div>
      <p className="admin-lead">Сначала видно, что требует внимания. Потом можно открыть нужный список.</p>
      {tasks.length > 0 ? (
        <ul className="admin-tasks">
          {tasks.map((task) => (
            <li key={task}>{task}</li>
          ))}
        </ul>
      ) : (
        <p>Срочных дел сейчас нет. Ниже общая картина по сайту.</p>
      )}
      <div className="admin-stats">
        <button type="button" onClick={() => onOpen('nannies')}>
          <strong>{overview.nanniesWaiting}</strong>
          <span>Анкет ждут проверки</span>
        </button>
        <button type="button" onClick={() => onOpen('nannies')}>
          <strong>{overview.nanniesChecked}</strong>
          <span>Нянь уже в поиске</span>
        </button>
        <button type="button" onClick={() => onOpen('requests')}>
          <strong>{overview.nannyRequests}</strong>
          <span>Заявок няням</span>
        </button>
        <button type="button" onClick={() => onOpen('bookings')}>
          <strong>{overview.bookings}</strong>
          <span>Записей к логопеду</span>
        </button>
        <button type="button" onClick={() => onOpen('chats')}>
          <strong>{overview.chatRooms}</strong>
          <span>Переписок</span>
        </button>
        <button type="button" onClick={() => onOpen('visitors')}>
          <strong>{overview.visitors}</strong>
          <span>Посетителей</span>
        </button>
        <button type="button" onClick={() => onOpen('activity')}>
          <strong>{overview.visitorsNew}</strong>
          <span>Первых заходов</span>
        </button>
        <button type="button" onClick={() => onOpen('activity')}>
          <strong>{overview.visitorsReturn}</strong>
          <span>Повторных заходов</span>
        </button>
        <button type="button" onClick={() => onOpen('activity')}>
          <strong>{overview.callJoins}</strong>
          <span>Входов на занятие</span>
        </button>
        <button type="button" onClick={() => onOpen('activity')}>
          <strong>{overview.callDrops}</strong>
          <span>Обрывов связи</span>
        </button>
      </div>
    </div>
  );
}

export function AdminRequests({ rows }: { rows: AdminRequest[] }) {
  if (rows.length === 0) return <p>Заявок няням пока нет.</p>;
  return (
    <div className="admin-list">
      {rows.map((row) => (
        <Card key={row.id}>
          <p className="admin-kicker">{whenLabel(row.createdAt)}</p>
          <h2>{row.momName}</h2>
          <p>
            Связаться: <strong>{row.contact}</strong>
          </p>
          <p>
            Город: {row.city}, {row.district}
          </p>
          <p>Просила: {row.nannyName}</p>
          <p>Статус: {requestStatusLabel(row.status)}</p>
          {row.note && <p>Когда нужна помощь: {row.note}</p>}
        </Card>
      ))}
    </div>
  );
}

export function AdminBookings({ rows }: { rows: AdminBooking[] }) {
  if (rows.length === 0) return <p>Записей к логопеду пока нет.</p>;
  return (
    <div className="admin-list">
      {rows.map((row) => (
        <Card key={row.id}>
          <p className="admin-kicker">{whenLabel(row.createdAt)}</p>
          <h2>{row.name}</h2>
          <p>
            Связаться: <strong>{row.contact}</strong>
          </p>
          <p>Город: {row.city}</p>
          {row.whenText && <p>Когда удобно: {row.whenText}</p>}
          {row.note && <p>Что беспокоит: {row.note}</p>}
        </Card>
      ))}
    </div>
  );
}

export function AdminNannies({
  rows,
  onToggle,
}: {
  rows: AdminNanny[];
  onToggle: (id: string, checked: boolean) => void;
}) {
  if (rows.length === 0) return <p>Анкет нянь пока нет.</p>;
  return (
    <div className="admin-list">
      {rows.map((row) => (
        <Card key={row.id}>
          <p className="admin-kicker">{row.checked ? 'Уже в поиске' : 'Ждёт проверки'}</p>
          <h2>{row.name}</h2>
          <p>{kindLabel(row.kind)}{row.available ? '' : ' · сейчас не берёт заявки'}</p>
          <VerifiedBadge checked={row.checked} />
          <p>
            Связаться: <strong>{row.contact || 'контакт не указан'}</strong>
          </p>
          {row.bindCode ? <p>Код для бота: {row.bindCode}</p> : null}
          <p>
            {row.city}, {row.district} · {row.rate} ₽/час
          </p>
          {row.ages.length > 0 && <p>Возраст детей: {agesLabel(row.ages)}</p>}
          {row.schedule.length > 0 && <p>График: {scheduleLabel(row.schedule)}</p>}
          <p>{row.about}</p>
          <button type="button" className="xp-btn" onClick={() => onToggle(row.id, !row.checked)}>
            {row.checked ? 'Снять бейдж и убрать из поиска' : 'Поставить бейдж и показать в поиске'}
          </button>
        </Card>
      ))}
    </div>
  );
}

export function AdminStaffPanel({
  rows,
  onSave,
  onToggle,
}: {
  rows: AdminStaff[];
  onSave: (input: { name: string; role: 'therapist' | 'staff'; city: string; about: string; contact: string }) => void;
  onToggle: (id: string, verified: boolean) => void;
}) {
  const [name, setName] = useDraft('adminStaffName', '');
  const [role, setRole] = useDraft<'therapist' | 'staff'>('adminStaffRole', 'therapist');
  const [city, setCity] = useDraft('adminStaffCity', '');
  const [contact, setContact] = useDraft('adminStaffContact', '');
  const [about, setAbout] = useDraft('adminStaffAbout', '');
  return (
    <div>
      <form
        className="admin-staff-form"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = name.trim();
          const nextRole = role === 'staff' ? 'staff' : 'therapist';
          if (!trimmed) return;
          onSave({
            name: trimmed,
            role: nextRole,
            city: city.trim(),
            about: about.trim(),
            contact: contact.trim(),
          });
          setName('');
          setRole('therapist');
          setCity('');
          setContact('');
          setAbout('');
        }}
      >
        <h2>Добавить человека</h2>
        <label className="field">
          Имя
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
        </label>
        <label className="field">
          Роль
          <select value={role} onChange={(event) => setRole(event.target.value === 'staff' ? 'staff' : 'therapist')}>
            <option value="therapist">Логопед</option>
            <option value="staff">Сотрудник</option>
          </select>
        </label>
        <label className="field">
          Город
          <input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} />
        </label>
        <label className="field">
          Контакт
          <input value={contact} onChange={(event) => setContact(event.target.value)} maxLength={80} />
        </label>
        <label className="field">
          О человеке
          <textarea value={about} onChange={(event) => setAbout(event.target.value)} maxLength={2000} />
        </label>
        <button type="submit" className="xp-btn is-primary">
          Сохранить карточку
        </button>
      </form>
      {rows.length === 0 ? (
        <p>Карточек персонала пока нет.</p>
      ) : (
        <div className="admin-list">
          {rows.map((row) => (
            <Card key={row.id}>
              <p className="admin-kicker">{row.verified ? 'Бейдж стоит' : 'Бейджа пока нет'}</p>
              <h2>{row.name}</h2>
              <VerifiedBadge checked={row.verified} feminine={row.role !== 'therapist'} />
              <p>{staffRoleLabel(row.role)}</p>
              {row.city && <p>Город: {row.city}</p>}
              <p>
                Связаться: <strong>{row.contact || 'контакт не указан'}</strong>
              </p>
              {row.about && <p>{row.about}</p>}
              <button type="button" className="xp-btn" onClick={() => onToggle(row.id, !row.verified)}>
                {row.verified ? 'Снять бейдж проверки' : 'Поставить бейдж проверки'}
              </button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminChats({
  rooms,
  room,
  messages,
  onOpen,
}: {
  rooms: AdminChatRoom[];
  room: string;
  messages: AdminChatMessage[];
  onOpen: (room: string) => void;
}) {
  return (
    <div className="admin-split">
      <ul className="admin-rooms">
        {rooms.length === 0 && <li>Переписок пока нет.</li>}
        {rooms.map((item) => (
          <li key={item.room}>
            <button type="button" className={room === item.room ? 'is-active' : ''} onClick={() => onOpen(item.room)}>
              <strong>{roomTitle(item.room)}</strong>
              <span>
                {item.messages} сообщ., {whenLabel(item.lastAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div>
        {!room && <p>Выберите переписку слева.</p>}
        {room && <p className="admin-kicker">{roomTitle(room)}</p>}
        {room && messages.length === 0 && <p>В этой переписке пока нет сообщений.</p>}
        {messages.map((item) => (
          <article key={item.id} className="admin-message">
            <strong>{item.name}</strong>
            <p>{item.text}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

export function AdminVisitors({ rows }: { rows: AdminVisitor[] }) {
  if (rows.length === 0) return <p>Посетителей пока нет.</p>;
  return (
    <div className="admin-list">
      {rows.map((row) => (
        <Card key={row.visitorKey}>
          <h2>{visitorTitle(row.visits)}</h2>
          <p>Первый заход: {whenLabel(row.firstSeen)}</p>
          <p>Последний заход: {whenLabel(row.lastSeen)}</p>
          <p>
            Заходов: {row.visits}. Действий на сайте: {row.events}.
          </p>
        </Card>
      ))}
    </div>
  );
}

export function AdminActivity({ rows }: { rows: AdminEvent[] }) {
  if (rows.length === 0) return <p>Действий на сайте пока нет.</p>;
  return (
    <div className="admin-list">
      {rows.map((row, index) => (
        <Card key={`${row.createdAt}-${index}`}>
          <p className="admin-kicker">{whenLabel(row.createdAt)}</p>
          <h2>{eventLabel(row.event)}</h2>
        </Card>
      ))}
    </div>
  );
}

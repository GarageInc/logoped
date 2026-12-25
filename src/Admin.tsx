import { useEffect, useState, type FormEvent } from 'react';
import {
  adminConfigured,
  adminListBookings,
  adminListChatMessages,
  adminListChatRooms,
  adminListEvents,
  adminListNannies,
  adminListRequests,
  adminListStaff,
  adminListVisitors,
  adminOverview,
  adminSaveStaff,
  adminSetNannyChecked,
  adminSetStaffVerified,
  adminSignIn,
  adminSignOut,
  adminWhoami,
  type AdminBooking,
  type AdminChatMessage,
  type AdminChatRoom,
  type AdminEvent,
  type AdminNanny,
  type AdminOverview as AdminOverviewData,
  type AdminRequest,
  type AdminStaff,
  type AdminVisitor,
} from './adminApi';
import { makeStaffId } from './backend';
import { useDraft } from './drafts';
import { pushScreenSnap, readScreenSnap, replaceScreenSnap, startScreenHistory, subscribeScreenSnap } from './screenHistory';
import {
  AdminActivity,
  AdminBookings,
  AdminChats,
  AdminLogin,
  AdminNannies,
  AdminOverview,
  AdminRequests,
  AdminShell,
  AdminStaffPanel,
  AdminVisitors,
  type AdminTab,
} from './AdminViews';

const EMPTY_OVERVIEW: AdminOverviewData = {
  nannyRequests: 0,
  bookings: 0,
  nanniesWaiting: 0,
  nanniesChecked: 0,
  chatRooms: 0,
  visitors: 0,
  visitorsNew: 0,
  visitorsReturn: 0,
  callJoins: 0,
  callDrops: 0,
};

export default function AdminApp() {
  const [email, setEmail] = useDraft('adminEmail', '');
  const [password, setPassword] = useState('');
  const [sessionEmail, setSessionEmail] = useState('');
  const [status, setStatus] = useState(adminConfigured() ? '' : 'Админка работает только когда задано облако.');
  const [busy, setBusy] = useState(false);
  const [tab, setTabState] = useState<AdminTab>(() => {
    const saved = readScreenSnap().adminTab;
    return saved === 'requests' ||
      saved === 'bookings' ||
      saved === 'nannies' ||
      saved === 'staff' ||
      saved === 'chats' ||
      saved === 'visitors' ||
      saved === 'activity'
      ? saved
      : 'overview';
  });
  const setTab = (next: AdminTab) => {
    setTabState(next);
    pushScreenSnap({ adminTab: next });
  };
  const [overview, setOverview] = useState<AdminOverviewData>(EMPTY_OVERVIEW);
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [nannies, setNannies] = useState<AdminNanny[]>([]);
  const [staff, setStaff] = useState<AdminStaff[]>([]);
  const [rooms, setRooms] = useState<AdminChatRoom[]>([]);
  const [room, setRoom] = useState('');
  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [visitors, setVisitors] = useState<AdminVisitor[]>([]);
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => startScreenHistory(), []);

  useEffect(() => {
    replaceScreenSnap({ adminTab: tab });
  }, []);

  useEffect(() => {
    return subscribeScreenSnap((snap) => {
      const next = snap.adminTab;
      if (
        next === 'overview' ||
        next === 'requests' ||
        next === 'bookings' ||
        next === 'nannies' ||
        next === 'staff' ||
        next === 'chats' ||
        next === 'visitors' ||
        next === 'activity'
      ) {
        setTabState(next);
      }
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if ((readScreenSnap().adminTab ?? 'overview') === 'overview') return;
      event.preventDefault();
      window.history.back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadAll = async () => {
    setLoading(true);
    const [nextOverview, nextRequests, nextBookings, nextNannies, nextStaff, nextRooms, nextVisitors, nextEvents] = await Promise.all([
      adminOverview(),
      adminListRequests(),
      adminListBookings(),
      adminListNannies(),
      adminListStaff(),
      adminListChatRooms(),
      adminListVisitors(),
      adminListEvents(),
    ]);
    setOverview(nextOverview ?? EMPTY_OVERVIEW);
    setRequests(nextRequests ?? []);
    setBookings(nextBookings ?? []);
    setNannies(nextNannies ?? []);
    setStaff(nextStaff ?? []);
    setRooms(nextRooms ?? []);
    setVisitors(nextVisitors ?? []);
    setEvents(nextEvents ?? []);
    setLoading(false);
  };

  useEffect(() => {
    document.title = 'Админка: Мамин кабинет';
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement('meta');
      robots.setAttribute('name', 'robots');
      document.head.appendChild(robots);
    }
    robots.setAttribute('content', 'noindex, nofollow');
  }, []);

  useEffect(() => {
    let alive = true;
    void adminWhoami().then((current) => {
      if (!alive || !current) return;
      setSessionEmail(current);
      void loadAll();
    });
    return () => {
      alive = false;
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setStatus('Напишите почту и пароль.');
      return;
    }
    setBusy(true);
    const result = await adminSignIn(email, password);
    setBusy(false);
    setPassword('');
    if (!result.ok) {
      setStatus(
        result.reason === 'offline'
          ? 'Админка работает только когда задано облако.'
          : result.reason === 'denied'
            ? 'Этот вход не для админки.'
            : 'Неверная почта или пароль.',
      );
      return;
    }
    setStatus('');
    setSessionEmail(result.email);
    setTab('overview');
    await loadAll();
  };

  const signOut = async () => {
    await adminSignOut();
    setSessionEmail('');
    setOverview(EMPTY_OVERVIEW);
    setRequests([]);
    setBookings([]);
    setNannies([]);
    setStaff([]);
    setRooms([]);
    setMessages([]);
    setVisitors([]);
    setEvents([]);
    setRoom('');
  };

  const openRoom = async (next: string) => {
    setRoom(next);
    setMessages((await adminListChatMessages(next)) ?? []);
  };

  const toggleNanny = async (id: string, checked: boolean) => {
    const ok = await adminSetNannyChecked(id, checked);
    if (!ok) {
      setStatus('Не получилось обновить анкету.');
      return;
    }
    await loadAll();
  };

  const saveStaff = async (input: {
    name: string;
    role: 'therapist' | 'staff';
    city: string;
    about: string;
    contact: string;
  }) => {
    const ok = await adminSaveStaff({ id: makeStaffId(), ...input });
    if (!ok) {
      setStatus('Не получилось сохранить карточку персонала.');
      return;
    }
    setStatus('Карточка персонала сохранена. Бейдж можно поставить отдельно.');
    await loadAll();
  };

  const toggleStaff = async (id: string, verified: boolean) => {
    const ok = await adminSetStaffVerified(id, verified);
    if (!ok) {
      setStatus('Не получилось обновить бейдж.');
      return;
    }
    await loadAll();
  };

  if (!sessionEmail) {
    return (
      <div className="admin-page">
        <AdminLogin
          email={email}
          password={password}
          status={status}
          busy={busy}
          onEmail={setEmail}
          onPassword={setPassword}
          onSubmit={(event) => void submit(event)}
        />
      </div>
    );
  }

  return (
    <div className="admin-page">
      <AdminShell email={sessionEmail} tab={tab} onTab={setTab} onSignOut={() => void signOut()}>
        {status && <p className="status-line">{status}</p>}
        {loading && <p>Загружаем...</p>}
        {!loading && tab === 'overview' && <AdminOverview overview={overview} onOpen={setTab} />}
        {!loading && tab === 'requests' && <AdminRequests rows={requests} />}
        {!loading && tab === 'bookings' && <AdminBookings rows={bookings} />}
        {!loading && tab === 'nannies' && <AdminNannies rows={nannies} onToggle={(id, checked) => void toggleNanny(id, checked)} />}
        {!loading && tab === 'staff' && (
          <AdminStaffPanel rows={staff} onSave={(input) => void saveStaff(input)} onToggle={(id, verified) => void toggleStaff(id, verified)} />
        )}
        {!loading && tab === 'chats' && <AdminChats rooms={rooms} room={room} messages={messages} onOpen={(next) => void openRoom(next)} />}
        {!loading && tab === 'visitors' && <AdminVisitors rows={visitors} />}
        {!loading && tab === 'activity' && <AdminActivity rows={events} />}
      </AdminShell>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import {
  adminConfigured,
  adminListBookings,
  adminListChatMessages,
  adminListChatRooms,
  adminListEvents,
  adminListNannies,
  adminListRequests,
  adminListVisitors,
  adminOverview,
  adminSetNannyChecked,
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
  type AdminVisitor,
} from './adminApi';
import {
  AdminActivity,
  AdminBookings,
  AdminChats,
  AdminLogin,
  AdminNannies,
  AdminOverview,
  AdminRequests,
  AdminShell,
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sessionEmail, setSessionEmail] = useState('');
  const [status, setStatus] = useState(adminConfigured() ? '' : 'Админка работает только когда задано облако.');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewData>(EMPTY_OVERVIEW);
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [nannies, setNannies] = useState<AdminNanny[]>([]);
  const [rooms, setRooms] = useState<AdminChatRoom[]>([]);
  const [room, setRoom] = useState('');
  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [visitors, setVisitors] = useState<AdminVisitor[]>([]);
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [loading, setLoading] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    const [nextOverview, nextRequests, nextBookings, nextNannies, nextRooms, nextVisitors, nextEvents] = await Promise.all([
      adminOverview(),
      adminListRequests(),
      adminListBookings(),
      adminListNannies(),
      adminListChatRooms(),
      adminListVisitors(),
      adminListEvents(),
    ]);
    setOverview(nextOverview ?? EMPTY_OVERVIEW);
    setRequests(nextRequests ?? []);
    setBookings(nextBookings ?? []);
    setNannies(nextNannies ?? []);
    setRooms(nextRooms ?? []);
    setVisitors(nextVisitors ?? []);
    setEvents(nextEvents ?? []);
    setLoading(false);
  };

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
        {!loading && tab === 'chats' && <AdminChats rooms={rooms} room={room} messages={messages} onOpen={(next) => void openRoom(next)} />}
        {!loading && tab === 'visitors' && <AdminVisitors rows={visitors} />}
        {!loading && tab === 'activity' && <AdminActivity rows={events} />}
      </AdminShell>
    </div>
  );
}

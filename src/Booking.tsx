import { useState } from 'react';
import { track } from './analytics';
import { backendConfigured, submitBooking } from './backend';
import { copyText } from './clipboard';
import { rememberName, rememberedCity, rememberedContact, rememberedName, useDraft, writeDraft } from './drafts';
import { LocalOnlyNote } from './LocalOnlyNote';
import { DEFAULT_CITY } from './nannies';
import { rememberHistory } from './profileStore';
import { readLocal, writeLocal } from './storage';

const BOOKING_KEY = 'logoped-booking';

export function BookingPanel() {
  const shared = backendConfigured();
  const [name, setNameState] = useState(() => rememberedName());
  const [contact, setContactState] = useState(() => rememberedContact());
  const [city, setCityState] = useState(() => rememberedCity(DEFAULT_CITY));
  const [when, setWhen] = useDraft('bookingWhen', '');
  const [note, setNote] = useDraft('bookingNote', '');
  const [saved, setSaved] = useState(() => readLocal(BOOKING_KEY) ?? '');
  const [more, setMore] = useState(false);
  const setName = (value: string) => {
    setNameState(value);
    rememberName(value);
  };
  const setContact = (value: string) => {
    setContactState(value);
    writeDraft('contact', value);
  };
  const setCity = (value: string) => {
    setCityState(value);
    writeDraft('city', value);
  };
  const canCopy = saved.includes('Контакт:') && !saved.includes('Заявку отправили команде');

  const submit = async () => {
    const cityName = city.trim() || DEFAULT_CITY;
    if (!name.trim() || !contact.trim()) {
      setSaved('Укажите имя и как с вами связаться.');
      return;
    }
    const text = [
      `Заявка: ${name.trim()}`,
      `Город: ${cityName}`,
      `Контакт: ${contact.trim()}`,
      when.trim() ? `Когда удобно: ${when.trim()}` : '',
      note.trim(),
    ]
      .filter(Boolean)
      .join('\n');
    const localOk = writeLocal(BOOKING_KEY, text);
    rememberHistory({ kind: 'booking', title: 'Запись к логопеду', detail: text, ref: 'booking' });
    if (shared) {
      const sent = await submitBooking({
        name: name.trim(),
        contact: contact.trim(),
        when: when.trim(),
        note: note.trim(),
        city: cityName,
      });
      if (sent) {
        track('submit_booking');
        setSaved(`${text}\n\nЗаявку отправили команде.`);
        return;
      }
    }
    if (!localOk) {
      setSaved('Не получилось сохранить заявку. Скопируйте текст и пришлите в поддержку.');
      return;
    }
    track('submit_booking');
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
        <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={80} />
      </label>
      <label className="field">
        Телефон или Telegram
        <input value={contact} onChange={(event) => setContact(event.target.value)} autoComplete="tel" maxLength={80} />
      </label>
      {more && (
        <>
          <label className="field">
            Город
            <input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} />
          </label>
          <label className="field">
            Когда удобно
            <input value={when} onChange={(event) => setWhen(event.target.value)} placeholder="Будни после 17:00" />
          </label>
          <label className="field">
            Что беспокоит
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={4} />
          </label>
        </>
      )}
      <div className="dialog-actions">
        <button type="button" className="xp-btn more-toggle" onClick={() => setMore((value) => !value)}>
          {more ? 'Скрыть остальное' : 'Остальное можно заполнить позже'}
        </button>
        <button type="button" className="xp-btn is-primary" onClick={() => void submit()}>
          {shared ? 'Отправить заявку' : 'Сохранить заявку'}
        </button>
        {canCopy && (
          <button type="button" className="xp-btn" onClick={() => void copyText(saved)}>
            Скопировать текст
          </button>
        )}
      </div>
      {saved && <pre className="saved-note">{saved}</pre>}
    </div>
  );
}

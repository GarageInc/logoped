import { useEffect, useState } from 'react';
import { LocalOnlyNote } from './LocalOnlyNote';
import { readLocal, writeLocal } from './storage';

const NOTES_KEY = 'logoped-notes';

export function NotesPanel() {
  const [note, setNote] = useState(() => readLocal(NOTES_KEY) ?? 'Домашнее задание:\n');
  useEffect(() => {
    writeLocal(NOTES_KEY, note);
  }, [note]);
  return (
    <div className="notes-panel">
      <LocalOnlyNote local extra="Блокнот остаётся в этом браузере." />
      <textarea value={note} onChange={(event) => setNote(event.target.value)} aria-label="Домашнее задание" />
    </div>
  );
}

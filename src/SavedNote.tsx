import { copyText } from './clipboard';

export function SavedNote({
  text,
  canCopy,
  copyLabel = 'Скопировать текст',
}: {
  text: string;
  canCopy: boolean;
  copyLabel?: string;
}) {
  if (!text) return null;
  return (
    <>
      <pre className="saved-note">{text}</pre>
      {canCopy && (
        <button type="button" className="xp-btn" onClick={() => void copyText(text)}>
          {copyLabel}
        </button>
      )}
    </>
  );
}

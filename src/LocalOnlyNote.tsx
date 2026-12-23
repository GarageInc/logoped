import { backendConfigured } from './backend';

export function LocalOnlyNote({ extra, local }: { extra?: string; local?: boolean }) {
  const shared = backendConfigured() && !local;
  return (
    <p className="local-only-note">
      {shared
        ? 'Личных кабинетов пока нет.'
        : 'Данные сохраняются только в этом браузере. Личных кабинетов пока нет.'}
      {extra ? ` ${extra}` : ''}
    </p>
  );
}

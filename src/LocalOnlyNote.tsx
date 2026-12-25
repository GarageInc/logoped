import { backendConfigured } from './backend';

export function LocalOnlyNote({ extra, local }: { extra?: string; local?: boolean }) {
  const shared = backendConfigured() && !local;
  return (
    <p className="local-only-note">
      {shared
        ? 'Личный кабинет хранит вашу историю в этом браузере. Войти можно в программе Моё.'
        : 'Данные сохраняются только в этом браузере.'}
      {extra ? ` ${extra}` : ''}
    </p>
  );
}

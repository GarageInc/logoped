import { backendConfigured } from './backend';

export function LocalOnlyNote({ extra, local }: { extra?: string; local?: boolean }) {
  const shared = backendConfigured() && !local;
  return (
    <p className="local-only-note">
      {shared
        ? 'Регистрации пока нет. Личный кабинет хранит вашу историю в этом браузере.'
        : 'Данные сохраняются только в этом браузере. Регистрации пока нет.'}
      {extra ? ` ${extra}` : ''}
    </p>
  );
}

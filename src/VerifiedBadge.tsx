export function VerifiedBadge({
  checked,
  demo = false,
  feminine = true,
}: {
  checked: boolean;
  demo?: boolean;
  feminine?: boolean;
}) {
  if (demo) return <span className="verify-badge is-demo">пример анкеты</span>;
  if (!checked) return null;
  return <span className="verify-badge">{feminine ? 'Проверена' : 'Проверен'}</span>;
}

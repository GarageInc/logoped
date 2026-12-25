const LESSON_TITLE = 'Приглашение на занятие с логопедом';
const LESSON_DESCRIPTION =
  'Откройте ссылку, напишите имя и проверьте камеру. Занятие идёт в Мамином кабинете.';

const CHAT_TITLE = 'Приглашение в чат Маминого кабинета';
const CHAT_DESCRIPTION = 'Откройте ссылку и напишите сообщение. История чата сохраняется у сервиса.';

const ADMIN_TITLE = 'Админка: Мамин кабинет';

function setTitle(html, title) {
  return html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
}

function setMeta(html, attr, key, value) {
  const pattern = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*/?>`);
  if (pattern.test(html)) {
    return html.replace(pattern, `<meta ${attr}="${key}" content="${value}" />`);
  }
  return html.replace('</head>', `    <meta ${attr}="${key}" content="${value}" />\n  </head>`);
}

function dropCanonical(html) {
  return html.replace(/\s*<link rel="canonical" href="[^"]*"\s*\/>/, '');
}

export function shareKind(url) {
  const adminPath = url.pathname.replace(/\/+$/, '') || '/';
  if (adminPath === '/admin' || adminPath.startsWith('/admin/') || url.searchParams.get('admin') === '1') {
    return 'admin';
  }
  if ((url.searchParams.get('room') ?? '').trim()) return 'lesson';
  if ((url.searchParams.get('chat') ?? '').trim()) return 'chat';
  return 'home';
}

export function rewriteShareHtml(html, kind) {
  if (kind === 'home') return html;

  if (kind === 'admin') {
    let next = setTitle(html, ADMIN_TITLE);
    next = setMeta(next, 'name', 'robots', 'noindex, nofollow');
    next = setMeta(next, 'name', 'description', 'Вход для команды Маминого кабинета.');
    next = dropCanonical(next);
    return next;
  }

  const title = kind === 'lesson' ? LESSON_TITLE : CHAT_TITLE;
  const description = kind === 'lesson' ? LESSON_DESCRIPTION : CHAT_DESCRIPTION;
  let next = setTitle(html, title);
  next = setMeta(next, 'name', 'robots', 'noindex, nofollow');
  next = setMeta(next, 'name', 'description', description);
  next = setMeta(next, 'property', 'og:title', title);
  next = setMeta(next, 'property', 'og:description', description);
  next = setMeta(next, 'name', 'twitter:title', title);
  next = setMeta(next, 'name', 'twitter:description', description);
  return next;
}

export function notFoundHtml() {
  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="robots" content="noindex, nofollow" />
    <title>Страница не найдена: Мамин кабинет</title>
  </head>
  <body>
    <h1>Такой страницы нет</h1>
    <p>Откройте <a href="https://mamin-kabinet.pages.dev/">Мамин кабинет</a>.</p>
  </body>
</html>
`;
}

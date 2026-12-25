import { notFoundHtml, rewriteShareHtml, shareKind } from './seoRewrite.js';

function isStaticPath(pathname) {
  if (pathname.startsWith('/assets/')) return true;
  return /\.[a-zA-Z0-9]+$/.test(pathname);
}

function isCabinetPath(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === '/' || path === '/index.html' || path === '/admin' || path.startsWith('/admin/');
}

async function cabinetHtml(context) {
  const asset = await context.env.ASSETS.fetch(new URL('/', context.request.url));
  const html = rewriteShareHtml(await asset.text(), shareKind(new URL(context.request.url)));
  const headers = new Headers(asset.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  const kind = shareKind(new URL(context.request.url));
  if (kind !== 'home') headers.set('x-robots-tag', 'noindex, nofollow');
  return new Response(html, { status: 200, headers });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.pathname.startsWith('/api/')) return context.next();
  if (isStaticPath(url.pathname)) return context.next();
  if (!isCabinetPath(url.pathname) && url.searchParams.get('admin') !== '1') {
    return new Response(notFoundHtml(), {
      status: 404,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'x-robots-tag': 'noindex, nofollow',
      },
    });
  }
  return cabinetHtml(context);
}

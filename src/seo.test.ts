import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import headers from '../public/_headers?raw';
import robots from '../public/robots.txt?raw';
import sitemap from '../public/sitemap.xml?raw';
import { rewriteShareHtml, shareKind } from '../functions/seoRewrite.js';

describe('превью и роботы', () => {
  it('в html есть честная карточка для Telegram и Instagram', () => {
    expect(html).toContain('<title>Мамин кабинет: занятие с логопедом онлайн и поиск няни</title>');
    expect(html).toContain('rel="canonical" href="https://mamin-kabinet.pages.dev/"');
    expect(html).toContain('property="og:image" content="https://mamin-kabinet.pages.dev/og.jpg?v=20261223"');
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toContain('property="og:locale" content="ru_RU"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('пока примеры анкет');
    expect(html).toContain('"@type": "Service"');
    expect(html).not.toContain('AggregateRating');
  });

  it('роботам отдаёт robots и sitemap, админку закрывает', () => {
    expect(robots).toContain('Disallow: /admin');
    expect(robots).toContain('Sitemap: https://mamin-kabinet.pages.dev/sitemap.xml');
    expect(sitemap).toContain('<loc>https://mamin-kabinet.pages.dev/</loc>');
    expect(headers).toContain('X-Robots-Tag: noindex, nofollow');
  });

  it('ссылка занятия получает своё превью без кода комнаты', () => {
    const kind = shareKind(new URL('https://mamin-kabinet.pages.dev/?room=MamaKabinet-abc12'));
    const next = rewriteShareHtml(html, kind);
    expect(kind).toBe('lesson');
    expect(next).toContain('<title>Приглашение на занятие с логопедом</title>');
    expect(next).toContain('name="robots" content="noindex, nofollow"');
    expect(next).not.toContain('MamaKabinet-abc12');
  });

  it('админка в сыром html закрыта от индекса', () => {
    const next = rewriteShareHtml(html, 'admin');
    expect(next).toContain('<title>Админка: Мамин кабинет</title>');
    expect(next).toContain('name="robots" content="noindex, nofollow"');
    expect(next).not.toContain('rel="canonical"');
  });
});

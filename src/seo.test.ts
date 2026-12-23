import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import headers from '../public/_headers?raw';
import robots from '../public/robots.txt?raw';
import sitemap from '../public/sitemap.xml?raw';

describe('превью и роботы', () => {
  it('в html есть карточка для Telegram и Instagram', () => {
    expect(html).toContain('<title>Мамин кабинет: няня и занятие с логопедом</title>');
    expect(html).toContain('rel="canonical" href="https://mamin-kabinet.pages.dev/"');
    expect(html).toContain('property="og:image" content="https://mamin-kabinet.pages.dev/og.jpg"');
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('"@type": "WebSite"');
  });

  it('роботам отдаёт robots и sitemap, админку закрывает', () => {
    expect(robots).toContain('Disallow: /admin');
    expect(robots).toContain('Sitemap: https://mamin-kabinet.pages.dev/sitemap.xml');
    expect(sitemap).toContain('<loc>https://mamin-kabinet.pages.dev/</loc>');
    expect(headers).toContain('X-Robots-Tag: noindex, nofollow');
  });
});

import type { APIContext } from 'astro';
import { games } from '../games';
import { pages, posts, slugOf } from '../posts';
import { langs, url } from '../i18n';

export async function GET({ site }: APIContext) {
	const base = site ?? new URL('https://dann.com.ar');
	const { all } = await games();
	const cmsPages = await pages();
	const entries: string[] = [];

	for (const lang of langs) {
		entries.push(url(`/${lang}/`));
		entries.push(url(`/${lang}/links/`));
		for (const p of cmsPages) entries.push(url(`/${lang}/${p.id}/`));
		for (const g of all) entries.push(url(`/${lang}/games/${g.id}/`));
		const langPosts = await posts(lang);
		if (langPosts.length) {
			entries.push(url(`/${lang}/blog/`));
			for (const b of langPosts) entries.push(url(`/${lang}/blog/${slugOf(b.id)}/`));
		}
	}

	const unique = [...new Set(entries)];
	const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${unique
		.map((p) => `  <url><loc>${new URL(p, base).href}</loc></url>`)
		.join('\n')}\n</urlset>\n`;
	return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}

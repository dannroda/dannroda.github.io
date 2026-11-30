import { getCollection } from 'astro:content';
import type { Lang } from './i18n';

// Astro warns on every read of a collection that has no entries yet (no posts, no wikis synced): read them only when
// there are files. The globs are resolved when the site is built, and follow new files in `npm run dev`.
export const hasPosts = Object.keys(import.meta.glob('../content/blog/*/*.md')).length > 0;
export const hasWikis = Object.keys(import.meta.glob('../content/wiki/**/*.md')).length > 0;

// Drafts and scheduled posts (dated in the future) show up in `npm run dev` only.
// A scheduled post goes live with the first build on or after its date: the deploy workflow rebuilds daily at 09:00 UTC.
export async function posts(lang: Lang) {
	if (!hasPosts) return [];
	const now = new Date();
	return (await getCollection('blog', (p) => p.id.startsWith(`${lang}/`) && (import.meta.env.DEV || (!p.data.draft && p.data.date <= now)))).sort(
		(a, b) => b.data.date.getTime() - a.data.date.getTime()
	);
}

// Block pages, both languages in one file; home is the home page, not one of these.
export async function pages() {
	return getCollection('pages', (p) => p.id !== 'home' && (import.meta.env.DEV || !p.data.draft));
}

export const slugOf = (id: string) => id.split('/').slice(1).join('/');

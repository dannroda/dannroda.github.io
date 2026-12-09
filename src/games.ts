import { getCollection, type CollectionEntry } from 'astro:content';
import { url, type Lang } from './i18n';

export type Game = CollectionEntry<'store'> & { own?: CollectionEntry<'games'>['data'] };

// Read once per build: the home page alone asks for it in five blocks, per language. In `npm run dev` (and the admin's
// preview) it is read every time, so a saved change shows on the next reload.
let cached: ReturnType<typeof readGames> | null = null;
export const games = () => (import.meta.env.DEV ? readGames() : (cached ??= readGames()));

async function readGames() {
	const own = new Map((await getCollection('games')).map((g) => [g.id, g.data]));
	// shortcut: itch/steam ids grow over time, so id order ≈ release order; use real dates once the admin stores them.
	const all: Game[] = (await getCollection('store'))
		.map((g) => ({ ...g, own: own.get(g.id) }))
		.filter((g) => g.own?.show !== 'hidden')
		// A repo already linked from another game's page is not listed again as a project.
		.filter((g, _, all) => g.data.source !== 'github' || !all.some((o) => repoOf(o) && `https://github.com/${repoOf(o)}` === g.data.url.toLowerCase()))
		.sort((a, b) => Number(b.own?.show === 'featured') - Number(a.own?.show === 'featured') || b.data.id - a.data.id);
	// /games/ splits games into paid work, jams and the rest; /tools/ lists the tools. The AI label no longer decides a section.
	const played = all.filter((g) => (g.own?.kind ?? 'game') === 'game');
	const unpaid = played.filter((g) => !g.own?.paid);
	return {
		all,
		played,
		tools: all.filter((g) => g.own?.kind === 'tool'),
		work: played.filter((g) => g.own?.paid),
		jams: unpaid.filter((g) => g.data.jam),
		other: unpaid.filter((g) => !g.data.jam)
	};
}

export const repoOf = (g: Game) => g.data.repo?.toLowerCase() || null;

// GitHub's generated preview: 2:1 with the repo name on its left, so it is cropped from that side.
export const isCard = (g: Game) => !!g.data.images?.cover?.startsWith('https://opengraph.githubassets.com/');

export const storeName = { steam: 'Steam', itch: 'itch.io', github: 'GitHub', assetlib: 'Asset Library' } as const;

// itch "More information" rows are strings or string lists.
export const list = (v: unknown) => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : null);

// The one line a list shows for a work: my own summary, then the store's text.
export const blurb = (g: Game, lang: Lang) => g.own?.summary?.[lang] || g.data.short?.[lang] || g.data.short?.en || g.data.description || null;

// How every list shows a work: its page, its year, the store and what it was made with, and its AI label.
// The name to show: your own, if you set one, or the store's title.
export const gameTitle = (g: Game) => g.own?.name || g.data.title;
export const gameHref = (g: Game, lang: Lang) => url(`/${lang}/games/${g.id}/`);
export const gameYear = (g: Game) => (g.data.release_date ?? g.data.created)?.match(/\d{4}/)?.[0];
// What a work was made with, as the store reports it: itch's "Made with" or the repo's language.
const madeWith = (g: Game) => [list(g.data.info?.['Made with'])?.split(', '), g.data.language].flat().filter(Boolean) as string[];
export const gameSub = (g: Game) => [storeName[g.data.source], ...madeWith(g), gameYear(g)].filter(Boolean).join(' · ');
export const gameAi = (g: Game) => g.own?.ai || 'none';

// The home's updates: Bluesky posts, GitHub releases and blog posts in one list, newest first.
// Plain JS so tests/updates.test.mjs can run it without Astro.

// A post in the page's language shows as is; one in a single other language shows anyway, labelled with it.
// `any` is a post in a language the site doesn't have: shown everywhere, without a label.
export function pickVersion(post, lang) {
	const v = post.versions ?? {};
	if (v[lang]) return { parts: v[lang], lang: null };
	if (v.any) return { parts: v.any, lang: null };
	const other = post.lang && v[post.lang] ? post.lang : Object.keys(v)[0];
	return other ? { parts: v[other], lang: other } : null;
}

// Only each product's latest release: a week of patch releases would otherwise bury everything else.
// `releases` is [{ product, href, releases: [{ tag, name, date, url }] }]; `blog` is [{ title, description, date, href }] already in the page's language.
/**
 * @param {{ bluesky?: any[], releases?: any[], blog?: any[] }} sources
 * @param {string} lang
 */
export function updates({ bluesky = [], releases = [], blog = [] }, lang, limit = 12) {
	const items = [
		...bluesky.flatMap((p) => {
			const v = pickVersion(p, lang);
			return v ? [{ kind: /** @type {const} */ ('bluesky'), date: p.date, url: p.url, parts: v.parts, lang: v.lang, images: p.images ?? [], link: p.link ?? null, video: !!p.video }] : [];
		}),
		...releases.flatMap((r) => {
			const last = r.releases?.[0];
			return last ? [{ kind: /** @type {const} */ ('release'), date: last.date, url: last.url, product: r.product, href: r.href, tag: last.tag, name: last.name }] : [];
		}),
		...blog.map((b) => ({ kind: /** @type {const} */ ('blog'), date: b.date, url: b.href, title: b.title, description: b.description ?? '' }))
	];
	// Dates come as "2026-11-28" or full ISO times; compared as instants.
	return items.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, limit);
}

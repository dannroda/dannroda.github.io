// Bluesky posts as site updates: the author's own posts, not reposts or replies to others.
// A reply of the author's own to one of their posts, in another language, is that post's translation.
// Pure functions over app.bsky.feed.getAuthorFeed; scripts/sync-games.mjs fetches and stores.

// Facets point into the text by UTF-8 byte offsets; links are shortened in the text ("ldjam.com/events/ludum..."), the facet keeps the full address.
export function richText(text, facets = []) {
	const bytes = Buffer.from(text);
	const href = (f) => {
		const x = f.features?.[0] ?? {};
		if (x.$type === 'app.bsky.richtext.facet#link') return x.uri;
		if (x.$type === 'app.bsky.richtext.facet#tag') return `https://bsky.app/hashtag/${encodeURIComponent(x.tag)}`;
		if (x.$type === 'app.bsky.richtext.facet#mention') return `https://bsky.app/profile/${x.did}`;
		return null;
	};
	const marks = facets
		.map((f) => ({ start: f.index?.byteStart, end: f.index?.byteEnd, href: href(f) }))
		.filter((m) => m.href && Number.isInteger(m.start) && m.end > m.start && m.end <= bytes.length)
		.sort((a, b) => a.start - b.start);
	const parts = [];
	let at = 0;
	for (const m of marks) {
		if (m.start < at) continue; // overlapping facets: the first one wins
		if (m.start > at) parts.push({ text: bytes.subarray(at, m.start).toString() });
		parts.push({ text: bytes.subarray(m.start, m.end).toString(), href: m.href });
		at = m.end;
	}
	if (at < bytes.length) parts.push({ text: bytes.subarray(at).toString() });
	return parts;
}

// "es-AR" -> "es"; a language the site doesn't have, or none, is null: shown on every page without a label.
export const langOf = (record, langs) => {
	const l = record.langs?.[0]?.slice(0, 2).toLowerCase();
	return langs.includes(l) ? l : null;
};

// Pictures to keep: up to four images, or a link card's or a video's thumbnail. Quotes with media count by their media.
function media(embed) {
	const e = embed?.media ?? embed;
	const t = e?.$type ?? '';
	if (t.startsWith('app.bsky.embed.images')) return { images: e.images.slice(0, 4).map((i) => ({ src: i.fullsize, alt: i.alt ?? '', ...(i.aspectRatio ?? {}) })) };
	if (t.startsWith('app.bsky.embed.video')) return { images: e.thumbnail ? [{ src: e.thumbnail, alt: e.alt ?? '', ...(e.aspectRatio ?? {}) }] : [], video: true };
	if (t.startsWith('app.bsky.embed.external')) {
		const x = e.external;
		return { link: { url: x.uri, title: x.title ?? '', description: x.description ?? '' }, images: x.thumb ? [{ src: x.thumb, alt: '' }] : [] };
	}
	return { images: [] };
}

export function bskyPosts(feed, { langs, limit = 20 }) {
	const items = feed.filter((it) => !it.reason).map((it) => it.post);
	const did = items[0]?.author.did;
	const own = items.filter((p) => p.author.did === did);
	const roots = own.filter((p) => !p.record.reply);
	const posts = roots.slice(0, limit).map((p) => {
		const rkey = p.uri.split('/').pop();
		const lang = langOf(p.record, langs);
		return {
			id: rkey,
			url: `https://bsky.app/profile/${p.author.handle}/post/${rkey}`,
			date: p.record.createdAt,
			lang,
			versions: { [lang ?? 'any']: richText(p.record.text, p.record.facets) },
			...media(p.embed)
		};
	});
	// Translations: the author's direct replies to their own post, in a language that post doesn't have yet.
	const byUri = new Map(roots.map((p, i) => [p.uri, posts[i]]).filter(([, x]) => x));
	for (const p of own) {
		const parent = p.record.reply?.parent?.uri;
		const post = parent && p.record.reply.root?.uri === parent ? byUri.get(parent) : null;
		const lang = langOf(p.record, langs);
		if (post && lang && post.lang && !post.versions[lang]) post.versions[lang] = richText(p.record.text, p.record.facets);
	}
	return posts;
}

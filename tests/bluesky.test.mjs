// Bluesky posts as updates: rich text by byte offsets, and translations as the author's own replies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { richText, bskyPosts } from '../scripts/bluesky.mjs';

const at = (text, sub) => {
	const start = Buffer.byteLength(text.slice(0, text.indexOf(sub)));
	return { byteStart: start, byteEnd: start + Buffer.byteLength(sub) };
};

test('rich text: facets by UTF-8 bytes, shortened links keep their full address', () => {
	const text = 'Año nuevo 🎉 #Godot ldjam.com/ev...';
	const parts = richText(text, [
		{ index: at(text, 'ldjam.com/ev...'), features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://ldjam.com/events/x' }] },
		{ index: at(text, '#Godot'), features: [{ $type: 'app.bsky.richtext.facet#tag', tag: 'Godot' }] },
		{ index: { byteStart: 0, byteEnd: 999 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://out.of.range' }] }
	]);
	assert.deepEqual(parts, [
		{ text: 'Año nuevo 🎉 ' },
		{ text: '#Godot', href: 'https://bsky.app/hashtag/Godot' },
		{ text: ' ' },
		{ text: 'ldjam.com/ev...', href: 'https://ldjam.com/events/x' }
	]);
	assert.deepEqual(richText('plain'), [{ text: 'plain' }]);
});

const author = { did: 'did:plc:me', handle: 'me.bsky.social' };
const post = (id, text, langs, extra = {}) => ({ post: { uri: `at://did:plc:me/app.bsky.feed.post/${id}`, author, record: { text, langs, createdAt: `2026-11-0${id.length}T00:00:00Z`, ...extra.record }, embed: extra.embed } });
const reply = (id, text, langs, to) => post(id, text, langs, { record: { reply: { root: { uri: `at://did:plc:me/app.bsky.feed.post/${to}` }, parent: { uri: `at://did:plc:me/app.bsky.feed.post/${to}` } } } });

test('posts: own roots only, translations from own replies, one version per language', () => {
	const feed = [
		reply('tr', 'Hola', ['es-AR'], 'a'),
		reply('same', 'And more', ['en'], 'a'),
		{ ...post('rp', 'Someone else', ['en']), reason: { $type: 'app.bsky.feed.defs#reasonRepost' } },
		post('a', 'Hello', ['en'], { embed: { $type: 'app.bsky.embed.images#view', images: [{ fullsize: 'https://cdn/x', alt: 'A duck', aspectRatio: { width: 4, height: 3 } }] } }),
		post('bb', 'Sin idioma', undefined, { embed: { $type: 'app.bsky.embed.external#view', external: { uri: 'https://itch.io/x', title: 'X', thumb: 'https://cdn/t' } } })
	];
	const posts = bskyPosts(feed, { langs: ['es', 'en'] });
	assert.deepEqual(posts.map((p) => p.id), ['a', 'bb']);
	assert.equal(posts[0].url, 'https://bsky.app/profile/me.bsky.social/post/a');
	assert.equal(posts[0].lang, 'en');
	assert.deepEqual(posts[0].versions, { en: [{ text: 'Hello' }], es: [{ text: 'Hola' }] });
	assert.deepEqual(posts[0].images, [{ src: 'https://cdn/x', alt: 'A duck', width: 4, height: 3 }]);
	// No language the site has: shown on every page, and it can't take a translation.
	assert.equal(posts[1].lang, null);
	assert.deepEqual(posts[1].versions, { any: [{ text: 'Sin idioma' }] });
	assert.deepEqual(posts[1].link, { url: 'https://itch.io/x', title: 'X', description: '' });
	assert.deepEqual(posts[1].images, [{ src: 'https://cdn/t', alt: '' }]);
	assert.deepEqual(bskyPosts([], { langs: ['es'] }), []);
});

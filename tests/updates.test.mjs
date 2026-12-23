// The home's updates list: which version of a post each language sees, and how the sources mix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickVersion, updates } from '../src/updates.mjs';

const es = [{ text: 'Hola' }];
const en = [{ text: 'Hello' }];

test('version: the page language first, else the only one with its label', () => {
	assert.deepEqual(pickVersion({ lang: 'en', versions: { en, es } }, 'es'), { parts: es, lang: null });
	assert.deepEqual(pickVersion({ lang: 'en', versions: { en } }, 'es'), { parts: en, lang: 'en' });
	assert.deepEqual(pickVersion({ lang: 'en', versions: { en } }, 'en'), { parts: en, lang: null });
	assert.deepEqual(pickVersion({ lang: null, versions: { any: en } }, 'es'), { parts: en, lang: null });
	assert.equal(pickVersion({ versions: {} }, 'es'), null);
});

test('updates: newest first across sources, one release per product, capped', () => {
	const list = updates(
		{
			bluesky: [{ date: '2026-11-04T02:23:28.283Z', url: 'https://bsky.app/p/1', lang: 'en', versions: { en } }],
			releases: [
				{ product: 'Scope Compass', href: '/es/games/scope-compass/', releases: [{ tag: 'v0.1.5', name: 'v0.1.5', date: '2026-11-30', url: 'r5' }, { tag: 'v0.1.4', name: 'v0.1.4', date: '2026-11-29', url: 'r4' }] },
				{ product: 'Sin releases', href: '/x/', releases: [] }
			],
			blog: [{ title: 'Post', date: '2026-11-10T00:00:00Z', href: '/es/blog/post/' }]
		},
		'es'
	);
	assert.deepEqual(list.map((x) => x.kind), ['release', 'blog', 'bluesky']);
	assert.equal(list[0].tag, 'v0.1.5');
	assert.equal(list[2].lang, 'en');
	assert.equal(updates({ blog: Array.from({ length: 20 }, (_, i) => ({ title: `${i}`, date: `2026-01-${String(i + 1).padStart(2, '0')}`, href: '' })) }, 'es', 5).length, 5);
	assert.deepEqual(
		updates(
			{
				bluesky: [{ date: '2026-11-04T02:23:28.283Z', url: 'https://bsky.app/p/1', lang: 'en', versions: { en } }],
				releases: [{ product: 'Scope Compass', href: '/es/games/scope-compass/', releases: [{ tag: 'v0.1.5', name: 'v0.1.5', date: '2026-11-30', url: 'r5' }] }]
			},
			'es'
		).map((x) => x.kind),
		['release', 'bluesky']
	);
});

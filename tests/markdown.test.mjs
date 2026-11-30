// Post front matter (admin/server.mjs) and the shortcodes and plugins shared by the site and the admin preview.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml } from 'satteri';
import { parseMd, writeMd } from '../admin/server.mjs';
import { shortcodes, shortcodePlugin, prefixBase, markdownFeatures, youtubeId } from '../src/shortcodes.mjs';

test('front matter reads the forms posts use, and survives a round trip', () => {
	const p = parseMd('---\ntitle: Post de prueba\ndate: 2026-10-21\ntags: [sitio, "a b"]\ndraft: true\n---\n\nHola `x`.\n');
	assert.equal(p.data.title, 'Post de prueba');
	assert.equal(p.data.date, '2026-10-21');
	assert.equal(p.data.draft, true);
	assert.deepEqual(p.data.tags, ['sitio', 'a b']);
	assert.equal(p.body.trim(), 'Hola `x`.');
	const again = parseMd(writeMd({ data: { ...p.data, title: 'Dice: "hola" #1' }, body: p.body }));
	assert.equal(again.data.title, 'Dice: "hola" #1');
	assert.equal(again.data.date, '2026-10-21');
	assert.equal(again.data.tags.length, 2);
	assert.equal(again.body.trim(), 'Hola `x`.');
});

test('a file without front matter is all body', () => {
	assert.deepEqual(parseMd('solo texto'), { data: {}, body: 'solo texto' });
});

test('YouTube ids from any link form', () => {
	for (const v of ['dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/shorts/dQw4w9WgXcQ'])
		assert.equal(youtubeId(v), 'dQw4w9WgXcQ', v);
	assert.equal(youtubeId('no'), null);
	assert.equal(youtubeId({ es: 'dQw4w9WgXcQ' }), null); // a translated field must be resolved first (src/blocks/Video.astro)
});

test('the youtube shortcode renders the embed and refuses what is not a video', () => {
	const yt = shortcodes.find((s) => s.name === 'youtube');
	assert.match(yt.render({ id: 'https://youtu.be/dQw4w9WgXcQ', start: '30' }, {}), /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?start=30/);
	assert.throws(() => yt.render({ id: 'nope' }, {}), /not a YouTube link/);
});

test('game shortcodes refuse names that would leave content/store/', () => {
	const game = shortcodes.find((s) => s.name === 'game');
	assert.throws(() => game.render({ slug: '../../package' }, { base: '', lang: 'es' }), /not a game name/);
	assert.throws(() => game.render({ slug: 'no-such-game' }, { base: '', lang: 'es' }), /no game "no-such-game"/);
});

const render = (md, base) =>
	markdownToHtml(md, { features: markdownFeatures, mdastPlugins: [prefixBase(base), shortcodePlugin(base)], fileURL: new URL('file:///content/pages/es/block.md') }).html;

test('site pictures get the deploy prefix; links elsewhere stay as they are', () => {
	assert.match(render('![a](/media/x.webp)', '/repo'), /src="\/repo\/media\/x\.webp"/);
	assert.match(render('![a](https://x.org/y.png)', '/repo'), /src="https:\/\/x\.org\/y\.png"/);
	assert.match(render('![a](/media/x.webp)', ''), /src="\/media\/x\.webp"/);
});

test('shortcodes become widgets inside Markdown, and inline colons stay text', () => {
	assert.match(render('::youtube{id="dQw4w9WgXcQ"}', ''), /embed-video/);
	assert.match(render('A las 10:30 en punto.', ''), /10:30/);
	assert.throws(() => render('::nope{}', ''), /Unknown shortcode/);
});

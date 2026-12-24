// The store sync's parsers: links in content/sources.json, itch pages, READMEs and wikis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { steamId, itchUrl, githubRepo, assetId, gameSlugOk } from '../src/sources.mjs';
import { wikiSource, ogImage, itchShots, pageTitle, itchInfo, readmeImages, releases, wikiPath, wikiLinks, suggestAi, optimize } from '../scripts/sync-games.mjs';

test('source links read as ids, urls and repos', () => {
	assert.equal(steamId('https://store.steampowered.com/app/2824960/Fracas/'), 2824960);
	assert.equal(steamId(2824960), 2824960);
	assert.equal(githubRepo('https://github.com/dannroda/itchy-api/'), 'dannroda/itchy-api');
	assert.equal(assetId('https://godotengine.org/asset-library/asset/1918'), 1918);
	assert.equal(assetId('1918'), 1918);
	assert.equal(itchUrl(' https://emarod.itch.io/mr-duck/ '), 'https://emarod.itch.io/mr-duck');
});

test('game names: what the sync writes passes, paths do not', () => {
	for (const ok of ['fracas', 'godot-agent', 'my.repo', 'a_b']) assert.ok(gameSlugOk(ok), ok);
	for (const bad of ['', '../x', 'a/b', '..', 'a..b', '-x', 'X', undefined]) assert.ok(!gameSlugOk(bad), String(bad));
});

test('README pictures: relative, blob and site links become raw addresses; badges and SVGs are skipped', () => {
	const pics = readmeImages(
		'![b](https://img.shields.io/x) ![s](docs/shot.png) <img src="logo.svg"> ![g](https://github.com/o/r/blob/main/a.gif) ![r](/media/b.png)',
		'https://raw.githubusercontent.com/o/r/main/docs/README.md',
		'https://raw.githubusercontent.com/o/r/main/'
	);
	assert.deepEqual(pics, [
		'https://raw.githubusercontent.com/o/r/main/docs/docs/shot.png',
		'https://raw.githubusercontent.com/o/r/main/a.gif',
		'https://raw.githubusercontent.com/o/r/main/media/b.png'
	]);
});

test('wiki sources, paths and links', () => {
	assert.deepEqual(wikiSource('https://github.com/o/My.Repo/tree/main/docs/en'), { repo: 'o/My.Repo', ref: 'main', dir: 'docs/en', slug: 'my.repo' });
	assert.equal(wikiSource('o/r').dir, 'docs');
	assert.equal(wikiSource('https://github.com/o/r/tree/dev').dir, '');
	assert.equal(wikiSource('nope'), null);
	assert.equal(wikiPath('README.md'), '');
	assert.equal(wikiPath('guide/Getting Started.md'), 'guide/getting-started');
	assert.equal(wikiPath('guide/index.md'), 'guide');
	const md = wikiLinks(
		'[a](api.md#x) [b](../README.md) ![c](img/c.png) [d](/src/x.gd) [e](https://x.org) [f](#top)',
		'guide/setup.md',
		'https://raw.githubusercontent.com/o/r/main/docs/',
		'https://raw.githubusercontent.com/o/r/main/'
	);
	assert.equal(
		md,
		'[a](../api/#x) [b](../../) ![c](https://raw.githubusercontent.com/o/r/main/docs/guide/img/c.png) [d](https://raw.githubusercontent.com/o/r/main/src/x.gd) [e](https://x.org) [f](#top)'
	);
});

test('itch pages: title, og:image in either attribute order, screenshots and the information table', () => {
	assert.equal(pageTitle('<title>Bahía Game Jam 2022 - itch.io</title>'), 'Bahía Game Jam 2022');
	assert.equal(ogImage('<meta property="og:image" content="a.png"/>'), 'a.png');
	assert.equal(ogImage('<meta content="b.png" property="og:image"/>'), 'b.png');
	assert.equal(
		itchShots('<div class="screenshot_list"><a target="_blank" href="https://img.itch.zone/a/original/x.jpg"><img/></a></div>')[0],
		'https://img.itch.zone/a/original/x.jpg'
	);
	const info = itchInfo(
		'<div class="game_info_panel_widget"><table><tbody><tr><td>Published</td><td><abbr title="19 October 2026 @ 14:22 UTC">2 days ago</abbr></td></tr><tr><td>Publisher</td><td>Scope Overflow</td></tr><tr><td>Made with</td><td><a href="x">Blender</a>, <a href="y">Godot</a></td></tr></tbody></table>'
	);
	assert.deepEqual(info, { Published: '19 October 2026 @ 14:22 UTC', Publisher: 'Scope Overflow', 'Made with': ['Blender', 'Godot'] });
});

test('AI label suggested from itch’s disclosure', () => {
	assert.equal(suggestAi({ Content: ['No generative AI was used'] }), 'hand');
	assert.equal(suggestAi({ 'AI Disclosure': ['AI Assisted', 'Code'] }), 'assisted');
	assert.equal(suggestAi(undefined), '');
});

test('pictures are stored as WebP, GIFs with every frame', async () => {
	const frame = (background) => sharp({ create: { width: 8, height: 8, channels: 3, background } }).png().toBuffer();
	const png = await frame('red');
	const gif = await sharp([png, await frame('blue')], { join: { animated: true } }).gif().toBuffer();
	const still = await sharp(await optimize(png, 'https://x.org/a/cover.PNG'), { animated: true }).metadata();
	const moving = await sharp(await optimize(gif, 'https://x.org/anim.gif'), { animated: true }).metadata();
	assert.equal(still.format, 'webp');
	assert.equal(moving.format, 'webp');
	assert.equal(moving.pages, 2);
});

test('releases: only published ones, newest first, five at most', () => {
	const r = (tag, date, extra = {}) => ({ tag_name: tag, name: '', published_at: `${date}T12:00:00Z`, html_url: `https://github.com/o/r/releases/tag/${tag}`, ...extra });
	const list = [r('v1.0', '2026-01-01'), r('v2.0-beta', '2026-06-01', { prerelease: true }), r('draft', '2026-07-01', { draft: true }), r('v1.1', '2026-03-01', { name: ' Spring ' }), ...['a', 'b', 'c', 'd'].map((t, i) => r(t, `2025-0${i + 1}-01`))];
	const out = releases(list);
	assert.deepEqual(out.map((x) => x.tag), ['v1.1', 'v1.0', 'd', 'c', 'b']);
	assert.deepEqual(out[0], { tag: 'v1.1', name: 'Spring', date: '2026-03-01', url: 'https://github.com/o/r/releases/tag/v1.1' });
	assert.equal(out[1].name, 'v1.0');
	assert.deepEqual(releases([{ tag_name: 'x', draft: false, prerelease: false, published_at: null }]), []);
});

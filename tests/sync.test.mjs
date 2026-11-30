// The store sync's parsers: links in content/sources.json, itch pages, READMEs and wikis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { steamId, itchUrl, githubRepo, assetId, gameSlugOk } from '../src/sources.mjs';
import { wikiSource, ogImage, itchShots, pageTitle, itchInfo, readmeImages, wikiPath, wikiLinks, suggestAi, localExt } from '../scripts/sync-games.mjs';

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

test('pictures are stored as WebP, GIFs as they are', () => {
	assert.equal(localExt('https://x.org/a/cover.PNG'), '.webp');
	assert.equal(localExt('https://x.org/a/shot.jpg?x=1'), '.webp');
	assert.equal(localExt('https://x.org/anim.gif'), '.gif');
});

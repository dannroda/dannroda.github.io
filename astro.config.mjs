import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import { shortcodePlugin, prefixBase, markdownFeatures } from './src/shortcodes.mjs';

// SITE/BASE_PATH come from the GitHub Pages workflow; locally the site runs at the root.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
	site: process.env.SITE ?? 'http://localhost:4321',
	base,
	trailingSlash: 'always',
	markdown: { processor: satteri({ features: markdownFeatures, mdastPlugins: [prefixBase(base.replace(/\/$/, '')), shortcodePlugin(base.replace(/\/$/, ''))] }) }
});

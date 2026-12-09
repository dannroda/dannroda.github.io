import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { globSync } from 'node:fs';
import { blockTypes } from './blocks/schema.mjs';

// No posts or wikis yet is normal here; the glob loader would warn about it on every build. With no files, an empty
// loader; once there are, the real one (restart `npm run dev` after the first post so it picks it up).
const maybeGlob = (pattern: string, base: string) =>
	globSync(pattern, { cwd: base }).length ? glob({ pattern, base }) : { name: 'empty', load: async () => {} };

const i18n = z.object({ en: z.string().nullable(), es: z.string().nullable() });
const images = z.object({ cover: z.string().nullable(), trailer: z.string().nullable().optional(), screenshots: z.array(z.string()) });

// Written by scripts/sync-games.mjs; never edit by hand.
const store = defineCollection({
	loader: glob({ pattern: '*.json', base: './content/store' }),
	schema: z.object({
		source: z.enum(['steam', 'itch', 'github', 'assetlib']),
		id: z.number(),
		url: z.string().url(),
		title: z.string(),
		local_images: images,
		// remote originals; only the cover's address is read, to tell GitHub's generated card apart
		images: z.object({ cover: z.string().nullable() }).passthrough().optional(),
		synced_at: z.string(),
		// steam
		short: i18n.optional(),
		developers: z.array(z.string()).optional(),
		release_date: z.string().nullable().optional(),
		platforms: z.array(z.string()).optional(),
		price: z.string().nullable().optional(),
		genres: z.array(z.string()).optional(),
		trailer: z.object({ name: z.string() }).nullable().optional(),
		// github
		description: z.string().nullable().optional(),
		homepage: z.string().nullable().optional(),
		language: z.string().nullable().optional(),
		topics: z.array(z.string()).optional(),
		stars: z.number().optional(),
		archived: z.boolean().optional(),
		license: z.string().nullable().optional(),
		created: z.string().optional(),
		releases: z.array(z.object({ tag: z.string(), name: z.string(), date: z.string(), url: z.string() })).optional(),
		// Godot Asset Library
		godot_version: z.string().optional(),
		version: z.string().optional(),
		category: z.string().optional(),
		// itch
		authors: z.array(z.object({ name: z.string(), url: z.string().optional() })).optional(),
		info: z.record(z.string(), z.unknown()).optional(),
		// "owner/repo" of its public source, set next to the itch link in content/sources.json
		repo: z.string().optional(),
		jam: z
			.object({
				name: z.string().nullable(),
				url: z.string(),
				theme: z.string().nullable().optional(),
				entries: z.number().nullable().optional(),
				results: z.record(z.string(), z.object({ rank: z.number(), average: z.number() })).nullable().optional()
			})
			.nullable()
			.optional()
	})
});

// Your own data per game, edited in the admin (npm run admin). The sync only creates missing files.
const text = z.object({ en: z.string().default(''), es: z.string().default('') }).default({ en: '', es: '' });
export const aiLevels = ['hand', 'assisted', 'vibe'] as const;
export const areas = ['design', 'code', 'art', 'audio', 'writing', 'tools', 'debugging'] as const;
export const authors = ['me', 'ai', 'team', 'third'] as const;
// One field, not featured + hidden booleans, so a game can't be both.
export const shows = ['listed', 'featured', 'hidden'] as const;
// Which page lists it: /games/ or /tools/.
export const kinds = ['game', 'tool'] as const;
const games = defineCollection({
	loader: glob({ pattern: '*.json', base: './content/games' }),
	schema: z.object({
		// The admin writes '' for "not set"; everything downstream sees null.
		ai: z.enum(aiLevels).or(z.literal('')).nullish().transform((v) => v || null),
		show: z.enum(shows).default('listed'),
		kind: z.enum(kinds).default('game'),
		// I was paid to develop it: only these go under Work, on /games/.
		paid: z.boolean().default(false),
		// its landing page: a page of this site without the language ("godot-agent") or a full https:// link
		landing: z.string().trim().nullish(),
		// the name the site shows instead of the store's title (a repo name, say); '' keeps the store's
		name: z.string().trim().default(''),
		role: text,
		summary: text,
		authorship: z
			.array(z.object({ area: z.enum(areas), who: z.enum(authors), note: text }))
			.nullish()
			.transform((v) => v ?? [])
	})
});

// content/blog/<lang>/<slug>.md: one file per language, as the admin writes them.
const blog = defineCollection({
	loader: maybeGlob('*/*.md', './content/blog'),
	schema: z.object({
		title: z.string(),
		date: z.coerce.date(),
		description: z.string().optional(),
		tags: z.array(z.string()).nullish().transform((v) => v ?? []),
		draft: z.boolean().default(false)
	})
});

// content/pages/<slug>.json: pages built from blocks in the admin, both languages in one file. home.json is the
// home page (/<lang>/); the rest are served at /<lang>/<slug>/. Each block's fields: src/blocks/schema.mjs.
const tr = z.object({ es: z.string().default(''), en: z.string().default('') }).partial().default({});
const pages = defineCollection({
	loader: glob({ pattern: '*.json', base: './content/pages' }),
	schema: z.object({
		title: tr,
		description: tr,
		// a game or project's file name; its page then links here
		project: z.string().nullish(),
		// site-relative picture for link previews
		image: z.string().nullish(),
		draft: z.boolean().default(false),
		blocks: z.array(z.object({ id: z.string(), type: z.enum(blockTypes) }).passthrough()).default([])
	})
});

// Written by scripts/sync-games.mjs from a repo's docs folder; never edit by hand.
const wiki = defineCollection({
	loader: maybeGlob('**/*.md', './content/wiki'),
	schema: z.object({ title: z.string(), wiki: z.string(), repo: z.string(), source: z.string().url() })
});

export const collections = { store, games, blog, pages, wiki };

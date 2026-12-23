// Games and projects: the list from content/sources.json, and each one's own texts (content/games/<slug>.json).
import { steamId, itchUrl, githubRepo, assetId } from '/lib/sources.mjs';
import { st, navigate, reload, settle, touch, render } from '../state.js';
import { api } from '../api.js';
import { h, clone, field, seg, select, toast, LANGS, missing } from '../dom.js';
import { set, text, area, untranslated, saveButton } from '../fields.js';
import { newPage, pageTitle } from './pages.js';

export const STORES = { steam: 'Steam', itch: 'itch.io', github: 'GitHub', assetlib: 'Asset Library' };
const AI = [['', 'Sin definir'], ['hand', 'Hecho a mano'], ['assisted', 'Asistido por IA'], ['vibe', 'Vibe-coded']];
const SHOW = [['listed', 'En su lista'], ['featured', 'Destacado'], ['hidden', 'Oculto']];
const KIND = [['game', 'Juego'], ['tool', 'Herramienta']];
const AREAS = [['design', 'Diseño'], ['code', 'Código'], ['art', 'Arte'], ['audio', 'Audio'], ['writing', 'Escritura'], ['tools', 'Herramientas'], ['debugging', 'Depuración']];
const WHO = [['me', 'Yo'], ['ai', 'IA + revisión'], ['team', 'Equipo'], ['third', 'Terceros']];

// Ties each source entry to its synced game, reading links as scripts/sync-games.mjs does (src/sources.mjs).
const matches = {
	steam: (e, g) => steamId(e) === g.id,
	itch: (e, g) => itchUrl(e.url ?? e) === g.url,
	github: (e, g) => `https://github.com/${githubRepo(e)}`.toLowerCase() === g.url.toLowerCase(),
	assetlib: (e, g) => assetId(e) === g.id
};
// A pasted link -> which store list it goes in, or null.
function detect(link) {
	const v = link.trim();
	if (/^https:\/\/store\.steampowered\.com\/app\/\d+/.test(v)) return ['steam', v];
	if (/^https:\/\/[\w-]+\.itch\.io\/[\w-]+\/?$/.test(v)) return ['itch', { url: itchUrl(v), repo: '' }];
	if (/^https:\/\/godotengine\.org\/asset-library\/asset\/\d+/.test(v)) return ['assetlib', v];
	if (/^(https:\/\/github\.com\/)?[\w.-]+\/[\w.-]+\/?$/.test(v)) return ['github', githubRepo(v)];
	return null;
}
// Same source entry: a URL or repo, compared without case or trailing slash (itch entries are { url, repo }).
const sourceKey = (e) => String(e?.url ?? e).trim().toLowerCase().replace(/\/+$/, '');

function sourceOf(g) {
	const list = st.S.sources[g.store.source] ?? [];
	const i = list.findIndex((e) => matches[g.store.source](e, g.store));
	return i < 0 ? null : { list, i, entry: list[i] };
}
// Listed in sources but with no store data yet: new, private, or failing. Also every repeat of an earlier entry, even
// of a game that has data, so it can be removed. Each one keeps its index in the list, so a repeat is removed on its own.
function pending() {
	const S = st.S;
	return Object.keys(STORES).flatMap((k) =>
		(S.sources[k] ?? [])
			.map((e, i, list) => [k, e, i, list])
			.filter(([, e, i, list]) => list.slice(0, i).some((x) => sourceKey(x) === sourceKey(e)) || !S.games.some((g) => g.store.source === k && matches[k](e, g.store)))
	);
}

async function putSources(change) {
	const next = clone(st.S.sources);
	change(next);
	await api('PUT', 'sources', next);
}

async function removeSource(k, i) {
	const e = st.S.sources[k]?.[i];
	if (!confirm(`¿Quitar ${String(e?.url ?? e)} de la lista de ${STORES[k]}?`)) return;
	try {
		await putSources((next) => next[k].splice(i, 1));
		await reload();
		toast('Quitado de la lista');
	} catch (err) {
		toast(err.message, true);
	}
}
// Removing takes it off the source list and deletes its data and own texts right away; Publicar takes it off the live site.
async function removeGame(g, src) {
	if (!confirm(`¿Quitar «${g.store.title}» del sitio? Se borran sus datos, imágenes y lo que escribiste en su ficha.`)) return;
	try {
		if (src) await putSources((next) => next[g.store.source].splice(src.i, 1));
		await api('DELETE', `game/${g.slug}`);
		settle(null);
		await reload();
		toast(`«${g.store.title}» quitado. Publicá para sacarlo del sitio en línea.`);
	} catch (e) {
		toast(e.message, true);
	}
}
async function readd(g) {
	const s = g.store;
	await putSources((next) => (next[s.source] ??= []).push(s.source === 'itch' ? { url: s.url, repo: '' } : s.source === 'github' ? githubRepo(s.url) : s.url));
	await reload();
	toast('Vuelve a estar en la lista');
}

function listPane() {
	const S = st.S;
	const games = [...S.games].sort((a, b) => a.store.title.localeCompare(b.store.title));
	const add = h('input', { placeholder: 'Pegá un link de Steam, itch.io, GitHub o Asset Library', 'aria-label': 'Agregar juego o proyecto' });
	const addIt = async () => {
		const d = detect(add.value);
		if (!d) return toast('No reconozco ese link', true);
		const [k, entry] = d;
		if ((S.sources[k] ?? []).some((e) => sourceKey(e) === sourceKey(entry))) return toast(`Ya está en la lista de ${STORES[k]}`, true);
		try {
			await putSources((next) => (next[k] ??= []).push(entry));
			add.value = '';
			await reload();
			toast(`Agregado a ${STORES[k]}. Traé sus datos desde Publicar › Traer datos de las tiendas.`);
		} catch (e) {
			toast(e.message, true);
		}
	};
	add.addEventListener('keydown', (e) => e.key === 'Enter' && addIt());
	const item = (g) =>
		h(
			'button.item',
			{ 'aria-current': String(st.sel === g.slug), onclick: () => navigate('games', g.slug) },
			g.store.cover ? h('img', { src: '/public' + g.store.cover, alt: '' }) : h('span.ph'),
			h(
				'span',
				{ style: 'min-width:0' },
				h('div.t', {}, g.store.title),
				h(
					'div.s',
					{},
					STORES[g.store.source],
					!sourceOf(g) && h('span.tag.off', {}, 'quitado'),
					g.own.show === 'featured' && h('span.tag.on', {}, 'destacado'),
					g.own.show === 'hidden' && h('span.tag.off', {}, 'oculto'),
					g.own.ai && h('span.tag', {}, AI.find(([v]) => v === g.own.ai)?.[1])
				)
			)
		);
	const pend = pending();
	// Out of content/sources.json but its data still on disk (removed by hand, or before removing deleted at once).
	const gone = games.filter((g) => !sourceOf(g));
	const listed = games.filter((g) => sourceOf(g));
	return h(
		'div.list',
		{},
		h('div.list-head', {}, add, h('button', { onclick: addIt }, 'Agregar')),
		gone.length > 0 && [h('div.group', { style: 'color:var(--danger)' }, 'Quitados de la lista'), gone.map(item)],
		Object.keys(STORES).map(
			(k) => listed.some((g) => g.store.source === k) && [h('div.group', {}, STORES[k]), listed.filter((g) => g.store.source === k).map(item)]
		),
		pend.length > 0 && [
			h('div.group', {}, 'Sin datos todavía'),
			pend.map(([k, e, i]) =>
				h(
					'div.item',
					{},
					h('span.ph'),
					h(
						'span',
						{ style: 'min-width:0;flex:1' },
						h('div.t', {}, String(e.url ?? e)),
						h(
							'div.s',
							{},
							`${STORES[k]} · privado o sin sincronizar`,
							S.sources[k].slice(0, i).some((x) => sourceKey(x) === sourceKey(e)) && h('span.tag.off', {}, 'repetido')
						)
					),
					h('button.link', { onclick: () => removeSource(k, i) }, 'Quitar')
				)
			)
		]
	);
}

export const games = {
	load(sel) {
		const g = st.S.games.find((x) => x.slug === sel);
		if (!g) return null;
		const own = { ai: '', show: 'listed', kind: 'game', paid: false, landing: '', name: '', role: { es: '', en: '' }, summary: { es: '', en: '' }, authorship: [], ...clone(g.own) };
		return { own, repo: sourceOf(g)?.entry?.repo ?? '' };
	},
	render() {
		const S = st.S;
		const list = listPane();
		const g = S.games.find((x) => x.slug === st.sel);
		if (!g || !st.draft) {
			return { list, editor: h('div.empty', {}, 'Elegí un juego o proyecto. Los datos de la tienda (título, imágenes, fechas) se traen solos; acá editás lo tuyo.') };
		}
		const draft = st.draft;
		const o = draft.own;
		const lang = st.lang;
		const src = sourceOf(g);
		const linked = Object.entries(S.pages).filter(([, p]) => p.project === g.slug).map(([slug]) => slug);
		const landingOpts = [
			['', 'Ninguna'],
			...Object.keys(S.pages).filter((k) => k !== 'home').map((k) => [k, `/${k}/ · ${pageTitle(S.pages[k])}`]),
			...S.fixedPages.map((p) => [p, `/${p}/ (página del sitio)`])
		];
		const custom = o.landing && !landingOpts.some(([v]) => v === o.landing);
		const save = async () => {
			await api('PUT', `game/${g.slug}`, { ...o, ai: o.ai || '', landing: o.landing?.trim() || '' });
			if (g.store.source === 'itch' && src && (src.entry.repo ?? '') !== draft.repo) {
				await putSources((next) => (next.itch[src.i] = { ...src.entry, repo: draft.repo.trim() }));
			}
			settle();
			await reload();
			toast('Guardado');
		};
		const authorship = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
		const drawAuthorship = () =>
			authorship.replaceChildren(
				...o.authorship.map((a, i) =>
					h(
						'div.row',
						{},
						select(AREAS, a.area, (v) => set(a, 'area', v)),
						select(WHO, a.who, (v) => set(a, 'who', v)),
						text(a, `note.${lang}`, { placeholder: `Nota (${lang})` }),
						h('button.link', { onclick: () => { o.authorship.splice(i, 1); touch(); drawAuthorship(); } }, 'Quitar')
					)
				),
				h('div', {}, h('button', { onclick: () => { o.authorship.push({ area: 'code', who: 'me', note: { es: '', en: '' } }); touch(); drawAuthorship(); } }, '+ Área'))
			);
		drawAuthorship();
		const pickLanding = (v) => {
			set(o, 'landing', v === '__custom' ? 'https://' : v);
			render();
		};
		const editor = h(
			'div.editor',
			{},
			!src &&
				h(
					'div.banner',
					{ role: 'alert' },
					h('span.grow', {}, 'Ya no está en la lista de fuentes, pero sus datos siguen y el sitio lo sigue mostrando.'),
					h('button.danger', { onclick: () => removeGame(g, null) }, 'Borrarlo ahora'),
					h('button', { onclick: () => readd(g).catch((e) => toast(e.message, true)) }, 'Volver a agregarlo')
				),
			h('div.bar.editor-head', {}, h('h1.grow', {}, g.store.title), saveButton(save)),
			h(
				'div.bar',
				{ style: 'color:var(--muted)' },
				h('a', { href: g.store.url, target: '_blank' }, `${STORES[g.store.source]} ↗`),
				g.store.jam && h('span', {}, `· ${g.store.jam}`),
				h('span', {}, `· datos del ${g.store.synced_at?.slice(0, 10)}`)
			),
			field(
				'Visibilidad',
				seg('show', SHOW, o.show, (v) => set(o, 'show', v)),
				'Destacado sale en el primer pantallazo de la home (varios hacen un carrusel) y primero en su lista. Oculto no sale en ningún lado.'
			),
			field('Tipo', seg('kind', KIND, o.kind, (v) => set(o, 'kind', v)), 'Los juegos salen en /games/ y las herramientas en /tools/.'),
			h(
				'label.check',
				{},
				h('input', { type: 'checkbox', checked: !!o.paid, onchange: (e) => set(o, 'paid', e.target.checked) }),
				'Me pagaron por desarrollarlo',
				h('span.hint', {}, '(un juego pago sale en Trabajos; si no, en Game jams u Otros juegos)')
			),
			field('Uso de IA', seg('ai', AI, o.ai, (v) => set(o, 'ai', v)), 'Se muestra como etiqueta en cada lista y en la ficha.'),
			h(
				'fieldset',
				{},
				h('legend', {}, 'Texto propio'),
				h('span.hint', {}, 'Vacío: se usa el de la tienda (gris).'),
				untranslated(o.summary) && missing(),
				area(o, `summary.${lang}`, { rows: 4, 'aria-label': `Texto propio (${LANGS[lang]})`, placeholder: g.store.text?.[lang] || g.store.text?.en || '' })
			),
			field('Nombre visible', text(o, 'name', { placeholder: g.store.title }), 'Vacío: se usa el de la tienda (gris).'),
			field(h('span', {}, 'Mi rol ', untranslated(o.role) && missing()), text(o, `role.${lang}`)),
			h('fieldset', {}, h('legend', {}, 'Quién hizo qué'), authorship),
			h(
				'fieldset',
				{},
				h('legend', {}, 'Páginas'),
				field(
					'Landing page',
					select([...landingOpts, ['__custom', 'Otro link https://…']], custom ? '__custom' : o.landing, pickLanding),
					'La ficha muestra «Página del proyecto».'
				),
				custom && field('Link', text(o, 'landing', { placeholder: 'https://…', type: 'url' })),
				S.pages[o.landing?.trim()] && h('div', {}, h('button.link', { onclick: () => navigate('pages', o.landing.trim()) }, 'Editar esta página')),
				h(
					'div.hint',
					{},
					linked.length
						? ['Linkeadas desde su ficha: ', ...linked.map((slug) => h('button.link', { onclick: () => navigate('pages', slug), style: 'margin-right:10px' }, `/${slug}/`))]
						: 'Ninguna página de contenido apunta a este proyecto. ',
					h('button.link', { onclick: () => newPage(g.store.title, { project: g.slug }) }, 'Crear una')
				)
			),
			g.store.source === 'itch' &&
				src &&
				field(
					'Código en GitHub',
					h('input', { value: draft.repo, placeholder: 'usuario/repo', oninput: (e) => { draft.repo = e.target.value; touch(); } }),
					'Opcional: la ficha lo linkea y el repo no se repite en Proyectos.'
				),
			h('div.danger-zone', {}, h('button.danger', { onclick: () => removeGame(g, src) }, 'Quitar del sitio'))
		);
		return { list, editor, preview: { mode: 'readonly', url: `/${lang}/games/${g.slug}/` } };
	}
};

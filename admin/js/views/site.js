// Site: contact links and wikis, and the interface texts (content/texts.json).
// The texts are edited visually, Storyblok style: click a text in the preview and its field opens here; type and the
// page changes live. Texts the page doesn't show (alt texts, other pages' texts) stay in the list below.
import { st, navigate, reload, settle, touch, setFull } from '../state.js';
import { api } from '../api.js';
import { post } from '../preview.js';
import { h, $, clone, get, toast, LANGS, otherLang, missing } from '../dom.js';
import { set, text, untranslated, saveButton } from '../fields.js';

// Every text's key ("game.release"), in file order.
const textKeys = (o, path = []) =>
	Object.entries(o).flatMap(([k, v]) => {
		const p = [...path, k];
		if (p.join('.') === 'dateLocale') return []; // a setting, not a text: breaking it breaks every date
		return v && typeof v === 'object' ? textKeys(v, p) : [p.join('.')];
	});

function filterRows() {
	const q = $('#find')?.value.toLowerCase() ?? '';
	for (const r of document.querySelectorAll('.text-row')) {
		const k = r.dataset.key;
		const v = r.querySelector('input,textarea').value.toLowerCase();
		r.hidden = (st.onlyPage && st.onPage && !st.onPage.has(k)) || (!!q && !k.toLowerCase().includes(q) && !v.includes(q));
	}
	const n = $('#on-page');
	if (n) n.textContent = st.onPage ? `${st.onPage.size} en esta página` : 'buscando en la página…';
}
function pickRow(key) {
	if (st.full) setFull(false); // a text clicked in the full-width preview: back to its field
	const r = document.querySelector(`.text-row[data-key="${CSS.escape(key)}"]`);
	if (!r) return;
	document.querySelectorAll('.text-row.on').forEach((x) => x.classList.remove('on'));
	r.hidden = false;
	r.classList.add('on');
	r.scrollIntoView({ block: 'center', behavior: 'smooth' });
	r.querySelector('input,textarea').focus({ preventScroll: true });
}

const siteList = () =>
	h(
		'div.list',
		{},
		h(
			'button.item',
			{ 'aria-current': String(st.sel !== 'texts'), onclick: () => navigate('site') },
			h('span', {}, h('div.t', {}, 'Links y wikis'), h('div.s', {}, 'Contacto, en el pie y en /links/'))
		),
		h(
			'button.item',
			{ 'aria-current': String(st.sel === 'texts'), onclick: () => navigate('site', 'texts') },
			h('span', {}, h('div.t', {}, 'Textos de la interfaz'), h('div.s', {}, 'Menú, pie, fichas de juegos, blog'))
		)
	);

// The interface texts: menu, footer, game pages, blog, 404.
function textsView() {
	const draft = st.draft;
	const lang = st.lang;
	const other = otherLang(lang);
	const save = async () => {
		await api('PUT', 'texts', draft);
		settle();
		await reload();
		toast('Guardado');
	};
	const row = (key) => {
		const v = String(get(draft[lang], key) ?? '');
		const attrs = {
			value: v,
			'aria-label': key,
			placeholder: String(get(draft[other], key) ?? ''),
			oninput: (e) => {
				set(draft[lang], key, e.target.value);
				post({ type: 'update', key, value: e.target.value });
			},
			onfocus: () => post({ type: 'select', key })
		};
		return h(
			'div.text-row',
			{ 'data-key': key },
			h('div.hint', {}, key.split('.').join(' › '), untranslated({ [lang]: v, [other]: get(draft[other], key) }) && missing()),
			v.length > 60 || /<\w/.test(v) ? h('textarea', { ...attrs, rows: Math.min(6, Math.ceil(v.length / 70) + 1) }) : h('input', attrs)
		);
	};
	const editor = h(
		'div.editor',
		{},
		h('div.bar.editor-head', {}, h('h1.grow', {}, 'Textos de la interfaz'), h('span.tag', {}, LANGS[lang]), saveButton(save)),
		h(
			'p.hint',
			{},
			st.preview
				? 'Hacé clic en un texto de la vista previa para editarlo acá; mientras escribís, la página cambia. Podés navegar el sitio dentro de la vista previa.'
				: 'Abrí la vista previa para elegir los textos haciendo clic en la página.',
			' Son los textos fijos de las partes del sitio que no son páginas de bloques: el menú, el pie, la ficha de cada juego, el blog y la página de error. Lo que no se ve en la página abierta aparece al destildar «Solo los de esta página», o buscándolo.'
		),
		h(
			'div.bar',
			{},
			h('input.grow', { id: 'find', type: 'search', placeholder: 'Buscar un texto…', 'aria-label': 'Buscar un texto', oninput: filterRows, style: 'flex:1 1 200px;width:auto' }),
			st.preview &&
				h(
					'label.check',
					{},
					h('input', { type: 'checkbox', checked: st.onlyPage, onchange: (e) => { st.onlyPage = e.target.checked; filterRows(); } }),
					'Solo los de esta página',
					h('span.hint', { id: 'on-page' })
				)
		),
		textKeys(draft[lang]).map(row)
	);
	queueMicrotask(filterRows); // once the rows are in the page
	return {
		list: siteList(),
		editor,
		preview: {
			mode: 'texts-visual',
			url: `/${lang}/`,
			texts: () => Object.fromEntries(textKeys(st.draft[st.lang]).map((k) => [k, get(st.draft[st.lang], k)])),
			onSelect: pickRow,
			onMarked: filterRows
		}
	};
}

function linksView() {
	const draft = st.draft;
	const links = draft.profile.links;
	const box = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
	const move = (i, j) => {
		[links[i], links[j]] = [links[j], links[i]];
		touch();
		draw();
	};
	const draw = () =>
		box.replaceChildren(
			...links.map((l, i) =>
				h(
					'div.row.link',
					{},
					text(l, 'label', { placeholder: 'Texto', 'aria-label': 'Texto' }),
					text(l, 'url', { placeholder: 'https://… o mailto:…', 'aria-label': 'URL' }),
					h('button', { disabled: i === 0, onclick: () => move(i, i - 1), 'aria-label': 'Subir' }, '↑'),
					h('button', { disabled: i === links.length - 1, onclick: () => move(i, i + 1), 'aria-label': 'Bajar' }, '↓'),
					h('button.link', { onclick: () => { links.splice(i, 1); touch(); draw(); } }, 'Quitar')
				)
			),
			h('div', {}, h('button', { onclick: () => { links.push({ label: '', url: '' }); touch(); draw(); } }, '+ Link'))
		);
	draw();
	const save = async () => {
		if (links.some((l) => !l.label.trim() || !l.url.trim())) throw new Error('Cada link necesita texto y URL');
		await api('PUT', 'profile', draft.profile);
		await api('PUT', 'sources', { ...st.S.sources, wikis: draft.wikis.map((w) => w.trim()).filter(Boolean) });
		settle();
		await reload();
		toast('Guardado');
	};
	const editor = h(
		'div.editor',
		{},
		h('div.bar.editor-head', {}, h('h1.grow', {}, 'Sitio'), saveButton(save)),
		h(
			'fieldset',
			{},
			h('legend', {}, 'Links de contacto'),
			h('span.hint', {}, 'En el pie de cada página y en /links/, en este orden. El de itch.io también va en el primer pantallazo.'),
			box
		),
		h(
			'fieldset',
			{},
			h('legend', {}, 'Wikis'),
			h(
				'span.hint',
				{},
				'Una por línea: usuario/repo usa su carpeta docs/; para otra carpeta, su link github.com/usuario/repo/tree/main/carpeta. Se publica en /wiki/<repo>/ al traer datos de las tiendas.'
			),
			h('textarea', { rows: 4, value: draft.wikis.join('\n'), oninput: (e) => { draft.wikis = e.target.value.split('\n'); touch(); } })
		)
	);
	return { list: siteList(), editor, preview: { mode: 'readonly', url: `/${st.lang}/links/` } };
}

export const site = {
	load(sel) {
		if (sel === 'texts') return clone(st.S.texts);
		return { profile: clone(st.S.profile), wikis: clone(st.S.sources.wikis ?? []) };
	},
	render: () => (st.sel === 'texts' ? textsView() : linksView())
};

// Pages built from blocks (content/pages/<slug>.json), Storyblok style. The block library and its fields come from
// src/blocks/schema.mjs. The preview shows the page as edited, before saving: every change is written to a scratch
// file that /<lang>/admin-draft/ renders. Text changes show at once; other changes reload the preview.
import { i18nTypes as I18N, emptyValue } from '/lib/schema.mjs';
import { st, navigate, openNew, reload, settle, leave, touch, render } from '../state.js';
import { api } from '../api.js';
import { post, reloadFrame, frame } from '../preview.js';
import { h, clone, field, select, slugify, toast, LANGS, otherLang, missing } from '../dom.js';
import { mdEditor, pickMedia, gameOptions, saveButton, promptSlug } from '../fields.js';

// A translated value in the language being edited (older plain strings count for both).
const isI18n = (v) => v && typeof v === 'object' && !Array.isArray(v);
export const tv = (v) => (isI18n(v) ? v[st.lang] ?? '' : v ?? '');
const otherOf = (v) => (isI18n(v) ? v[otherLang(st.lang)] ?? '' : '');
const setT = (obj, key, value) => {
	if (!isI18n(obj[key])) obj[key] = { es: obj[key] ?? '', en: obj[key] ?? '' };
	obj[key][st.lang] = value;
};
export const pageTitle = (p) => tv(p.title) || otherOf(p.title);
const mediaSrc = (v) => (v?.startsWith('/') ? '/public' + v : v); // how the panel itself shows a site picture

const emptyOf = (fields) => Object.fromEntries(fields.map((f) => [f.key, emptyValue(f)]));
const blockDef = (type) => st.S.blocks.find((b) => b.type === type);
const newBlockId = () => {
	const ids = new Set(st.draft.blocks.map((b) => b.id));
	let n = 1;
	while (ids.has(`b${n}`)) n++;
	return `b${n}`;
};

// Writes the draft for the preview after a pause; reloadAfter: the change isn't only words, render the page again.
let draftTimer;
let draftReload = false;
function scheduleDraft(reloadAfter, wait = reloadAfter ? 200 : 500) {
	draftReload ||= reloadAfter;
	clearTimeout(draftTimer);
	draftTimer = setTimeout(async () => {
		const again = draftReload;
		draftReload = false;
		try {
			await api('POST', 'draft', { slug: st.sel, page: st.draft });
		} catch (e) {
			return toast(e.message, true);
		}
		if (again && frame()) reloadFrame();
	}, wait);
}
// Words on the page: shown live, no reload. Anything else: the preview is rendered again.
const textChange = (key, value) => {
	touch();
	post({ type: 'update', key, value });
	scheduleDraft(false);
};
const structChange = (wait) => {
	touch();
	scheduleDraft(true, wait);
};
const redraw = () => {
	structChange();
	render();
};

// Every translated text of the page's blocks in the language being edited, keyed by where it lives
// ("b3.items.0.title"), so the preview can find it and the panel can open it.
function blockTexts() {
	const out = {};
	const walk = (fields, obj, path) => {
		for (const f of fields) {
			const p = `${path}.${f.key}`;
			if (f.type === 'list') (obj[f.key] ?? []).forEach((it, i) => walk(f.fields, it, `${p}.${i}`));
			else if (['text', 'textarea', 'html'].includes(f.type)) out[p] = tv(obj[f.key]);
		}
	};
	for (const b of st.draft?.blocks ?? []) walk(blockDef(b.type)?.fields ?? [], b, b.id);
	return out;
}

// One field of a block (or of a list item inside it). key: where it lives, as the preview names it.
function blockField(f, obj, key) {
	const lang = st.lang;
	const missingHere = I18N.includes(f.type) && f.type !== 'tags' && !String(tv(obj[f.key]) ?? '').trim() && !!String(otherOf(obj[f.key]) ?? '').trim();
	const label = h('span', {}, f.label, missingHere && missing());
	const focus = () => post({ type: 'select', key });
	const hint = f.hint && h('span.hint', {}, f.hint);
	let input;
	if (['text', 'textarea', 'html', 'url'].includes(f.type)) {
		const v = String(tv(obj[f.key]));
		const attrs = {
			value: v,
			'data-key': key,
			placeholder: String(otherOf(obj[f.key])),
			onfocus: focus,
			oninput: (e) => {
				setT(obj, f.key, e.target.value);
				if (f.type === 'url') {
					touch();
					scheduleDraft(false);
				} else textChange(key, e.target.value);
			}
		};
		input =
			f.type === 'text' || f.type === 'url'
				? h('input', { ...attrs, type: 'text' })
				: h('textarea', { ...attrs, rows: Math.min(8, Math.max(2, Math.ceil(v.length / 70))) });
	} else if (f.type === 'markdown') {
		// The post editor, pointed at this field.
		const proxy = {
			get body() { return tv(obj[f.key]); },
			set body(v) { setT(obj, f.key, v); structChange(700); }
		};
		input = mdEditor(proxy);
	} else if (f.type === 'image') {
		input = imageField(obj, f.key);
	} else if (f.type === 'tags') {
		const cur = obj[f.key];
		const words = Array.isArray(cur) ? cur : cur?.[lang] ?? [];
		const others = Array.isArray(cur) ? [] : cur?.[otherLang(lang)] ?? [];
		input = h('input', {
			value: words.join(', '),
			'data-key': key,
			placeholder: others.join(', '),
			onchange: (e) => {
				if (!isI18n(obj[f.key])) obj[f.key] = { es: obj[f.key] ?? [], en: obj[f.key] ?? [] };
				obj[f.key][lang] = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
				structChange();
			}
		});
	} else if (f.type === 'select') {
		input = select(f.options, obj[f.key], (v) => { obj[f.key] = v; redraw(); });
	} else if (f.type === 'game') {
		input = select(gameOptions(), obj[f.key], (v) => { obj[f.key] = v; structChange(); });
	} else if (f.type === 'bool') {
		return h(
			'label.check',
			{},
			h('input', { type: 'checkbox', checked: !!obj[f.key], onchange: (e) => { obj[f.key] = e.target.checked; structChange(); } }),
			f.label,
			hint
		);
	} else if (f.type === 'list') {
		return listField(f, obj, key);
	} else {
		input = h('input', { value: obj[f.key] ?? '', 'data-key': key, onfocus: focus, onchange: (e) => { obj[f.key] = e.target.value; structChange(); } });
	}
	return h('label', { className: f.type === 'markdown' ? 'md-field' : '' }, label, input, hint);
}

// A picture: from the library, uploaded, or a link; its size is measured and kept so the page doesn't jump.
function imageField(obj, key) {
	const v = String(tv(obj[key]));
	const setUrl = (url) => {
		setT(obj, key, url);
		if (!url) return redraw();
		const probe = new Image();
		const currentLang = st.lang; // the language may change while the picture loads
		probe.onload = () => {
			obj[`${key}Size`] = { ...(obj[`${key}Size`] ?? {}), [currentLang]: [probe.naturalWidth, probe.naturalHeight] };
			redraw();
		};
		probe.onerror = () => {
			toast('No pude abrir esa imagen; quedó el link igual', true);
			redraw();
		};
		probe.src = mediaSrc(url);
	};
	return h(
		'div.img-field',
		{},
		v ? h('img', { src: mediaSrc(v), alt: '' }) : h('div.ph', {}, otherOf(obj[key]) ? 'Usa la del otro idioma' : 'Sin imagen'),
		h(
			'div',
			{ style: 'display:flex;flex-direction:column;gap:6px;flex:1;min-width:0' },
			h('input', { value: v, placeholder: '/media/… o https://…', 'aria-label': 'Dirección de la imagen', onchange: (e) => setUrl(e.target.value.trim()) }),
			h(
				'div.bar',
				{},
				h('button', { type: 'button', onclick: async () => { const url = await pickMedia(); if (url) setUrl(url); } }, 'Elegir o subir…'),
				v && h('button.link', { type: 'button', onclick: () => setUrl('') }, 'Quitar')
			)
		)
	);
}

function listField(f, obj, key) {
	const items = (obj[f.key] ??= []);
	const swap = (i, j) => {
		[items[i], items[j]] = [items[j], items[i]];
		redraw();
	};
	return h(
		'fieldset.list-field',
		{},
		h('legend', {}, f.label),
		items.map((it, i) =>
			h(
				'div.list-item',
				{},
				h(
					'div.bar',
					{},
					h('span.hint.grow', {}, `${i + 1}`),
					h('button', { type: 'button', disabled: i === 0, 'aria-label': 'Subir', onclick: () => swap(i - 1, i) }, '↑'),
					h('button', { type: 'button', disabled: i === items.length - 1, 'aria-label': 'Bajar', onclick: () => swap(i + 1, i) }, '↓'),
					h('button', { type: 'button', 'aria-label': 'Duplicar', title: 'Duplicar', onclick: () => { items.splice(i + 1, 0, clone(it)); redraw(); } }, '⧉'),
					h('button.link', { type: 'button', onclick: () => { items.splice(i, 1); redraw(); } }, 'Quitar')
				),
				f.fields.map((sub) => blockField(sub, it, `${key}.${i}.${sub.key}`))
			)
		),
		h('div', {}, h('button', { type: 'button', onclick: () => { items.push(emptyOf(f.fields)); redraw(); } }, `+ ${f.label.replace(/s$/, '').toLowerCase()}`))
	);
}

// The block picker: the library by group, each with what it's for.
function pickBlock() {
	return new Promise((done) => {
		const dlg = h('dialog.picker', {
			onclose: () => {
				dlg.remove();
				done(dlg.returnValue || null);
			}
		});
		const groups = [...new Set(st.S.blocks.map((b) => b.group))];
		dlg.append(
			h('div.bar', {}, h('strong.grow', {}, 'Agregar un bloque'), h('button', { onclick: () => dlg.close() }, 'Cancelar')),
			...groups.flatMap((g) => [
				h('div.group', { style: 'padding:12px 0 6px' }, g),
				h(
					'div.grid.blocks-grid',
					{},
					st.S.blocks
						.filter((b) => b.group === g)
						.map((b) => h('button.thumb.block-pick', { onclick: () => dlg.close(b.type) }, h('strong', {}, b.label), b.help && h('span.hint', {}, b.help)))
				)
			])
		);
		document.body.append(dlg);
		dlg.showModal();
	});
}
async function addBlock(at) {
	const type = await pickBlock();
	if (!type) return;
	const b = { id: newBlockId(), type, ...emptyOf(blockDef(type).fields) };
	st.draft.blocks.splice(at, 0, b);
	st.openBlock = b.id;
	redraw();
	document.querySelector(`[data-blk="${b.id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
// The preview asked for a block, or a text inside one: open it here.
function openFromPreview(id, key) {
	if (st.view !== 'pages' || !st.draft?.blocks?.some((b) => b.id === id)) return;
	st.full = false;
	st.openBlock = id;
	render();
	const input = key && document.querySelector(`[data-key="${CSS.escape(key)}"]`);
	const card = document.querySelector(`[data-blk="${id}"]`);
	(input ?? card)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
	input?.focus({ preventScroll: true });
}

export async function newPage(title = '', data = {}) {
	if (!leave()) return;
	const res = await promptSlug({
		title: 'Nueva página',
		label: 'Título de la página',
		initial: title,
		prefix: `/${st.lang}/`,
		validate: (_, slug) => (st.S.pages[slug] || st.S.reserved.includes(slug) ? `Ya existe /${slug}/ o está reservada.` : '')
	});
	if (!res) return;
	const { value, slug } = res;
	const hero = { id: 'b1', type: 'hero', ...emptyOf(blockDef('hero').fields), layout: 'stacked', side: 'none', title: { es: value, en: '' } };
	const draft = { isNew: true, title: { es: value, en: '' }, description: { es: '', en: '' }, project: '', image: '', draft: true, ...data, blocks: [hero] };
	openNew('pages', slug, draft, { openBlock: 'b1' });
	scheduleDraft(true, 0);
}

function listPane() {
	const S = st.S;
	const slugs = Object.keys(S.pages).filter((s) => s !== 'home').sort();
	const item = (slug, name, extra) =>
		h(
			'button.item',
			{ 'aria-current': String(st.sel === slug), onclick: () => navigate('pages', slug) },
			h('span', { style: 'min-width:0' }, h('div.t', {}, name), h('div.s', {}, slug === 'home' ? '/' : `/${slug}/`, extra))
		);
	return h(
		'div.list',
		{},
		h('div.list-head', {}, h('button.primary', { onclick: () => newPage() }, '+ Nueva página')),
		S.pages.home && item('home', 'Inicio', null),
		slugs.map((s) =>
			item(s, pageTitle(S.pages[s]) || s, [S.pages[s].draft && h('span.tag.off', {}, 'borrador'), h('span.tag', {}, `${S.pages[s].blocks?.length ?? 0} bloques`)])
		),
		st.draft?.isNew && item(st.sel, pageTitle(st.draft), h('span.tag.off', {}, 'sin guardar'))
	);
}

function blockCard(b, i) {
	const draft = st.draft;
	const def = blockDef(b.type) ?? { label: b.type, fields: [] };
	const open = st.openBlock === b.id;
	const firstText = def.fields.find((f) => ['text', 'html'].includes(f.type) && tv(b[f.key]));
	const summary = firstText ? tv(b[firstText.key]).replace(/<[^>]+>/g, '') : '';
	const move = (j) => {
		[draft.blocks[i], draft.blocks[j]] = [draft.blocks[j], draft.blocks[i]];
		redraw();
	};
	const toggle = () => {
		st.openBlock = open ? null : b.id;
		render();
		if (!open) post({ type: 'block', id: b.id });
	};
	const duplicate = () => {
		const c = { ...clone(b), id: newBlockId() };
		draft.blocks.splice(i + 1, 0, c);
		st.openBlock = c.id;
		redraw();
	};
	const remove = () => {
		if (!confirm(`¿Borrar el bloque «${def.label}»?`)) return;
		draft.blocks.splice(i, 1);
		redraw();
	};
	return h(
		'div.blk',
		{ 'data-blk': b.id, className: open ? 'blk open' : 'blk' },
		h(
			'div.blk-head',
			{},
			h('button.blk-toggle', { type: 'button', 'aria-expanded': String(open), onclick: toggle }, h('span.blk-type', {}, def.label), h('span.blk-sum', {}, summary)),
			h('button', { type: 'button', disabled: i === 0, 'aria-label': 'Subir', title: 'Subir', onclick: () => move(i - 1) }, '↑'),
			h('button', { type: 'button', disabled: i === draft.blocks.length - 1, 'aria-label': 'Bajar', title: 'Bajar', onclick: () => move(i + 1) }, '↓'),
			h('button', { type: 'button', 'aria-label': 'Duplicar', title: 'Duplicar', onclick: duplicate }, '⧉'),
			h('button', { type: 'button', 'aria-label': 'Borrar', title: 'Borrar', onclick: remove }, '✕')
		),
		open && h('div.blk-body', {}, def.help && h('p.hint', {}, def.help), def.fields.map((f) => blockField(f, b, `${b.id}.${f.key}`)))
	);
}

function settings(p, isHome) {
	const setImage = (u) => {
		p.image = u;
		redraw();
	};
	return h(
		'details.settings',
		{ open: st.settingsOpen, ontoggle: (e) => (st.settingsOpen = e.target.open) },
		h('summary', {}, 'Ajustes de la página'),
		blockField({ key: 'title', label: 'Título (pestaña del navegador y buscadores)', type: 'text' }, p, 'page.title'),
		blockField({ key: 'description', label: 'Descripción (buscadores y redes)', type: 'textarea' }, p, 'page.description'),
		h(
			'label',
			{},
			'Imagen al compartir',
			h(
				'div.img-field',
				{},
				p.image ? h('img', { src: mediaSrc(p.image), alt: '' }) : h('div.ph', {}, 'La del sitio'),
				h(
					'div',
					{ style: 'display:flex;gap:6px;flex-wrap:wrap' },
					h('button', { type: 'button', onclick: async () => { const u = await pickMedia(); if (u) setImage(u); } }, 'Elegir o subir…'),
					p.image && h('button.link', { type: 'button', onclick: () => setImage('') }, 'Quitar')
				)
			)
		),
		!isHome && field('Proyecto', select(gameOptions(), p.project, (v) => { p.project = v; touch(); }), 'Su ficha linkea a esta página.'),
		!isHome &&
			h(
				'label.check',
				{},
				h('input', { type: 'checkbox', checked: !!p.draft, onchange: (e) => { p.draft = e.target.checked; touch(); } }),
				'Borrador',
				h('span.hint', {}, '(se ve en la vista previa, no se publica)')
			)
	);
}

export const pages = {
	load(sel) {
		if (!st.S.pages[sel]) return null;
		st.openBlock = null;
		const draft = clone(st.S.pages[sel]);
		// The preview renders the scratch file: point it at this page right away.
		queueMicrotask(() => scheduleDraft(true, 0));
		return draft;
	},
	render() {
		const list = listPane();
		const p = st.draft;
		const sel = st.sel;
		if (!p) {
			return {
				list,
				editor: h('div.empty', {}, 'Elegí una página o creá una. Cada página es una lista de bloques: agregalos, ordenalos y editalos; la vista previa muestra los cambios antes de guardar.')
			};
		}
		const lang = st.lang;
		const isHome = sel === 'home';
		const save = async () => {
			const { isNew, ...page } = p;
			await api('PUT', `page/${sel}`, page);
			settle();
			await reload();
			toast('Guardado');
		};
		const renameIt = async () => {
			if (!leave()) return;
			const res = await promptSlug({
				title: 'Cambiar nombre de la página',
				label: 'Nuevo nombre (los links anteriores dejan de andar)',
				initial: sel,
				prefix: `/${lang}/`,
				validate: (_, slug) => (slug !== sel && (st.S.pages[slug] || st.S.reserved.includes(slug)) ? `Ya existe /${slug}/ o está reservada.` : '')
			});
			if (!res || res.slug === sel) return;
			try {
				await api('POST', `rename/pages/${sel}`, { to: res.slug });
				settle(res.slug);
				await reload();
				toast('Renombrado');
			} catch (e) {
				toast(e.message, true);
			}
		};
		const remove = async () => {
			if (!confirm(`¿Borrar la página «${pageTitle(p)}»? Se puede recuperar desde Historial hasta que publiques.`)) return;
			try {
				await api('DELETE', `page/${sel}`);
				settle(null);
				await reload();
			} catch (e) {
				toast(e.message, true);
			}
		};
		const gap = (i) => h('button.blk-add', { type: 'button', onclick: () => addBlock(i), title: 'Insertar un bloque acá' }, '+');
		const editor = h(
			'div.editor',
			{},
			h('div.bar.editor-head', {}, h('h1.grow', {}, isHome ? 'Inicio' : pageTitle(p) || '(sin título)'), h('span.tag', {}, LANGS[lang]), saveButton(save)),
			h(
				'div.bar.hint',
				{},
				h('span', {}, isHome ? `/${lang}/` : `/${lang}/${sel}/`),
				!isHome && !p.isNew && h('button.link', { onclick: renameIt }, 'Cambiar nombre'),
				h('span', {}, st.preview ? '· Hacé clic en un bloque o un texto de la vista previa para editarlo.' : '· Abrí la vista previa para ver los cambios antes de guardar.')
			),
			settings(p, isHome),
			h(
				'div.blks',
				{},
				p.blocks.map((b, i) => [gap(i), blockCard(b, i)]),
				h('button.blk-add.end', { type: 'button', onclick: () => addBlock(p.blocks.length) }, '+ Agregar bloque')
			),
			!isHome && !p.isNew && h('div.danger-zone', {}, h('button.danger', { onclick: remove }, 'Borrar la página'))
		);
		return {
			list,
			editor,
			preview: {
				mode: 'page-draft',
				url: `/${lang}/admin-draft/`,
				texts: blockTexts,
				onSelect: (key) => openFromPreview(key.split('.')[0], key),
				onBlock: (id) => openFromPreview(id),
				// After a reload, keep the block being edited in view.
				onMarked: () => st.openBlock && post({ type: 'block', id: st.openBlock })
			}
		};
	}
};

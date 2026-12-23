// Blog: content/blog/<lang>/<slug>.md, one file per language, the shared fields kept equal in both.
import { st, navigate, openNew, reload, settle, leave, touch, render } from '../state.js';
import { api } from '../api.js';
import { post } from '../preview.js';
import { h, clone, field, slugify, today, fmtDay, toast, LANGS, otherLang, missing } from '../dom.js';
import { set, text, area, mdEditor, saveButton, promptSlug } from '../fields.js';

export const scheduled = (m) => !m.draft && String(m.date ?? '') > today();
const meta = (d) => (d.es ?? d.en).data;

export async function newPost() {
	if (!leave()) return;
	const res = await promptSlug({
		title: 'Nuevo post',
		label: 'Título del post',
		prefix: `/${st.lang}/blog/`,
		validate: (_, slug) => (st.S.blog.some((d) => d.slug === slug) ? `Ya existe /blog/${slug}/.` : '')
	});
	if (!res) return;
	openNew('blog', res.slug, { slug: res.slug, isNew: true, es: { data: { title: res.value, date: today(), description: '', tags: [], draft: true }, body: '' } }, { lang: 'es' });
}

// Live preview: the site's own empty post page (/<lang>/admin-preview/) filled with the rendered text on every change.
let previewTimer;
function sendPreview() {
	clearTimeout(previewTimer);
	previewTimer = setTimeout(async () => {
		const d = st.draft?.[st.lang];
		if (st.view !== 'blog' || !d) return;
		const { html, error } = await api('POST', 'render', { md: d.body ?? '', kind: 'blog', lang: st.lang });
		const m = d.data;
		const line = [m.date && fmtDay(m.date), m.draft && 'Borrador', scheduled(m) && 'Programado'].filter(Boolean).join(' · ');
		const body = error ? `<p style="color:#f27a6b"><strong>Error:</strong> ${error.replace(/</g, '&lt;')}</p>${html ?? ''}` : html;
		post({ title: m.title, meta: line, description: m.description, html: body });
	}, 200);
}

function listPane() {
	const docs = [...st.S.blog].sort((a, b) => String(meta(b).date).localeCompare(String(meta(a).date)));
	return h(
		'div.list',
		{},
		h('div.list-head', {}, h('button.primary', { onclick: newPost }, '+ Nuevo post')),
		docs.map((d) => {
			const m = meta(d);
			return h(
				'button.item',
				{ 'aria-current': String(st.sel === d.slug), onclick: () => navigate('blog', d.slug) },
				h(
					'span',
					{ style: 'min-width:0' },
					h('div.t', {}, m.title),
					h(
						'div.s',
						{},
						String(m.date ?? ''),
						m.draft && h('span.tag.off', {}, 'borrador'),
						scheduled(m) && h('span.tag.on', {}, 'programado'),
						Object.keys(LANGS).map((l) => d[l] && h('span.tag', {}, l))
					)
				)
			);
		}),
		!docs.length && h('div.empty', {}, 'Nada todavía.')
	);
}

export const blog = {
	load(sel) {
		const doc = st.S.blog.find((d) => d.slug === sel);
		return doc ? clone(doc) : null;
	},
	render() {
		const list = listPane();
		const draft = st.draft;
		const lang = st.lang;
		if (!draft) return { list, editor: h('div.empty', {}, 'Elegí un post o creá uno.') };
		if (!draft[lang]) {
			const other = otherLang(lang);
			const create = () => {
				draft[lang] = { data: { ...clone(draft[other].data), title: '', description: '' }, body: '' };
				touch();
				render();
			};
			return {
				list,
				editor: h(
					'div.editor',
					{},
					h('h1', {}, draft[other].data.title),
					h('p', {}, `No tiene versión en ${LANGS[lang]}.`, missing()),
					h('div', {}, h('button.primary', { onclick: create }, `Crear la versión en ${LANGS[lang]}`))
				)
			};
		}
		const d = draft[lang];
		// Date, tags and draft are the same post in both languages.
		const shared = (k, v) => {
			for (const l of Object.keys(LANGS)) if (draft[l]) draft[l].data[k] = v;
			touch();
			sendPreview();
		};
		const save = async () => {
			await api('PUT', `blog/${draft.slug}`, { es: draft.es, en: draft.en });
			settle();
			await reload();
			toast('Guardado');
		};
		const renameIt = async () => {
			if (!leave()) return;
			const res = await promptSlug({
				title: 'Cambiar nombre del post',
				label: 'Nuevo nombre (los links anteriores dejan de andar)',
				initial: draft.slug,
				prefix: `/${lang}/blog/`,
				validate: (_, slug) => (slug !== draft.slug && st.S.blog.some((x) => x.slug === slug) ? `Ya existe /blog/${slug}/.` : '')
			});
			if (!res || res.slug === draft.slug) return;
			try {
				await api('POST', `rename/blog/${draft.slug}`, { to: res.slug });
				settle(res.slug);
				await reload();
				toast('Renombrado');
			} catch (e) {
				toast(e.message, true);
			}
		};
		const remove = async (oneLang) => {
			if (!confirm(oneLang ? `¿Borrar la versión en ${LANGS[lang]}?` : `¿Borrar «${d.data.title}» en todos los idiomas?`)) return;
			try {
				await api('DELETE', oneLang ? `blog/${draft.slug}?lang=${lang}` : `blog/${draft.slug}`);
				settle(oneLang ? draft.slug : null);
				await reload();
			} catch (e) {
				toast(e.message, true);
			}
		};
		const live = (input) => {
			input.addEventListener('input', sendPreview);
			return input;
		};
		const title = text(d.data, 'title', {
			oninput: (e) => {
				set(d.data, 'title', e.target.value);
				document.querySelector('.editor h1').textContent = e.target.value;
			}
		});
		const editor = h(
			'div.editor',
			{},
			h('div.bar.editor-head', {}, h('h1.grow', {}, d.data.title || '(sin título)'), saveButton(save)),
			h(
				'div.bar.hint',
				{},
				h('span', {}, `/${lang}/blog/${draft.slug}/`),
				h('span.tag', {}, LANGS[lang]),
				draft.isNew ? h('span', {}, '· nuevo, todavía sin guardar') : h('button.link', { onclick: renameIt }, 'Cambiar nombre')
			),
			field('Título', live(title)),
			field('Bajada', live(area(d.data, 'description', { rows: 2 })), 'Debajo del título y en buscadores y redes.'),
			h(
				'div.two',
				{},
				field(
					'Fecha',
					h('input', { type: 'date', value: String(d.data.date ?? '').slice(0, 10), onchange: (e) => { shared('date', e.target.value); render(); } }),
					scheduled(d.data)
						? `Programado: sale el ${fmtDay(d.data.date)}, con el deploy diario de las 6:00 (hora argentina). Publicalo antes.`
						: 'Con una fecha futura, el post queda programado.'
				),
				field(
					'Tags',
					h('input', {
						value: (d.data.tags ?? []).join(', '),
						onchange: (e) => shared('tags', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))
					}),
					'Separados por comas.'
				)
			),
			h(
				'label.check',
				{},
				h('input', { type: 'checkbox', checked: !!d.data.draft, onchange: (e) => { shared('draft', e.target.checked); render(); } }),
				'Borrador',
				h('span.hint', {}, '(solo se ve en la vista previa, no se publica)')
			),
			mdEditor(d, sendPreview),
			!draft.isNew &&
				h(
					'div.bar.danger-zone',
					{},
					draft.es && draft.en && h('button.danger', { onclick: () => remove(true) }, `Borrar versión en ${LANGS[lang]}`),
					h('button.danger', { onclick: () => remove(false) }, 'Borrar todo')
				)
		);
		return { list, editor, preview: { mode: 'blog-live', url: `/${lang}/admin-preview/`, onReady: sendPreview } };
	}
};

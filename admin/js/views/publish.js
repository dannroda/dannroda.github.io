// Publish: bring store data, check the build, and commit and push content/ and public/.
import { st, navigate, runBusy } from '../state.js';
import { api } from '../api.js';
import { h, field, toast, fmtDay } from '../dom.js';
import { pageTitle } from './pages.js';
import { scheduled } from './blog.js';
import { fileName } from './history.js';

// What's worth a look before publishing; none of it blocks.
function warnings() {
	const S = st.S;
	const w = [];
	for (const [slug, p] of Object.entries(S.pages)) {
		const name = slug === 'home' ? 'Inicio' : `Página «${pageTitle(p) || slug}»`;
		const open = () => navigate('pages', slug);
		if (p.draft) w.push([`${name}: es borrador, no se publica`, open]);
		// Translated texts filled in one language only, anywhere in its blocks.
		let half = 0;
		const walk = (o) => {
			if (Array.isArray(o)) return o.forEach(walk);
			if (!o || typeof o !== 'object') return;
			if ('es' in o && 'en' in o && typeof o.es === 'string') {
				if (!!o.es.trim() !== !!o.en.trim()) half++;
				return;
			}
			Object.values(o).forEach(walk);
		};
		walk(p.blocks);
		if (half) w.push([`${name}: ${half} texto(s) en un solo idioma`, open]);
	}
	for (const d of S.blog) {
		const m = (d.es ?? d.en).data;
		const name = `Post «${m.title}»`;
		const open = () => navigate('blog', d.slug);
		if (!d.es || !d.en) w.push([`${name}: solo en ${d.es ? 'español' : 'inglés'}`, open]);
		if (m.draft) w.push([`${name}: es borrador, no se publica`, open]);
		else if (scheduled(m)) w.push([`${name}: programado para el ${fmtDay(m.date)}`, open]);
	}
	for (const g of S.games) {
		const o = g.own;
		if (o.show === 'hidden') continue;
		for (const [k, label] of [['summary', 'texto propio'], ['role', 'rol']]) {
			const es = o[k]?.es?.trim();
			const en = o[k]?.en?.trim();
			if (!!es !== !!en) w.push([`«${g.store.title}»: ${label} solo en ${es ? 'español' : 'inglés'}`, () => navigate('games', g.slug)]);
		}
	}
	return w;
}

// A sync, check or publish: one at a time; while it runs every button here is off and the panel won't write.
const runIt = (label, path, body) => () =>
	runBusy(label, async () => {
		try {
			const r = await api('POST', path, typeof body === 'function' ? body() : body, { force: true });
			st.lastLog = r.log;
			toast(r.ok ? `${label}: listo` : `${label}: falló, mirá el registro`, !r.ok);
		} catch (err) {
			toast(err.message, true);
		}
	});

export const publish = {
	render() {
		const S = st.S;
		const busy = !!st.busy;
		const label = (l, idle = l) => (st.busy === l ? `${l}…` : idle);
		const msg = h('input', { placeholder: 'content: update from admin', 'aria-label': 'Mensaje del commit', disabled: busy });
		const warn = warnings();
		const editor = h(
			'div.editor',
			{},
			h('h1', {}, 'Publicar'),
			h(
				'fieldset',
				{},
				h('legend', {}, 'Datos de las tiendas'),
				h('span.hint', {}, 'Trae títulos, imágenes y textos de Steam, itch.io, GitHub y el Asset Library, y las wikis; saca lo que quitaste de la lista. También corre solo en cada deploy y todos los días.'),
				h('div', {}, h('button', { disabled: busy, onclick: runIt('Traer datos de las tiendas', 'sync') }, label('Traer datos de las tiendas')))
			),
			h(
				'fieldset',
				{},
				h('legend', {}, `Para revisar (${warn.length})`),
				warn.length
					? h('ul', { style: 'margin:0;padding-left:1.2em' }, warn.map(([t, open]) => h('li', {}, h('button.link', { onclick: open }, t))))
					: h('span.hint', {}, 'Nada: todo traducido y sin borradores.')
			),
			h(
				'fieldset',
				{},
				h('legend', {}, `Cambios sin publicar (${S.changes.length})`),
				S.changes.length
					? h(
							'div',
							{},
							S.changes.map((l) => {
								const status = l.slice(0, 2).trim()[0] ?? 'M';
								const path = l.slice(3).split(' -> ').at(-1);
								return h(
									'div.change',
									{},
									h('div.bar', {}, h('span.tag', {}, status), h('span.grow', { title: path }, fileName(path), h('div.hint', {}, path)))
								);
							})
						)
					: h('span.hint', {}, 'Todo publicado.'),
				field('Mensaje', msg),
				h(
					'div.bar',
					{},
					h('button.primary', { disabled: busy || !S.changes.length, onclick: runIt('Publicar', 'publish', () => ({ message: msg.value })) }, label('Publicar')),
					h('button', { disabled: busy, onclick: runIt('Comprobar', 'check') }, label('Comprobar', 'Comprobar sin publicar'))
				),
				h(
					'span.hint',
					{},
					'Primero compila el sitio entero; si algo falla (un dato roto, un shortcode mal escrito) no publica nada y muestra el error. Si anda, hace commit de content/ y public/ y lo sube a main; el sitio se actualiza en unos minutos.'
				)
			),
			st.lastLog && h('fieldset', {}, h('legend', {}, 'Registro'), h('pre.log', {}, st.lastLog))
		);
		return { list: h('div.list', {}, h('div.empty', {}, 'Guardar escribe los archivos en tu equipo. Publicar los sube.')), editor };
	}
};

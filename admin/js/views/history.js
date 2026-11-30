// History: every published change to the content, and what isn't published yet, each file undoable.
import { st, navigate, reload, render } from '../state.js';
import { api } from '../api.js';
import { h, toast } from '../dom.js';
import { pageTitle } from './pages.js';

const ST = { M: 'Cambiado', A: 'Nuevo', D: 'Borrado', R: 'Renombrado', '?': 'Nuevo' };

// "content/games/fracas.json" -> "Fracas · tu ficha": what a file is, in the panel's words.
export function fileName(p) {
	const S = st.S;
	const game = (slug) => S.games.find((g) => g.slug === slug)?.store.title ?? slug;
	const post = (slug) => {
		const d = S.blog.find((x) => x.slug === slug);
		return (d?.es ?? d?.en)?.data.title;
	};
	let m;
	if ((m = p.match(/^content\/games\/(.+)\.json$/))) return `${game(m[1])} · tu ficha`;
	if ((m = p.match(/^content\/store\/(.+)\.json$/))) return `${game(m[1])} · datos de la tienda`;
	if ((m = p.match(/^public\/games\/([^/]+)\/(.+)$/))) return `${game(m[1])} · imagen ${m[2]}`;
	if ((m = p.match(/^content\/blog\/(es|en)\/(.+)\.md$/))) return `Post «${post(m[2]) || m[2]}» (${m[1]})`;
	if ((m = p.match(/^content\/pages\/(.+)\.json$/))) return m[1] === 'home' ? 'Página de inicio' : `Página «${(S.pages[m[1]] && pageTitle(S.pages[m[1]])) || m[1]}»`;
	if ((m = p.match(/^public\/media\/(.+)$/))) return `Medios · ${m[1]}`;
	const fixed = { 'content/texts.json': 'Textos del sitio', 'content/sources.json': 'Lista de juegos y proyectos', 'content/profile.json': 'Links de contacto' };
	return fixed[p] ?? p;
}

function diffView(text) {
	if (/^Binary files/m.test(text)) return h('p.hint', {}, 'Archivo binario (una imagen): no hay texto que comparar.');
	const lines = text.split('\n').filter((l) => !/^(diff --git|index |--- |\+\+\+ |new file mode|deleted file mode)/.test(l));
	const cls = (l) => (l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : l.startsWith('@@') ? 'hunk' : '');
	return h('pre.log.diff', {}, lines.map((l) => h('span', { className: cls(l) }, l + '\n')));
}

async function loadHistory() {
	try {
		st.history = await api('GET', 'history');
	} catch (e) {
		st.history = [];
		toast(e.message, true);
	}
	if (st.view === 'history') render();
}

const when = (d) => new Date(d).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });

export const history = {
	enter() {
		if (!st.history) loadHistory();
	},
	render() {
		if (!st.history) return { list: h('div.list'), editor: h('div.empty', {}, 'Leyendo el historial…') };
		const commits = st.history.filter((c) => st.showBots || !c.bot);
		// Unpublished changes: git status lines like " M path", "?? path", "R  old -> new".
		const local = st.S.changes.map((l) => ({ status: l.slice(0, 2).trim()[0] ?? 'M', path: l.slice(3).split(' -> ').at(-1) }));
		const list = h(
			'div.list',
			{},
			h(
				'div.list-head',
				{},
				h(
					'label.check',
					{},
					h('input', { type: 'checkbox', checked: st.showBots, onchange: (e) => { st.showBots = e.target.checked; render(); } }),
					h('span.hint', {}, 'Mostrar las sincronizaciones automáticas de las tiendas')
				)
			),
			h(
				'button.item',
				{ 'aria-current': String(st.sel === 'local'), onclick: () => navigate('history', 'local') },
				h('span', {}, h('div.t', {}, 'Sin publicar'), h('div.s', {}, local.length ? `${local.length} archivo(s)` : 'nada'))
			),
			commits.map((c) =>
				h(
					'button.item',
					{ 'aria-current': String(st.sel === c.sha), onclick: () => navigate('history', c.sha) },
					h(
						'span',
						{ style: 'min-width:0' },
						h('div.t', {}, c.message),
						h('div.s', {}, when(c.date), c.bot && h('span.tag', {}, 'automático'), ` · ${c.files.length} archivo(s)`)
					)
				)
			)
		);
		const c = st.sel === 'local' ? { sha: null, message: 'Cambios sin publicar', files: local } : st.history.find((x) => x.sha === st.sel);
		if (!c) {
			return {
				list,
				editor: h('div.empty', {}, 'Cada vez que publicás (o la sincronización diaria trae datos nuevos) queda un cambio acá. Podés ver qué cambió en cada archivo y deshacerlo.')
			};
		}
		const undo = async (paths, what) => {
			const ask = c.sha
				? `¿Deshacer ${what}? Los archivos vuelven a como estaban antes de este cambio (lo que cambió después, se pisa). Después hay que publicar.`
				: `¿Descartar ${what}? Vuelve a como está publicado.`;
			if (!confirm(ask)) return;
			try {
				await api('POST', 'restore', { sha: c.sha, path: paths });
				await reload();
				loadHistory();
				toast(c.sha ? 'Deshecho. Publicá para que llegue al sitio.' : 'Descartado');
			} catch (e) {
				toast(e.message, true);
			}
		};
		const row = (f) => {
			const box = h('div');
			let open = false;
			const toggle = async () => {
				open = !open;
				if (!open) return box.replaceChildren();
				try {
					const { text } = await api('POST', 'diff', { sha: c.sha, path: f.path });
					box.replaceChildren(diffView(text));
				} catch (e) {
					toast(e.message, true);
				}
			};
			return h(
				'div.change',
				{},
				h(
					'div.bar',
					{},
					h('span.tag', {}, ST[f.status] ?? f.status),
					h('span.grow', { title: f.path }, fileName(f.path), h('div.hint', {}, f.path)),
					h('button', { onclick: toggle }, 'Ver cambios'),
					h('button.danger', { onclick: () => undo([f.path], `el cambio en «${fileName(f.path)}»`) }, c.sha ? 'Deshacer' : 'Descartar')
				),
				box
			);
		};
		const editor = h(
			'div.editor',
			{},
			h('h1.msg', {}, c.message),
			c.sha && h('p.hint', {}, `${when(c.date)} · ${c.author} · ${c.sha.slice(0, 7)}`),
			c.files.length
				? [
						c.files.map(row),
						c.files.length > 1 &&
							h(
								'div',
								{},
								h(
									'button.danger',
									{ onclick: () => undo(c.files.map((f) => f.path), c.sha ? 'todo este cambio' : 'todos los cambios sin publicar') },
									c.sha ? 'Deshacer todo este cambio' : 'Descartar todo'
								)
							)
					]
				: h('p.hint', {}, 'Todo publicado.')
		);
		return { list, editor };
	}
};

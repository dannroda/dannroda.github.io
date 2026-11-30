// The admin panel: draws the current screen from `st` and wires the global keys. Screens live in views/, the state and
// its transitions in state.js, the preview pane in preview.js.
import { st, setup, navigate, reload, setLang, togglePreview, setFull, setSide } from './state.js';
import { show as showPreview } from './preview.js';
import { h, $, LANGS, stored } from './dom.js';
import { games } from './views/games.js';
import { blog } from './views/blog.js';
import { pages } from './views/pages.js';
import { media } from './views/media.js';
import { site } from './views/site.js';
import { history } from './views/history.js';
import { publish } from './views/publish.js';

const views = { games, blog, pages, media, site, history, publish };
const menu = [
	['games', 'Juegos y proyectos', '▦'],
	['blog', 'Blog', '✎'],
	['pages', 'Páginas', '▤'],
	['media', 'Medios', '▣'],
	['site', 'Sitio', '⚙'],
	['history', 'Historial', '↺'],
	['publish', 'Publicar', '⇪']
];

// Collapsed, the menu is a strip of icons; each keeps its name as a tooltip and for screen readers.
function nav(hasPreview) {
	const tip = (l) => (st.navMin ? l : '');
	const previewLabel = st.preview ? 'Ocultar vista previa' : 'Vista previa';
	const collapseLabel = st.navMin ? 'Mostrar el menú' : 'Achicar el menú';
	return h(
		'nav',
		{},
		h('div.brand', {}, 'dann'),
		menu.map(([v, l, ico]) =>
			h(
				'button',
				{ 'aria-current': String(st.view === v), 'aria-label': l, title: tip(l), disabled: !!st.busy && st.view !== v, onclick: () => navigate(v) },
				h('span.ico', { 'aria-hidden': 'true' }, ico),
				h('span.lbl.grow', {}, l),
				v === 'publish' && st.S.changes.length ? h('span.badge', { title: 'Cambios sin publicar' }, st.S.changes.length) : null
			)
		),
		h('div.grow'),
		h(
			'div.seg.langs',
			{ role: 'radiogroup', 'aria-label': 'Idioma que editás' },
			Object.entries(LANGS).map(([l, n]) =>
				h('label', { title: `Editar en ${n}` }, h('input', { type: 'radio', name: 'lang', 'aria-label': n, checked: st.lang === l, onchange: () => setLang(l) }), l.toUpperCase())
			)
		),
		hasPreview &&
			h(
				'button',
				{ 'aria-pressed': String(st.preview), 'aria-label': previewLabel, title: tip(previewLabel), onclick: togglePreview },
				h('span.ico', { 'aria-hidden': 'true' }, '◧'),
				h('span.lbl', {}, previewLabel)
			),
		h(
			'a',
			{ href: st.S.site, target: '_blank', style: 'padding:8px 14px', 'aria-label': 'Abrir el sitio', title: tip('Abrir el sitio') },
			h('span.ico', { 'aria-hidden': 'true' }, '↗'),
			h('span.lbl', {}, 'Abrir el sitio ↗')
		),
		h(
			'button.nav-collapse',
			{ 'aria-label': collapseLabel, title: collapseLabel, onclick: () => setSide('navMin', !st.navMin) },
			h('span.ico', { 'aria-hidden': 'true' }, '»'),
			h('span.lbl', {}, '« Achicar')
		)
	);
}

// Scroll positions survive a redraw of the same item (a field change, a block opened), not a move to another one.
let shown = '';
function render() {
	const app = $('#app');
	const { list, editor, preview: spec } = views[st.view].render();
	// Only screens with a page of the site to show get the pane (and its button).
	const hasPreview = !!spec && spec.mode !== 'none';
	const visible = st.preview && hasPreview;
	const full = st.full && visible;
	const listLabel = st.listMin ? 'Mostrar la lista' : 'Ocultar la lista';
	const main = h(
		'main',
		{},
		h('button.list-toggle', { 'aria-label': listLabel, title: listLabel, 'aria-expanded': String(!st.listMin), onclick: () => setSide('listMin', !st.listMin) }, st.listMin ? '›' : '‹'),
		editor
	);
	const key = `${st.view}/${st.sel}`;
	const keep = key === shown ? [app.querySelector('main')?.scrollTop, app.querySelector('.list')?.scrollTop] : [0, 0];
	shown = key;
	const pane = showPreview(spec ?? { mode: 'none' }, visible);
	app.className = 'app' + (visible ? ' preview' : '') + (full ? ' full' : '') + (st.navMin ? ' nav-min' : '') + (st.listMin ? ' list-min' : '');
	const parts = [nav(hasPreview), list, main];
	if (!app.children.length) app.append(...parts, pane);
	else parts.forEach((el, i) => app.children[i].replaceWith(el));
	main.scrollTop = keep[0] ?? 0;
	list.scrollTop = keep[1] ?? 0;
	if (st.dirty) $('#save')?.classList.add('dirty');
}

setup(views, render);

addEventListener('beforeunload', (e) => {
	if (st.dirty) e.preventDefault();
});
addEventListener('keydown', (e) => {
	if ((e.ctrlKey || e.metaKey) && e.key === 's') {
		e.preventDefault();
		$('#save')?.click();
	}
	if (e.key === 'Escape' && st.full) setFull(false);
});

const pw = Number(stored('pw', 0));
if (pw) $('#app').style.setProperty('--pw', `min(${pw}px, calc(100vw - var(--nav-w) - var(--list-w) - 320px))`);
reload().catch((e) => {
	document.body.textContent = `No pude leer el contenido: ${e.message}`;
});

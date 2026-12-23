// The preview pane: the site, running beside the panel (npm run admin starts it), in an iframe. Built once and only
// pointed elsewhere, so clicking around doesn't reload the same page.
//
// Each screen says what the pane shows with a spec { mode, url, ...handlers }:
//   none          no pane (and no button for it)
//   readonly      a page of the site, as saved (a game's page, /links/)
//   texts-visual  a page of the site whose interface texts are edited here: click one there, its field opens here
//   page-draft    a block page as edited, unsaved (/<lang>/admin-draft/, rendered from .astro/admin-draft.json)
//   blog-live     the empty post page (/<lang>/admin-preview/) filled with the rendered Markdown on every keystroke
// Handlers a spec may bring: texts() -> {key: text} to outline in the page, onSelect(key), onBlock(id), onMarked(keys),
// onReady() (the live page asks to be filled).
import { st, setFull, setPreviewDevice } from './state.js';
import { h, $, store } from './dom.js';

let pane = null;
let spec = { mode: 'none' };

const iframe = () => pane?.querySelector('iframe');
// The page inside the pane, to post to; null while the pane is hidden.
export const frame = () => (pane && !pane.hidden ? iframe().contentWindow : null);
export const post = (msg) => frame()?.postMessage(msg, st.S.site);

// Width: dragged from the pane's left edge and remembered; null goes back to half and half.
export function setPaneWidth(px) {
	const app = $('#app');
	// Capped by the window, so a width saved on a big screen never squeezes the editor on a smaller one.
	if (px) app.style.setProperty('--pw', `min(${px}px, calc(100vw - var(--nav-w) - var(--list-w) - 320px))`);
	else app.style.removeProperty('--pw');
	store('pw', px ? String(px) : null);
}
function dragPane(e) {
	e.preventDefault();
	const app = $('#app');
	app.classList.add('dragging');
	// Leave the editor at least 320px; the preview at least 320px.
	const side = $('nav').offsetWidth + ($('.list')?.offsetWidth ?? 0);
	const move = (ev) => setPaneWidth(Math.round(Math.min(innerWidth - side - 320, Math.max(320, innerWidth - ev.clientX))));
	const up = () => {
		app.classList.remove('dragging');
		removeEventListener('pointermove', move);
		removeEventListener('pointerup', up);
	};
	addEventListener('pointermove', move);
	addEventListener('pointerup', up);
}

function build() {
	pane = h(
		'div.preview-pane',
		{},
		h('div.grip', { title: 'Arrastrá para cambiar el ancho (doble clic: mitad y mitad)', onpointerdown: dragPane, ondblclick: () => setPaneWidth(null) }),
		h(
			'div.bar',
			{},
			h('span.grow'),
			h(
				'div.viewport-btns',
				{ role: 'group', 'aria-label': 'Tamaño de vista previa' },
				h('button', { type: 'button', 'data-vp': 'desktop', onclick: () => setPreviewDevice('desktop') }, 'Desktop'),
				h('button', { type: 'button', 'data-vp': 'mobile', onclick: () => setPreviewDevice('mobile') }, 'Mobile')
			),
			h('button.link.pane-full', { onclick: () => setFull(!st.full) }),
			h('button.link', { onclick: reloadFrame }, 'Recargar')
		),
		h('div.preview-frame-wrap', {}, h('iframe', { title: 'Vista previa' }))
	);
	return pane;
}

export function reloadFrame() {
	const f = iframe();
	if (f) f.src = f.src;
}

// Sends the screen's texts to outline (or none, which takes the outlines off).
export function sendTexts() {
	if (!frame()) return;
	st.onPage = null;
	post({ type: 'edit', texts: spec.texts?.() ?? {}, blocks: spec.mode === 'page-draft' });
}

// Points the pane at what the current screen shows. Returns the pane element, built on first use.
export function show(next, visible) {
	pane ??= build();
	pane.querySelector('.pane-full').textContent = st.full ? '⤡ Volver al editor' : '⤢ Ancho completo';
	pane.classList.toggle('mobile', st.previewDevice === 'mobile');
	pane.querySelectorAll('[data-vp]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vp === st.previewDevice)));
	pane.hidden = !visible;
	spec = visible ? next : { mode: 'none' };
	if (!visible) return pane;
	const url = next.url;
	pane.querySelector('.grow').textContent = next.mode === 'blog-live' ? 'En vivo, sin guardar' : url;
	const f = iframe();
	if (f.getAttribute('src') !== st.S.site + url) f.src = st.S.site + url;
	else if (next.mode === 'blog-live') next.onReady?.(); // same frame, another post: refill it
	else sendTexts(); // same page, other texts (or none): re-mark it
	return pane;
}

export const preview = {
	// Files changed on disk: show the saved page again (the live preview fills itself instead).
	afterReload() {
		if (pane && !pane.hidden && spec.mode !== 'blog-live') reloadFrame();
	}
};

// Messages from the page inside the pane; only from the site's own address.
addEventListener('message', (e) => {
	if (!st.S || e.origin !== st.S.site) return;
	const d = e.data;
	if (d === 'preview-ready') spec.onReady?.();
	else if (d === 'site-ready') sendTexts();
	else if (d?.type === 'marked') {
		st.onPage = new Set(d.keys);
		spec.onMarked?.(d.keys);
	} else if (d?.type === 'select') spec.onSelect?.(d.keys[0]);
	else if (d?.type === 'block') spec.onBlock?.(d.id);
});

// The panel's whole state, in one object, and the transitions that change it. Screens read `st` while rendering and
// never change it there: everything that moves the panel from one state to another is a function in this file.
import { api } from './api.js';
import { preview } from './preview.js';
import { stored, store, toast } from './dom.js';

export const st = {
	S: null, // everything the server read from disk (GET /api/state)
	view: 'games', // which screen: games, blog, pages, media, site, history, publish
	sel: null, // what is open on it (a game, a post, a page…)
	lang: stored('lang', 'es') === 'en' ? 'en' : 'es', // the language being edited
	draft: null, // the open item's unsaved copy; built by its screen's load(), never while rendering
	dirty: false, // the draft differs from what is on disk
	busy: '', // a sync or publish running: blocks writes and leaving the screen
	lastLog: '', // the last sync/publish/check output
	preview: (() => {
		try { return JSON.parse(stored('preview', 'null')) ?? innerWidth > 1300; } catch { return innerWidth > 1300; }
	})(),
	full: false, // the preview takes the editor's room
	previewDevice: stored('previewDevice', 'desktop') === 'mobile' ? 'mobile' : 'desktop',
	mediaFilter: 'all',
	navMin: stored('navMin', '0') === '1',
	listMin: stored('listMin', '0') === '1',
	openBlock: null, // the page block whose fields are open
	settingsOpen: false, // the page settings <details>
	history: null, // GET /api/history, read when the History screen opens
	showBots: false, // History: also the store syncs' commits
	onlyPage: true, // Site texts: only those the preview found on its page
	onPage: null // the keys the preview found; null until it answers
};

// Set by main.js: the screens (render, and optionally load(sel) -> draft, enter()), and the one function that draws.
let views = {};
let draw = () => {};
export function setup(v, d) {
	views = v;
	draw = d;
}
export const render = () => draw();

// Every change goes through here, so the "unsaved" marker and the confirm on leave stay right.
export function touch() {
	st.dirty = true;
	document.querySelector('#save')?.classList.add('dirty');
	document.querySelector('#discard')?.removeAttribute('hidden');
}
export function discard() {
	if (!st.dirty) return;
	if (!confirm('¿Descartar los cambios sin guardar?')) return;
	st.dirty = false;
	loadDraft();
	render();
	toast('Cambios descartados');
}
export const leave = () => !st.dirty || confirm('Hay cambios sin guardar. ¿Descartarlos?');

// The open item's draft, fresh from disk.
function defaultSel(view) {
	if (!st.S) return null;
	if (view === 'pages') return st.S.pages?.home ? 'home' : Object.keys(st.S.pages ?? {})[0] ?? null;
	if (view === 'games') return [...(st.S.games ?? [])].sort((a, b) => a.store.title.localeCompare(b.store.title))[0]?.slug ?? null;
	return null;
}
function loadDraft() {
	st.draft = views[st.view]?.load?.(st.sel) ?? null;
}

export function navigate(view, sel = null) {
	if (st.busy) return toast(`Esperá a que termine «${st.busy}»`, true);
	if (!leave()) return;
	st.view = view;
	st.sel = sel ?? defaultSel(view);
	st.dirty = false;
	loadDraft();
	views[view]?.enter?.();
	render();
}

// A new, unsaved item (a post, a page): open it as dirty, so leaving asks first.
export function openNew(view, sel, draft, extra = {}) {
	Object.assign(st, { view, sel, draft, dirty: true }, extra);
	render();
}

// After saving or deleting: the draft is what is on disk now; reload() reads it again.
export function settle(sel = st.sel) {
	st.dirty = false;
	st.draft = null;
	st.sel = sel;
}

// Read the files again. An unsaved draft stays as it is; any other is rebuilt from what was read.
export async function reload() {
	st.S = await api('GET', 'state');
	if (st.sel === null && !st.dirty) st.sel = defaultSel(st.view);
	if (!st.dirty || !st.draft) loadDraft();
	render();
	preview.afterReload();
}

export function setLang(l) {
	st.lang = l;
	store('lang', l);
	render();
}
export function togglePreview() {
	st.preview = !st.preview;
	store('preview', String(st.preview));
	render();
}
export function setFull(v) {
	st.full = v;
	render();
}
export function setPreviewDevice(d) {
	st.previewDevice = d;
	store('previewDevice', d);
	render();
}
export function setMediaFilter(f) {
	st.mediaFilter = f;
	render();
}
// Side columns: the menu narrows to icons, the list hides. Remembered per browser.
export function setSide(k, v) {
	st[k] = v;
	store(k, v ? '1' : '0');
	render();
}

// Runs a sync, check or publish: one at a time, and nothing else writes meanwhile.
export async function runBusy(label, fn) {
	if (st.busy) return;
	st.busy = label;
	render();
	try {
		await fn();
	} finally {
		st.busy = '';
		st.history = null;
		await reload();
	}
}

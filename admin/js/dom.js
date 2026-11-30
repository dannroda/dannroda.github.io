// DOM helpers and small formatters every screen uses. No state lives here.

export const LANGS = { es: 'Español', en: 'English' };
export const otherLang = (l) => (l === 'es' ? 'en' : 'es');

export const $ = (q) => document.querySelector(q);
export const clone = (v) => JSON.parse(JSON.stringify(v));

// "Página de prueba" -> "pagina-de-prueba": accents dropped, not turned into dashes.
export const slugify = (s) =>
	s
		.toLowerCase()
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

export const today = () => new Date().toLocaleDateString('sv'); // local YYYY-MM-DD, not UTC
export const fmtDay = (d) => new Date(`${String(d).slice(0, 10)}T12:00`).toLocaleDateString('es-AR', { dateStyle: 'long' });
export const kb = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`);

// h('tag.class', {attrs, on*: handler}, ...children)
export function h(sel, attrs = {}, ...kids) {
	const [tag, ...cls] = sel.split('.');
	const el = document.createElement(tag || 'div');
	if (cls.length) el.className = cls.join(' ');
	for (const [k, v] of Object.entries(attrs ?? {})) {
		if (v === false || v == null) continue;
		if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
		else if (k in el && k !== 'list') el[k] = v;
		else el.setAttribute(k, v === true ? '' : v);
	}
	el.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
	return el;
}

export function toast(msg, err) {
	const t = h('div.toast' + (err ? '.err' : ''), { role: 'status' }, msg);
	document.body.append(t);
	setTimeout(() => t.remove(), err ? 6000 : 2500);
}

// Reads and writes a dotted path inside an object ("note.es").
export const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
export const put = (o, p, v) => {
	const ks = p.split('.');
	const last = ks.pop();
	ks.reduce((a, k) => (a[k] ??= {}), o)[last] = v;
};

export const field = (label, input, hint) => h('label', {}, label, input, hint && h('span.hint', {}, hint));

export const seg = (name, options, value, onpick) =>
	h(
		'div.seg',
		{ role: 'radiogroup' },
		options.map(([v, l]) => h('label', {}, h('input', { type: 'radio', name, checked: (value ?? '') === v, onchange: () => onpick(v) }), l))
	);

export const select = (options, value, onpick) =>
	h(
		'select',
		{ onchange: (e) => onpick(e.target.value) },
		options.map(([v, l]) => h('option', { value: v, selected: v === (value ?? '') }, l))
	);

export const missing = () => h('span.tag.off', {}, 'sin traducir');

// localStorage can throw (private mode, blocked storage): every read and write goes through these.
export const stored = (k, fallback) => {
	try {
		const v = localStorage.getItem(k);
		return v === null ? fallback : v;
	} catch {
		return fallback;
	}
};
export const store = (k, v) => {
	try {
		v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
	} catch {}
};

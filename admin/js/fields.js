// Editing widgets several screens share: inputs bound to a draft, the picture picker and the Markdown editor.
import { st, touch } from './state.js';
import { api, upload } from './api.js';
import { h, get, put, select, toast, otherLang } from './dom.js';

// Sets a value in the draft and marks it unsaved.
export const set = (o, p, v) => {
	put(o, p, v);
	touch();
};
export const text = (obj, path, attrs = {}) =>
	h('input', { value: get(obj, path) ?? '', oninput: (e) => set(obj, path, e.target.value), ...attrs });
export const area = (obj, path, attrs = {}) =>
	h('textarea', { value: get(obj, path) ?? '', oninput: (e) => set(obj, path, e.target.value), ...attrs });

// "Sin traducir": empty in the language being edited while the other one has text.
export const untranslated = (obj, l = st.lang) => !String(obj?.[l] ?? '').trim() && !!String(obj?.[otherLang(l)] ?? '').trim();

// The games, by title, as select options.
export const gameOptions = () => [
	['', 'Ninguno'],
	...[...st.S.games].sort((a, b) => a.store.title.localeCompare(b.store.title)).map((g) => [g.slug, g.store.title])
];

// Picture picker: the library plus an upload button; resolves with the chosen /media/ address, or null.
export function pickMedia() {
	return new Promise((done) => {
		const dlg = h('dialog.picker', {
			onclose: () => {
				dlg.remove();
				done(dlg.returnValue || null);
			}
		});
		const file = h('input', {
			type: 'file',
			accept: 'image/*',
			hidden: true,
			onchange: async (e) => {
				try {
					dlg.close(await upload(e.target.files[0]));
				} catch (err) {
					toast(err.message, true);
				}
			}
		});
		dlg.append(
			h(
				'div.bar',
				{},
				h('strong.grow', {}, 'Elegí una imagen'),
				h('button.primary', { onclick: () => file.click() }, 'Subir…'),
				h('button', { onclick: () => dlg.close() }, 'Cancelar')
			),
			file,
			h(
				'div.grid',
				{},
				st.S.media.map((m) =>
					h('button.thumb', { onclick: () => dlg.close(m.url), title: m.name }, h('img', { src: '/public' + m.url, alt: '' }), h('span', {}, m.name))
				)
			),
			!st.S.media.length && h('p.hint', {}, 'La biblioteca está vacía: subí la primera.')
		);
		document.body.append(dlg);
		dlg.showModal();
	});
}

// Markdown editor: a toolbar, Ctrl+B / Ctrl+I / Ctrl+K, and pictures pasted or dropped straight in.
// d: { body } (a post's language, or a proxy to a block's field); onChange runs after every edit.
export function mdEditor(d, onChange = () => {}) {
	const ta = h('textarea.body', { value: d.body ?? '', placeholder: 'Escribí en Markdown. Pegá o arrastrá imágenes acá.', 'aria-label': 'Texto' });
	const changed = () => {
		d.body = ta.value;
		touch();
		onChange();
	};
	ta.addEventListener('input', changed);
	const insert = (text, selStart = text.length, selEnd = selStart) => {
		const at = ta.selectionStart;
		ta.focus();
		ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
		ta.setSelectionRange(at + selStart, at + selEnd);
		changed();
	};
	// **x** around the selection, or around a placeholder that stays selected for typing over.
	const wrap = (a, b, ph) => {
		const s = ta.value.slice(ta.selectionStart, ta.selectionEnd) || ph;
		insert(a + s + b, a.length, a.length + s.length);
	};
	// "## " or "- " at the start of each selected line.
	const prefix = (p) => {
		const start = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1;
		ta.setSelectionRange(start, ta.selectionEnd);
		const lines = ta.value.slice(start, ta.selectionEnd).split('\n');
		insert(lines.map((l, i) => (typeof p === 'function' ? p(i) : p) + l.replace(/^(#{1,6} |[-*] |\d+\. |> )/, '')).join('\n'));
	};
	const link = () => {
		const s = ta.value.slice(ta.selectionStart, ta.selectionEnd) || 'texto';
		insert(`[${s}](https://)`, s.length + 3, s.length + 11);
	};
	const image = async () => {
		const url = await pickMedia();
		if (url) insert(`![](${url})`, 2, 2);
	};
	const insertFiles = async (files) => {
		for (const f of files) {
			if (!f.type.startsWith('image/')) continue;
			try {
				insert(`![${f.name.replace(/\.\w+$/, '')}](${await upload(f)})\n`);
			} catch (e) {
				toast(e.message, true);
			}
		}
		// Only the library changed: no need to read every file again.
		st.S.media = await api('GET', 'media');
	};
	ta.addEventListener('keydown', (e) => {
		if (!(e.ctrlKey || e.metaKey)) return;
		const k = e.key.toLowerCase();
		if (k === 'b') wrap('**', '**', 'negrita');
		else if (k === 'i') wrap('_', '_', 'cursiva');
		else if (k === 'k') link();
		else return;
		e.preventDefault();
	});
	ta.addEventListener('paste', (e) => {
		const fs = [...e.clipboardData.files];
		if (!fs.length) return;
		e.preventDefault();
		insertFiles(fs);
	});
	ta.addEventListener('dragover', (e) => e.preventDefault());
	ta.addEventListener('drop', (e) => {
		const fs = [...e.dataTransfer.files];
		if (!fs.length) return;
		e.preventDefault();
		ta.setSelectionRange(ta.selectionEnd, ta.selectionEnd);
		insertFiles(fs);
	});
	const b = (label, title, fn) => h('button', { type: 'button', title, 'aria-label': title, onclick: fn }, label);
	const code = () =>
		ta.value.slice(ta.selectionStart, ta.selectionEnd).includes('\n') ? wrap('\n```\n', '\n```\n', 'código') : wrap('`', '`', 'código');
	const shortcode = (v) => {
		const sc = st.S.shortcodes.find((s) => s.name === v);
		if (!sc) return;
		// A shortcode is its own paragraph: blank lines around it.
		const before = ta.value.slice(0, ta.selectionStart);
		const pad = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
		const i = pad.length + sc.insert.indexOf('…');
		insert(`${pad}${sc.insert}\n\n`, i, i + 1);
		tools.querySelector('select').value = '';
	};
	const tools = h(
		'div.toolbar',
		{ role: 'toolbar', 'aria-label': 'Formato' },
		b(h('b', {}, 'B'), 'Negrita (Ctrl+B)', () => wrap('**', '**', 'negrita')),
		b(h('i', {}, 'I'), 'Cursiva (Ctrl+I)', () => wrap('_', '_', 'cursiva')),
		b('H2', 'Título de sección', () => prefix('## ')),
		b('H3', 'Subtítulo', () => prefix('### ')),
		b('🔗', 'Link (Ctrl+K)', link),
		b('•', 'Lista', () => prefix('- ')),
		b('1.', 'Lista numerada', () => prefix((i) => `${i + 1}. `)),
		b('❝', 'Cita', () => prefix('> ')),
		b('</>', 'Código', code),
		b('🖼', 'Imagen', image),
		select([['', 'Insertar…'], ...st.S.shortcodes.map((s) => [s.name, s.label])], '', shortcode),
		h('a', { href: 'https://www.markdownguide.org/basic-syntax/', target: '_blank', class: 'hint', style: 'margin-left:auto' }, 'Ayuda de Markdown ↗')
	);
	return h('div.md', {}, tools, ta);
}

// The editor's Save button: the same id everywhere, so Ctrl+S finds it.
export const saveButton = (save) =>
	h('button.primary', { id: 'save', onclick: () => save().catch((e) => toast(e.message, true)) }, 'Guardar');

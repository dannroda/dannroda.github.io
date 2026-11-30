// Media library: public/media/, with where each picture is used.
import { st, navigate, reload, setLang } from '../state.js';
import { api, upload, fileToBase64 } from '../api.js';
import { h, kb, toast } from '../dom.js';

// Which admin screen edits a content file, to jump from a picture to where it's used.
function openFile(f) {
	const m = f.match(/^content\/(blog)\/(es|en)\/(.+)\.md$/) ?? f.match(/^content\/(games|pages)\/(.+)\.json$/);
	if (!m) return null;
	if (m[1] !== 'blog') return () => navigate(m[1], m[2]);
	return () => {
		setLang(m[2]);
		navigate('blog', m[3]);
	};
}

async function addFiles(files) {
	for (const f of files) {
		try {
			await upload(f);
		} catch (err) {
			toast(err.message, true);
		}
	}
	await reload();
	toast(files.length > 1 ? `${files.length} imágenes subidas` : 'Imagen subida');
}

// Replace keeps the name, so every page and post using it shows the new picture.
function replace(m) {
	const input = h('input', {
		type: 'file',
		accept: m.name.match(/\.\w+$/)?.[0] ?? 'image/*',
		onchange: async (e) => {
			const f = e.target.files[0];
			if (!f) return;
			try {
				await api('POST', 'media', { name: f.name, data: await fileToBase64(f), replace: m.name });
				await reload();
				toast(m.usedIn.length ? `Reemplazada en ${m.usedIn.length} lugar(es)` : 'Reemplazada');
			} catch (err) {
				toast(err.message, true);
			}
		}
	});
	input.click();
}
async function renameIt(m) {
	const to = prompt(`Nuevo nombre para «${m.name}». ${m.usedIn.length ? `Se actualiza en los ${m.usedIn.length} lugar(es) donde se usa.` : ''}`, m.name);
	if (!to || to === m.name) return;
	try {
		await api('POST', `rename-media/${m.name}`, { to });
		await reload();
		toast('Renombrada');
	} catch (err) {
		toast(err.message, true);
	}
}
async function remove(m) {
	const ask = m.usedIn.length ? `«${m.name}» se usa en ${m.usedIn.length} lugar(es); ahí va a quedar una imagen rota. ¿Borrarla igual?` : `¿Borrar «${m.name}»?`;
	if (!confirm(ask)) return;
	try {
		await api('DELETE', `media/${m.name}`);
		await reload();
	} catch (err) {
		toast(err.message, true);
	}
}

function card(m) {
	const used = m.usedIn.length
		? [
				'Usada en: ',
				m.usedIn.map((f) => {
					const open = openFile(f);
					const name = f.replace(/^content\//, '');
					return open ? h('button.link', { onclick: open, style: 'margin-right:8px' }, name) : name + ' ';
				})
			]
		: 'Sin usar';
	return h(
		'div.card',
		{},
		h('img', { src: '/public' + m.url, alt: '', loading: 'lazy' }),
		h('div.t', {}, m.name),
		h('div.hint', {}, kb(m.size)),
		h('div.hint', {}, used),
		h(
			'div.bar',
			{},
			h('button', { onclick: async () => { await navigator.clipboard.writeText(`![](${m.url})`); toast('Copiado'); } }, 'Copiar Markdown'),
			h('button', { onclick: () => replace(m) }, 'Reemplazar…'),
			h('button', { onclick: () => renameIt(m) }, 'Renombrar…'),
			h('button.danger', { onclick: () => remove(m) }, 'Borrar')
		)
	);
}

export const media = {
	render() {
		const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => addFiles([...e.target.files]) });
		const list = h(
			'div.list',
			{},
			h('div.list-head', {}, h('button.primary', { onclick: () => file.click() }, 'Subir imágenes…'), file),
			h('div.empty', {}, 'También podés arrastrarlas a esta pantalla, o pegarlas y arrastrarlas en el texto de un post. Las fotos grandes se achican a 1600px de ancho en WebP.')
		);
		const items = [...st.S.media].sort((a, b) => a.name.localeCompare(b.name));
		const drop = (e) => {
			e.preventDefault();
			addFiles([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')));
		};
		const editor = h(
			'div.editor',
			{ ondragover: (e) => e.preventDefault(), ondrop: drop },
			h('h1', {}, 'Medios'),
			h('p.hint', {}, `${items.length} imágenes en public/media/ · ${kb(items.reduce((n, m) => n + m.size, 0))}`),
			h('div.grid.big', {}, items.map(card)),
			!items.length && h('p', {}, 'Todavía no hay imágenes.')
		);
		return { list, editor };
	}
};

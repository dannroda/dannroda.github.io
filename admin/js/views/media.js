// Media library: public/media/, with where each picture is used.
import { st, navigate, reload, setLang, setMediaFilter } from '../state.js';
import { api, upload, fileToBase64 } from '../api.js';
import { h, kb, seg, toast } from '../dom.js';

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
		{ 'data-name': m.name.toLowerCase() },
		h('img', { src: '/public' + m.url, alt: '', loading: 'lazy' }),
		h('div.t', {}, m.name),
		h('div.hint', {}, kb(m.size), m.size > 300 * 1024 && h('span.tag.warn', {}, '> 300 KB')),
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
		const all = [...st.S.media].sort((a, b) => a.name.localeCompare(b.name));
		const items = st.mediaFilter === 'unused' ? all.filter((m) => !m.usedIn.length) : all;
		let dragDepth = 0;
		const editor = h(
			'div.editor',
			{
				ondragenter: (e) => {
					if ([...e.dataTransfer.types].includes('Files')) {
						dragDepth++;
						editor.classList.add('drop-active');
					}
				},
				ondragover: (e) => e.preventDefault(),
				ondragleave: () => {
					if (--dragDepth <= 0) {
						dragDepth = 0;
						editor.classList.remove('drop-active');
					}
				},
				ondrop: (e) => {
					e.preventDefault();
					dragDepth = 0;
					editor.classList.remove('drop-active');
					addFiles([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')));
				}
			},
			h('h1', {}, 'Medios'),
			h('p.hint', {}, `${all.length} imágenes en public/media/ · ${kb(all.reduce((n, m) => n + m.size, 0))}`),
			h(
				'div.bar',
				{},
				h('input.grow', {
					type: 'search',
					placeholder: 'Buscar imagen…',
					'aria-label': 'Buscar imagen',
					style: 'flex:1 1 200px;width:auto',
					oninput: (e) => {
						const q = e.target.value.toLowerCase();
						editor.querySelectorAll('.card[data-name]').forEach((c) => {
							c.hidden = !!q && !c.dataset.name.includes(q);
						});
					}
				}),
				seg('mediaFilter', [['all', `Todas (${all.length})`], ['unused', `Sin usar (${all.filter((m) => !m.usedIn.length).length})`]], st.mediaFilter, setMediaFilter)
			),
			h('div.grid.big', {}, items.map(card)),
			!items.length && h('p', {}, st.mediaFilter === 'unused' ? 'Todas las imágenes están en uso.' : 'Todavía no hay imágenes.')
		);
		return { list, editor };
	}
};

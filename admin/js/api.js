// Talking to admin/server.mjs. Every call carries the session token, so another site open in the browser can't drive it.
import { st } from './state.js';

const TOKEN = document.querySelector('meta[name="admin-token"]').content;

// While a sync or a publish runs, nothing else may write: the server serializes git work, but a save in the middle
// would land in (or be left out of) the commit by chance. `force` is for the running operation itself.
export async function api(method, path, body, { force = false } = {}) {
	if (st.busy && method !== 'GET' && !force) throw new Error(`Esperá a que termine «${st.busy}»`);
	const res = await fetch(`/api/${path}`, {
		method,
		headers: { 'x-admin-token': TOKEN, 'content-type': 'application/json' },
		body: body && JSON.stringify(body)
	});
	const out = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(out.error || res.statusText);
	return out;
}

// In chunks: one spread of a whole picture's bytes overflows the call stack.
export async function fileToBase64(file) {
	const bytes = new Uint8Array(await file.arrayBuffer());
	let bin = '';
	for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(bin);
}

// Pictures: big photos are scaled to 1600px wide WebP before upload; GIFs and SVGs go as they are.
async function prepare(file) {
	if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
	const img = await createImageBitmap(file);
	if (img.width <= 1600 && file.size < 400_000) return file;
	const scale = Math.min(1, 1600 / img.width);
	const canvas = Object.assign(document.createElement('canvas'), {
		width: Math.round(img.width * scale),
		height: Math.round(img.height * scale)
	});
	canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
	const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.85));
	return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' });
}

// Uploads a picture to public/media/ and returns its site address ("/media/x.webp").
export async function upload(file) {
	const f = await prepare(file);
	return (await api('POST', 'media', { name: f.name, data: await fileToBase64(f) })).url;
}

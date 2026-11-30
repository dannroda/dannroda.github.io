// Desktop OS detection for platform-specific download buttons.
// Returns 'windows', 'mac', 'linux', or null (mobile, ChromeOS, or unknown).
export function detectOs(nav = globalThis.navigator) {
	if (!nav) return null;
	const uad = nav.userAgentData?.platform;
	if (typeof uad === 'string' && uad) {
		const p = uad.toLowerCase();
		if (p === 'windows') return 'windows';
		if (p === 'macos') return 'mac';
		if (p === 'linux') return 'linux';
		return null;
	}
	const ua = String(nav.userAgent ?? '');
	if (/android|iphone|ipad|ipod|mobile|cros/i.test(ua)) return null;
	const src = `${nav.platform ?? ''} ${ua}`;
	if (/win/i.test(src)) return 'windows';
	if (/mac/i.test(src)) return (nav.maxTouchPoints ?? 0) > 1 ? null : 'mac';
	if (/linux|x11|freebsd/i.test(src)) return 'linux';
	return null;
}

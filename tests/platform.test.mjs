// Desktop OS detection used to promote the matching download button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectOs } from '../src/platform.mjs';

test('detectOs prefers userAgentData.platform when present', () => {
	assert.equal(detectOs({ userAgentData: { platform: 'Windows' }, userAgent: 'X11; Linux' }), 'windows');
	assert.equal(detectOs({ userAgentData: { platform: 'Linux' } }), 'linux');
	assert.equal(detectOs({ userAgentData: { platform: 'macOS' } }), 'mac');
	assert.equal(detectOs({ userAgentData: { platform: 'Android' }, userAgent: 'Linux; Android 14' }), null);
	assert.equal(detectOs({ userAgentData: { platform: 'Chrome OS' } }), null);
});

test('detectOs falls back to userAgent and platform for desktop browsers', () => {
	assert.equal(detectOs({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32' }), 'windows');
	assert.equal(detectOs({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', platform: 'Linux x86_64' }), 'linux');
	assert.equal(detectOs({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }), 'mac');
});

test('detectOs ignores mobile, iPadOS desktop mode, ChromeOS and missing navigator', () => {
	assert.equal(detectOs({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile', platform: 'Linux armv8l' }), null);
	assert.equal(detectOs({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', platform: 'iPhone' }), null);
	assert.equal(detectOs({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }), null);
	assert.equal(detectOs({ userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)', platform: 'Linux x86_64' }), null);
	assert.equal(detectOs(null), null);
});

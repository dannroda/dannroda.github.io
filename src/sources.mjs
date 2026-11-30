// How content/sources.json entries read: links or bare ids, as the admin saves them. Shared by scripts/sync-games.mjs
// and the admin (served to it by admin/server.mjs), so both tie an entry to the same synced game.
export const steamId = (v) => Number(String(v).match(/(?:app\/)?(\d+)/)?.[1]);
export const itchUrl = (v) => String(v).trim().replace(/\/$/, '');
export const githubRepo = (v) => String(v).trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
export const assetId = (v) => Number(String(v).match(/(?:asset\/)?(\d+)/)?.[1]);

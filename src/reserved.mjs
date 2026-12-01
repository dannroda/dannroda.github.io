// Names already taken by the site's own routes under /<lang>/: a block page with one of them would be shadowed.
// Read by src/pages/[lang]/[page].astro and admin/server.mjs. "home" is the home page's file, not a route.
// 'games' is free: /<lang>/games/ itself is the games page, content/pages/games.json; only /games/<id>/ is a route.
export const reserved = ['blog', 'wiki', 'links', 'rss.xml', 'admin-preview', 'admin-draft', 'home'];

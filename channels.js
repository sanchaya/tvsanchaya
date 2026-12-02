// Pure helpers for iptv-org playlists (tested in test/channels.test.mjs).

export const IPTV = 'https://iptv-org.github.io/iptv'; // GitHub Pages: CORS-open, rebuilt daily by iptv-org

// M3U text -> [{ id, name, logo, group, url }]. Drops streams a browser cannot play from an HTTPS page:
// plain http (mixed content) and streams that need a custom Referer (browsers cannot set one).
export function parseM3U(text) {
  const out = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#EXTINF')) {
      const attrs = Object.fromEntries([...line.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
      const name = line.replace(/([\w-]+)="[^"]*"/g, '').replace(/^[^,]*,/, '').trim();
      cur = { id: attrs['tvg-id'] || '', name, logo: attrs['tvg-logo'] || '', group: attrs['group-title'] || '', referrer: !!attrs['http-referrer'] };
    } else if (cur && /^#EXTVLCOPT:http-referrer/i.test(line)) {
      cur.referrer = true;
    } else if (cur && line && !line.startsWith('#')) {
      if (line.startsWith('https://') && !cur.referrer) out.push({ ...cur, url: line });
      cur = null;
    }
  }
  return out;
}

// 'TV9 Kannada (720p) [Geo-blocked]' -> 'TV9 Kannada'
export const baseName = n => n.replace(/\s*[([][^)\]]*[)\]]/g, '').trim();

// Pay channels that iptv-org lists through unofficial restreams; we only show free-to-air and official streams.
// shortcut: name match, not a licence lookup; add a network here if a paid channel slips through.
const PAID = /^(colors|zee(?!.*news)|star |sun |sony|disney|discovery|national geographic|nat geo|nick|cartoon network|pogo|hbo|&tv|&pictures|mtv|comedy central|history tv18|animal planet|tlc|travelxp|sports18|ten |dsport|eurosport)/i;
export const isPaid = c => PAID.test(c.name);

// One card per channel: entries with the same tvg-id (or name) merge, keeping every stream URL as a fallback.
export function group(entries, dead = []) {
  const by = new Map();
  for (const e of entries) {
    if (dead.includes(e.url)) continue;
    const name = baseName(e.name);
    const key = (e.id.split('@')[0] || name).toLowerCase();
    const ch = by.get(key) || { id: key, name, logo: '', group: e.group, urls: [] };
    by.set(key, ch);
    if (!ch.logo && e.logo.startsWith('https://')) ch.logo = e.logo;
    if (!ch.urls.includes(e.url)) ch.urls.push(e.url);
  }
  return [...by.values()].filter(c => !isPaid(c)).sort((a, b) => a.name.localeCompare(b.name));
}

export function matches(c, q) {
  if (!q) return true;
  q = q.toLowerCase();
  return [c.name, c.group].some(v => (v || '').toLowerCase().includes(q));
}

// Daily stream check: writes dead.json with Kannada, India and community-submitted stream URLs that cannot play in a browser.
// Only definite failures count (gone, or no CORS header so hls.js cannot read it). Timeouts and 403s are
// left alone, because the GitHub runner sits outside India and many streams are geo-blocked there.
import { readFile, writeFile } from 'node:fs/promises';
import { IPTV, parseM3U } from '../channels.js';

export async function check(url, fetchFn = fetch) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetchFn(url, { signal: ac.signal, headers: { 'User-Agent': 'tvsanchaya-stream-check' } });
    if (r.status === 404 || r.status === 410) return false;
    if (!r.ok) return null;
    return r.headers.get('access-control-allow-origin') !== null && (await r.text()).includes('#EXTM3U');
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const lists = await Promise.all(['languages/kan.m3u', 'countries/in.m3u'].map(p => fetch(`${IPTV}/${p}`).then(r => r.text())));
  const community = JSON.parse(await readFile('community.json', 'utf8')).map(c => c.url);
  const urls = [...new Set([...lists.flatMap(parseM3U).map(e => e.url), ...community])];
  const dead = [];
  for (let i = 0; i < urls.length; i += 20) { // 20 at a time, to be gentle on small hosts
    const batch = urls.slice(i, i + 20);
    (await Promise.all(batch.map(u => check(u)))).forEach((ok, j) => ok === false && dead.push(batch[j]));
  }
  console.log(`${urls.length - dead.length}/${urls.length} streams not known dead`);
  if (dead.length > urls.length / 2) { console.log('Too many failures; not updating dead.json'); process.exit(0); }
  await writeFile('dead.json', JSON.stringify(dead.sort(), null, 1) + '\n');
}

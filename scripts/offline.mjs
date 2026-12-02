// Writes offline.json: Kannada channels iptv-org knows that have no free stream a browser can play,
// either because they are pay channels or because no public HTTPS stream exists.
import { writeFile } from 'node:fs/promises';
import { isPaid } from '../channels.js';

export function offlineList(feeds, channels, streams) {
  const kan = new Set(feeds.filter(f => f.languages?.includes('kan')).map(f => f.channel));
  const playable = new Set(streams.filter(s => s.url.startsWith('https://') && !s.referrer).map(s => s.channel));
  return channels
    .filter(c => kan.has(c.id) && !c.closed && (isPaid(c) || !playable.has(c.id)))
    .map(c => ({ name: c.name, reason: isPaid(c) ? 'paid' : 'none', group: (c.categories || []).join(', ') }))
    .sort((a, b) => a.reason.localeCompare(b.reason) || a.name.localeCompare(b.name));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = process.env.IPTV_API || 'https://iptv-org.github.io/api';
  const [feeds, channels, streams] = await Promise.all(['feeds', 'channels', 'streams'].map(f => fetch(`${base}/${f}.json`).then(r => r.json())));
  const list = offlineList(feeds, channels, streams);
  console.log(`${list.length} Kannada channels not freely online`);
  await writeFile('offline.json', JSON.stringify(list, null, 1) + '\n');
}

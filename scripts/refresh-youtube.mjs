// Daily: YouTube's embed-by-channel URL no longer plays, so youtube.json keeps each channel's current live video id (`v`).
// A channel that is not live gets v: null and the page hides it; a failed fetch keeps yesterday's values.
import { readFile, writeFile } from 'node:fs/promises';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
export const page = url => fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en', Cookie: 'SOCS=CAI; CONSENT=YES+1' } }).then(r => (r.ok ? r.text() : Promise.reject(new Error(r.status))));

export function parseLive(html) {
  if (html.includes('"playableInEmbed":false')) return null;
  const v = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/.exec(html)?.[1];
  if (v && html.includes('"isLiveNow":true')) return v;
  // GitHub runners get YouTube's "confirm you're not a bot" page, which still carries the live video's details.
  return /"videoDetails":\{"videoId":"([\w-]{11})"[^}]*"isLive":true/.exec(html)?.[1] || null;
}
export const ogImage = html => /<meta property="og:image" content="(https:[^"]+)"/.exec(html)?.[1] || '';

if (import.meta.url === `file://${process.argv[1]}`) {
  const ys = JSON.parse(await readFile('youtube.json', 'utf8'));
  for (const y of ys) {
    try {
      const html = await page(`https://www.youtube.com/channel/${y.yt}/live`);
      y.v = parseLive(html);
      if (!y.v) console.log('  why:', /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1], html.includes('"isLiveNow":true'), html.includes('playableInEmbed'), html.length, /<title>([^<]*)/.exec(html)?.[1], ['consent', 'not a bot', 'LOGIN_REQUIRED', 'isLive', 'videoId'].map(k => k + '=' + html.includes(k)).join(' '));
      if (!y.logo) y.logo = ogImage(await page(`https://www.youtube.com/channel/${y.yt}`));
      console.log(y.v ? 'live' : 'off ', y.name);
    } catch (e) { console.log('fail', y.name, e.message); }
  }
  await writeFile('youtube.json', JSON.stringify(ys, null, 1) + '\n');
}

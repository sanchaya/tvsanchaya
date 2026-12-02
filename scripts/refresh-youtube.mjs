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
// YouTube shows GitHub runners a bot check, so with a key (repo secret YT_API_KEY) ask the Data API instead (100 quota units a call).
async function apiLive(channel) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=id&channelId=${channel}&eventType=live&type=video&videoEmbeddable=true&maxResults=1&key=${process.env.YT_API_KEY}`);
  if (!r.ok) throw new Error(`API ${r.status}`);
  return (await r.json()).items?.[0]?.id?.videoId || null;
}
export const ogImage = html => /<meta property="og:image" content="(https:[^"]+)"/.exec(html)?.[1] || '';

if (import.meta.url === `file://${process.argv[1]}`) {
  const ys = JSON.parse(await readFile('youtube.json', 'utf8'));
  for (const y of ys) {
    try {
      y.v = process.env.YT_API_KEY ? await apiLive(y.yt) : parseLive(await page(`https://www.youtube.com/channel/${y.yt}/live`));
      if (!y.logo) y.logo = ogImage(await page(`https://www.youtube.com/channel/${y.yt}`));
      console.log(y.v ? 'live' : 'off ', y.name);
    } catch (e) { console.log('fail', y.name, e.message); }
  }
  await writeFile('youtube.json', JSON.stringify(ys, null, 1) + '\n');
}

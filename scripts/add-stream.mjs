// Handles an "Add a live stream" issue: validates the form, tests the stream, and adds it to community.json
// (HLS) or youtube.json. The issue body is untrusted input, read from the ISSUE_BODY env var only.
// Writes the reply for the issue to reply.md and exits 0 when added, 1 when rejected.
import { readFile, writeFile } from 'node:fs/promises';
import { isPaid } from '../channels.js';
import { check } from './check-streams.mjs';
import { page } from './refresh-youtube.mjs';

// Issue forms render as "### Label\n\nvalue" blocks.
export function parseIssue(body) {
  const f = {};
  for (const [, label, value] of body.replace(/\r/g, '').matchAll(/^### (.+)\n+([\s\S]*?)(?=\n### |$)/gm)) f[label.trim()] = value.trim() === '_No response_' ? '' : value.trim();
  return { name: f['Channel name'] || '', url: f['Stream URL'] || '', language: f['Language'] || '', country: f['Country code'] || '', logo: f['Logo URL (optional)'] || '' };
}

const LANGS = ['Kannada', 'English', 'Hindi', 'Tamil', 'Telugu', 'Malayalam', 'Marathi', 'Konkani', 'Tulu', 'Other'];
const YT = /^https:\/\/(www\.|m\.)?youtube\.com\/(@[\w.-]{3,30}|channel\/UC[\w-]{22})\/?$/;

// Returns { error } or the cleaned entry. Values end up in JSON and are shown with textContent, never as HTML.
export function validate(f) {
  const name = f.name.replace(/[<>"`\\\u0000-\u001f]/g, '').trim();
  if (!name || name.length > 80) return { error: 'The channel name is missing or longer than 80 characters.' };
  if (isPaid({ name })) return { error: 'This looks like a pay channel. Only free-to-air or official streams can be added.' };
  let url;
  try { url = new URL(f.url); } catch { return { error: 'The stream URL is not a valid link.' }; }
  if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 500) return { error: 'The stream URL must be a plain HTTPS link.' };
  const yt = YT.test(url.href);
  if (!yt && !/\.m3u8$/i.test(url.pathname)) return { error: 'The stream URL must be an HLS link ending in .m3u8, or an official YouTube channel page.' };
  if (!LANGS.includes(f.language)) return { error: 'Please pick a language from the list.' };
  const country = f.country.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return { error: 'The country code must be two letters, like IN.' };
  let logo = '';
  if (f.logo) {
    try { logo = new URL(f.logo); } catch { return { error: 'The logo URL is not a valid link.' }; }
    if (logo.protocol !== 'https:' || logo.href.length > 500) return { error: 'The logo URL must be an HTTPS link.' };
    logo = logo.href;
  }
  return { name, url: url.href, yt, language: f.language, country, logo };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const reply = async (text, ok) => { await writeFile('reply.md', text + '\n'); process.exit(ok ? 0 : 1); };
  const e = validate(parseIssue(process.env.ISSUE_BODY || ''));
  if (e.error) await reply(`❌ ${e.error}\n\nEdit the issue to fix it and the check runs again.`, false);

  if (e.yt) {
    // GitHub runners get YouTube's bot check, so resolve the id from the URL itself or through the Data API.
    let id = /\/channel\/(UC[\w-]{22})/.exec(e.url)?.[1];
    try {
      if (!id && process.env.YT_API_KEY) {
        const r = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=${encodeURIComponent(e.url.replace(/\/$/, '').split('/').pop())}&key=${process.env.YT_API_KEY}`);
        id = (await r.json()).items?.[0]?.id;
      }
      if (!/^UC[\w-]{22}$/.test(id || '')) id = undefined;
      id ||= /"externalId":"(UC[\w-]{22})"/.exec(await page(e.url))?.[1];
    } catch { /* falls through to the reply below */ }
    if (!id) await reply('❌ Could not find a YouTube channel at that link.', false);
    const ys = JSON.parse(await readFile('youtube.json', 'utf8'));
    if (ys.some(y => y.yt === id)) await reply('ℹ️ That YouTube channel is already listed. Thank you!', true);
    const v = null; // the nightly job looks up the live video
    ys.push({ name: e.name, yt: id, logo: e.logo, v });
    await writeFile('youtube.json', JSON.stringify(ys, null, 1) + '\n');
    await reply('✅ Added the YouTube channel. It shows on the site after the nightly check finds it live.', true);
  }

  const cs = JSON.parse(await readFile('community.json', 'utf8').catch(() => '[]'));
  if (cs.some(c => c.url === e.url)) await reply('ℹ️ That stream is already listed. Thank you!', true);
  if ((await check(e.url)) !== true) await reply('❌ The stream did not play from our test server. It has to be reachable over HTTPS, return an HLS playlist, and allow browser playback (CORS). Geo-blocked streams cannot be tested. Edit the issue to try another link.', false);
  cs.push({ name: e.name, url: e.url, language: e.language, country: e.country, logo: e.logo });
  await writeFile('community.json', JSON.stringify(cs, null, 1) + '\n');
  await reply('✅ Added. The stream played in our test and shows on the site within a few minutes. Thank you!', true);
}

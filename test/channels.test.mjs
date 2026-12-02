import assert from 'node:assert/strict';
import { parseM3U, group, baseName, isPaid, matches } from '../channels.js';
import { check } from '../scripts/check-streams.mjs';

const m3u = `#EXTM3U
#EXTINF:-1 tvg-id="TV9Kannada.in@SD" tvg-logo="https://i/tv9.png" group-title="News",TV9 Kannada (720p)
https://a/tv9.m3u8
#EXTINF:-1 tvg-id="TV9Kannada.in@HD" tvg-logo="" group-title="News",TV9 Kannada (1080p) [Geo-blocked]
https://b/tv9.m3u8
#EXTINF:-1 tvg-id="X.in" group-title="News",X, the channel
http://plain/x.m3u8
#EXTINF:-1 tvg-id="R.in" http-referrer="https://r/" group-title="News",R
https://r/x.m3u8
#EXTINF:-1 tvg-id="V.in" group-title="Music",V
#EXTVLCOPT:http-referrer=https://v/
https://v/x.m3u8
#EXTINF:-1 tvg-id="ColorsKannada.in" group-title="Entertainment",Colors Kannada HD
https://c/x.m3u8
#EXTINF:-1 tvg-id="ZeeKannadaNews.in" group-title="News",Zee Kannada News
https://z/x.m3u8
#EXTINF:-1 tvg-id="" group-title="Religious",Aastha Kannada
https://d/x.m3u8`;
const e = parseM3U(m3u);
assert.deepEqual(e.map(x => x.url), ['https://a/tv9.m3u8', 'https://b/tv9.m3u8', 'https://c/x.m3u8', 'https://z/x.m3u8', 'https://d/x.m3u8'], 'drops http and referrer-locked streams');
assert.equal(e[0].name, 'TV9 Kannada (720p)');
assert.equal(baseName('TV9 Kannada (1080p) [Geo-blocked]'), 'TV9 Kannada');
const g = group(e, ['https://z/x.m3u8']);
assert.deepEqual(g.map(c => c.name), ['Aastha Kannada', 'TV9 Kannada'], 'paid channels and dead streams dropped');
assert.deepEqual(g[1].urls, ['https://a/tv9.m3u8', 'https://b/tv9.m3u8'], 'feeds of one channel merge as fallbacks');
assert.equal(g[1].logo, 'https://i/tv9.png');
assert.ok(isPaid({ name: 'Zee Kannada' }) && !isPaid({ name: 'Zee Kannada News' }) && !isPaid({ name: 'DD Chandana' }));
assert.ok(matches(g[1], 'news') && !matches(g[1], 'music'));

const res = (status, headers = {}, text = '#EXTM3U') => async () => ({ ok: status < 300, status, headers: { get: k => headers[k] ?? null }, text: async () => text });
assert.equal(await check('https://x', res(404)), false);
assert.equal(await check('https://x', res(403)), null, 'geo-block is unknown, not dead');
assert.equal(await check('https://x', res(200)), false, 'no CORS header: hls.js cannot read it');
assert.equal(await check('https://x', res(200, { 'access-control-allow-origin': '*' })), true);
assert.equal(await check('https://x', async () => { throw new Error('net'); }), null);
console.log('ok');

import { parseLive, ogImage } from '../scripts/refresh-youtube.mjs';
const can = '<link rel="canonical" href="https://www.youtube.com/watch?v=fj2os2Gh_00">';
assert.equal(parseLive(can + '"isLiveNow":true'), 'fj2os2Gh_00');
assert.equal(parseLive(can + '"isLiveNow":true "playableInEmbed":false'), null, 'not embeddable');
assert.equal(parseLive('<link rel="canonical" href="https://www.youtube.com/channel/UCx">'), null, 'channel not live');
assert.equal(ogImage('<meta property="og:image" content="https://yt3/x.jpg">'), 'https://yt3/x.jpg');
console.log('ok youtube');

import { parseIssue, validate } from '../scripts/add-stream.mjs';
const body = '### Channel name\n\nNamma <script>TV\n\n### Stream URL\n\nhttps://x.com/live/index.m3u8\n\n### Language\n\nKannada\n\n### Country code\n\nin\n\n### Logo URL (optional)\n\n_No response_';
const f = parseIssue(body);
assert.deepEqual(f, { name: 'Namma <script>TV', url: 'https://x.com/live/index.m3u8', language: 'Kannada', country: 'in', logo: '' });
const v = validate(f);
assert.equal(v.name, 'Namma scriptTV', 'angle brackets stripped');
assert.equal(v.country, 'IN');
assert.equal(v.yt, false);
assert.ok(validate({ ...f, url: 'http://x.com/a.m3u8' }).error, 'http rejected');
assert.ok(validate({ ...f, url: 'javascript:alert(1)//.m3u8' }).error, 'javascript: rejected');
assert.ok(validate({ ...f, url: 'https://x.com/a.mp4' }).error, 'non-HLS rejected');
assert.ok(validate({ ...f, url: 'https://u:p@x.com/a.m3u8' }).error, 'credentials rejected');
assert.ok(validate({ ...f, name: 'Zee Kannada' }).error, 'paid rejected');
assert.ok(validate({ ...f, language: 'Klingon' }).error);
assert.ok(validate({ ...f, logo: 'data:image/png;base64,xx' }).error);
assert.equal(validate({ ...f, url: 'https://www.youtube.com/@tv9kannada' }).yt, true);
assert.ok(validate({ ...f, url: 'https://www.youtube.com/watch?v=abc' }).error, 'only channel pages for YouTube');
console.log('ok submissions');

import { offlineList } from '../scripts/offline.mjs';
const off = offlineList(
  [{ channel: 'A', languages: ['kan'] }, { channel: 'B', languages: ['kan'] }, { channel: 'C', languages: ['kan'] }, { channel: 'D', languages: ['hin'] }, { channel: 'E', languages: ['kan'] }],
  [{ id: 'A', name: 'Free TV' }, { id: 'B', name: 'Colors Kannada' }, { id: 'C', name: 'No Stream' }, { id: 'D', name: 'Hindi' }, { id: 'E', name: 'Gone', closed: '2020-01-01' }],
  [{ channel: 'A', url: 'https://a' }, { channel: 'B', url: 'https://b' }, { channel: 'C', url: 'http://c' }],
);
assert.deepEqual(off.map(o => [o.name, o.reason]), [['No Stream', 'none'], ['Colors Kannada', 'paid']]);
console.log('ok offline');
assert.equal(parseLive('"playabilityStatus":{"status":"LOGIN_REQUIRED"},"videoDetails":{"videoId":"abcdefghijk","title":"Live","isLive":true,"isLiveContent":true}'), 'abcdefghijk', 'bot-check page still gives the live id');
assert.equal(parseLive('"videoDetails":{"videoId":"abcdefghijk","isLiveContent":true}'), null, 'past live stream is not live');
console.log('ok youtube bot page');

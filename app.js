import { IPTV, parseM3U, group, matches } from './channels.js';

const $ = id => document.getElementById(id);
const video = $('video');

const getText = url => fetch(url).then(r => (r.ok ? r.text() : Promise.reject(new Error(url))));
const getJSON = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(url))));
const dead = getJSON('dead.json').catch(() => []); // streams the daily check found broken for browsers
const playlist = async path => group(parseM3U(await getText(`${IPTV}/${path}`)), await dead);

// Official YouTube live streams of Kannada channels, hand-picked in youtube.json; `v` (today's live video) is refreshed daily.
const youtube = () => getJSON('youtube.json').then(ys => ys.filter(y => y.v).map(y => ({ ...y, id: 'yt:' + y.yt, group: 'YouTube live' }))).catch(() => []);

// Streams people submitted through the GitHub issue form (tested by .github/workflows/add-stream.yml).
const community = keep => Promise.all([getJSON('community.json').catch(() => []), dead])
  .then(([cs, d]) => cs.filter(c => keep(c) && !d.includes(c.url)).map(c => ({ id: 'c:' + c.url, name: c.name, logo: c.logo, group: `${c.language} · community`, urls: [c.url] })));

const sources = {
  kannada: async () => [...await youtube(), ...await community(c => c.language === 'Kannada'), ...await playlist('languages/kan.m3u')],
  india: async () => [...await community(c => c.country === 'IN'), ...await playlist('countries/in.m3u')],
  world: async () => {
    const cc = $('country').value;
    return [...(cc ? await community(c => c.country === cc.toUpperCase()) : []), ...await playlist(cc ? `countries/${cc}.m3u` : 'categories/news.m3u')];
  },
};

let tab = 'kannada', channels = [], shown = [], current = null, hls = null, attempt = 0, stallTimer;
const cache = {};

function readFavs() {
  try { return JSON.parse(localStorage.getItem('tv-favs')) || []; } catch { return []; }
}
function writeFavs(f) {
  try { localStorage.setItem('tv-favs', JSON.stringify(f)); } catch { /* private mode: favourites just won't persist */ }
}
const isFav = c => readFavs().some(f => f.id === c.id);

async function load() {
  const key = tab === 'world' ? 'world:' + $('country').value : tab;
  $('country').hidden = tab !== 'world';
  $('status').textContent = 'ಲೋಡ್ ಆಗುತ್ತಿದೆ… loading channels';
  $('list').innerHTML = '';
  try {
    channels = tab === 'favs' ? readFavs() : (cache[key] ||= await sources[tab]());
    render();
  } catch {
    delete cache[key];
    $('status').textContent = 'Could not reach the channel list. Check your connection and try again.';
  }
}

function render() {
  const q = $('filter').value.trim();
  shown = channels.filter(c => matches(c, q));
  $('status').textContent = tab === 'favs' && !channels.length
    ? 'No favourites yet. Tap ♥ on any channel to save it here.'
    : `${shown.length} ವಾಹಿನಿಗಳು · ${shown.length} channels`;
  $('list').replaceChildren(...shown.map(item));
  showOffline();
}

// Kannada channels with no free stream (offline.json, rebuilt nightly), minus any that are on air here after all.
const offline = getJSON('offline.json').catch(() => []);
async function showOffline() {
  const box = $('offline');
  box.hidden = tab !== 'kannada';
  if (box.hidden) return;
  const live = channels.map(c => c.name.toLowerCase());
  const list = (await offline).filter(o => !live.some(n => n.includes(o.name.toLowerCase())));
  $('offlineCount').textContent = list.length;
  $('offlineList').replaceChildren(...list.map(o => {
    const li = document.createElement('li');
    li.textContent = `${o.name} · ${o.reason === 'paid' ? 'ಪಾವತಿ ವಾಹಿನಿ · pay channel' : 'ಉಚಿತ ಸ್ಟ್ರೀಮ್ ಇಲ್ಲ · no free stream'}`;
    return li;
  }));
}

function item(c) {
  const li = document.createElement('li');
  li.className = 'st' + (current?.id === c.id ? ' playing' : '');
  li.dataset.id = c.id;
  li.tabIndex = 0;
  li.setAttribute('role', 'button');
  li.setAttribute('aria-label', `Watch ${c.name}`);
  const img = document.createElement('img');
  img.alt = ''; img.loading = 'lazy';
  if (c.logo?.startsWith('https://')) img.src = c.logo;
  img.onerror = () => img.removeAttribute('src');
  const meta = document.createElement('div');
  meta.className = 'meta';
  const b = document.createElement('b'); b.textContent = c.name;
  const sp = document.createElement('span'); sp.textContent = describe(c);
  meta.append(b, sp);
  const fav = document.createElement('button');
  fav.className = 'fav' + (isFav(c) ? ' on' : '');
  fav.textContent = '♥';
  fav.setAttribute('aria-label', 'Toggle favourite');
  fav.onclick = e => { e.stopPropagation(); toggleFav(c); fav.classList.toggle('on', isFav(c)); };
  li.append(img, meta, fav);
  li.onclick = () => play(c);
  li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(c); } };
  return li;
}

const describe = c => [c.group.replace(/;/g, ', '), c.urls?.length > 1 && `${c.urls.length} sources`].filter(Boolean).join(' · ');

function toggleFav(c) {
  const f = readFavs();
  const i = f.findIndex(x => x.id === c.id);
  i >= 0 ? f.splice(i, 1) : f.push(c);
  writeFavs(f);
  if (tab === 'favs') { channels = f; render(); }
}

function stop() {
  clearTimeout(stallTimer);
  hls?.destroy(); hls = null;
  video.pause();
  video.removeAttribute('src');
  video.load();
  $('yt').src = 'about:blank';
}

function play(c) {
  stop();
  current = c;
  attempt = 0;
  $('screen').hidden = false;
  $('pName').textContent = c.name;
  mark(c, 'playing');
  $('screen').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  if (c.yt) {
    video.hidden = true; $('yt').hidden = false;
    $('yt').src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(c.v)}?autoplay=1`;
    $('pInfo').textContent = 'YouTube live';
    return;
  }
  video.hidden = false; $('yt').hidden = true;
  tryUrl();
}

function tryUrl() {
  const n = attempt, url = current.urls[n];
  hls?.destroy(); hls = null;
  clearTimeout(stallTimer);
  $('pInfo').textContent = 'ಸಂಪರ್ಕಿಸುತ್ತಿದೆ… connecting';
  if (!video.canPlayType('application/vnd.apple.mpegurl') && window.Hls?.isSupported()) {
    hls = new Hls();
    hls.on(Hls.Events.ERROR, (_, d) => d.fatal && fail(n));
    hls.loadSource(url);
    hls.attachMedia(video);
  } else {
    video.src = url; // Safari and iOS play HLS natively
  }
  video.play().catch(e => { if (e.name === 'NotSupportedError') fail(n); });
  stallTimer = setTimeout(() => fail(n), 15000); // some dead streams just hang instead of erroring
}

function fail(n) {
  if (n !== attempt || !current) return; // a stale error from a source we already moved past
  clearTimeout(stallTimer);
  if (++attempt < current.urls.length) {
    $('pInfo').textContent = `ಲಭ್ಯವಿಲ್ಲ, ಮುಂದಿನ ಮೂಲ… unavailable, trying source ${attempt + 1} of ${current.urls.length}`;
    return tryUrl();
  }
  stop();
  $('pInfo').textContent = 'ಈ ವಾಹಿನಿ ಈಗ ಲಭ್ಯವಿಲ್ಲ · This channel is unavailable right now. Try another.';
  mark(current, 'dead');
}

function mark(c, cls) {
  document.querySelectorAll('.st').forEach(el => {
    const me = el.dataset.id === c.id;
    if (cls === 'playing') el.classList.toggle('playing', me);
    else if (me) el.classList.add(cls);
  });
}

video.onplaying = () => {
  clearTimeout(stallTimer);
  $('pInfo').textContent = current.urls.length > 1 ? `source ${attempt + 1} of ${current.urls.length}` : 'live';
};
video.onerror = () => { if (!hls && video.getAttribute('src')) fail(attempt); };
$('pClose').onclick = () => { stop(); current = null; $('screen').hidden = true; mark({}, 'playing'); };

document.querySelectorAll('nav.tabs button').forEach(btn => btn.onclick = () => {
  document.querySelectorAll('nav.tabs button').forEach(b => b.classList.toggle('active', b === btn));
  tab = btn.dataset.tab;
  load();
});
$('filter').oninput = render;
$('country').onchange = load;

getJSON('https://iptv-org.github.io/api/countries.json').then(cs => {
  const opts = [new Option('🌐 ಸುದ್ದಿ · World news', '')];
  cs.sort((a, b) => a.name.localeCompare(b.name))
    .forEach(c => opts.push(new Option(`${c.flag || ''} ${c.name}`, c.code.toLowerCase())));
  $('country').replaceChildren(...opts);
}).catch(() => {});

load();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

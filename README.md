# ಟಿವಿ ಸಂಚಯ · TV Sanchaya

[![TV Sanchaya](img/og.png)](https://tv.sanchaya.net)

A simple, static live-TV player for free Kannada channels first, then India and the world. Live at https://tv.sanchaya.net (GitHub Pages; no backend). Sister site of [ರೇಡಿಯೋ ಸಂಚಯ](https://radio.sanchaya.net).

- **ಕನ್ನಡ** – Kannada channels: news, DD Chandana, devotional, music, plus official YouTube live streams
- **ಭಾರತ** – channels from across India · **ಜಗತ್ತು** – world news, or pick any country · **ಮೆಚ್ಚಿನವು** – favourites saved in your browser
- If a stream fails, the player tries the channel's next source by itself. Installable as an app.

Channel lists load live from the open [iptv-org](https://github.com/iptv-org/iptv) playlists. Only HTTPS streams are listed, because browsers block plain-HTTP video on an HTTPS page, and streams that need a custom referrer are skipped. Pay channels (Colors, Zee entertainment, Star, Sun, Sony and similar) are hidden: they have no legal free stream. The list is `PAID` in `channels.js`.

Kannada channels with no free stream (pay channels, or none public) are listed at the bottom of the Kannada tab from `offline.json`, rebuilt nightly by `scripts/offline.mjs`.

**Add a stream:** the site links to an issue form. `.github/workflows/add-stream.yml` validates the form (HTTPS HLS `.m3u8` or an official YouTube channel page, no pay channels), tests that the stream plays in a browser, adds it to `community.json` or `youtube.json`, replies and closes the issue. Remove a bad entry by deleting it from that file.

`youtube.json` holds hand-picked official YouTube live channels (`name`, `yt` channel id, `logo`). A GitHub Action (`.github/workflows/check-streams.yml`) tests the Kannada and India streams daily and lists the ones a browser cannot play in `dead.json`, which the page hides.

Missing a channel? Add it to [iptv-org](https://github.com/iptv-org/iptv/blob/master/CONTRIBUTING.md) and it appears here automatically.

Run locally: `python3 -m http.server` and open http://localhost:8000. Test: `node test/channels.test.mjs`.

© [ಸಂಚಯ](https://sanchaya.org) ಮತ್ತು [ಸಂಚಿ ಫೌಂಡೇಶನ್](https://sanchifoundation.org)

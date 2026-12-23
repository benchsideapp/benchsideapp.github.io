# BenchSide website

A plain static site: `index.html`, `site.css`, `js/`, `img/`, `fonts/`. No build step.

- `app/` is the browser version of the app and `download/` holds the newest Android file with `latest.json`. Both are written by `scripts/publish_site.py` in the app's repository; do not edit them here. The download buttons and the app's own update check read `latest.json`.
- `js/art.js`, `js/art-flask.js`, `js/icons.js` and `fonts/` are copies from the app. Copy them again when the app's drawings change.
- The tool gallery's words are in `js/tools.js`; its pictures are `img/<name>.webp`, 560 × 1212. `img/c_<colour>.webp` and `img/c_<colour>_d.webp` are Home in each colour, light and dark.
- The AI key guide is in `js/site.js` (`P`). Its picture is `img/aikey.webp`.

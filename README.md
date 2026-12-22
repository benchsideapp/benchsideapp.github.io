# BenchSide website

A plain static site: `index.html`, `site.css`, `js/`, `img/`, `fonts/`. No build step.

- The download buttons read the newest release from the GitHub API in the visitor's browser, so they follow a new app build by themselves. If that lookup fails they use the file address written in `index.html` (two `data-apk` links): update it, and the version text, with every release, before an old release is deleted.
- `js/art.js`, `js/art-flask.js`, `js/icons.js` and `fonts/` are copies from the app (`BenchSide/docs`). Copy them again when the app's drawings change.
- The tool gallery's words are in `js/tools.js`; its pictures are `img/<name>.webp`, 560 × 1212.
- The AI key guide is in `js/site.js` (`P`). Its picture is `img/aikey.webp`.

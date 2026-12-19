# aelos.app

The public website for Aelos, the sailing instruments app from Pelorus Labs LLC. Plain HTML and CSS in `public/`, no build step. Same setup as `peloruslabs-site`.

Right now it is a "coming soon" page (marked `noindex`) with the layered 3D phone: a live, tappable mock of the Aelos gauges screen driven by a small sailing simulation.

| URL | File | What |
|---|---|---|
| `/` | `public/index.html` | Home page with the 3D phone |
| `/showcase` | `public/showcase.html` | Tuning page: the same phone plus a control panel for every setting |
| anything else | `public/404.html` | |

The phone's markup is duplicated in `index.html` and `showcase.html`; change both together. Its styles are in `public/css/showcase.css`, the animation in `public/js/showcase.js`, and every default value in `public/js/settings.js`. Any setting can be overridden in the URL on either page (for example `/?yaw=-10`).

## Themes

Every page has three themes: light, dark and night (the red night-vision theme). `public/js/theme.js` sets `data-theme` on `<html>`: it follows the visitor's system light/dark setting until they pick one with the switch by the phone, and remembers the pick. `?theme=light|dark|night` forces one for a single visit.

- Page colours (`--ink`, `--chalk` and so on) are in `public/css/site.css`.
- The phone screen's colours (`--a-*`) are in `public/css/showcase.css`. They are copied from the app's theme roles in `src/core/theme/tokens.ts` in the Aelos repo; if the app's palette changes, update them here.
- The phone's hardware stays dark in every theme, and the `/showcase` control panel keeps its own dark look.

## Preview locally

```bash
node dev.mjs
```

Then open http://127.0.0.1:4174. The dev server resolves `/page` to `page.html` the same way GitHub Pages does.

## Hosting

GitHub Pages, deployed by `.github/workflows/deploy.yml` on every push to `main`. The workflow publishes the `public/` folder as is. The custom domain `aelos.app` is set in the repo's Pages settings (not a `CNAME` file). DNS stays at GoDaddy.

## To do before go-live

- [ ] Point the `aelos.app` web records at GitHub Pages (GoDaddy DNS):
  - Remove the two parked `A` records on `@`, then add four `A` records on `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`.
  - Change the `www` `CNAME` to `mistacolin.github.io`.
- [ ] Wait for GitHub to issue the certificate, then turn on "Enforce HTTPS" in the repo's Pages settings. `.app` domains only load over HTTPS, so the site will not open in a browser until the certificate exists.
- [ ] Build the real site, then remove the `noindex` meta tag from `public/index.html`.

## Rules

- No em dashes in copy (house rule from the Aelos store listing).
- The app is Aelos. The company is Pelorus Labs LLC; never call the app "Pelorus".
- Privacy and support pages live on peloruslabs.co. Link to them rather than copying them here.
- Fonts are Geist and Geist Mono (SIL Open Font License), the same faces the app uses.

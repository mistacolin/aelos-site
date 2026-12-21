# aelos.app

The public website for Aelos, the sailing instruments app from Pelorus Labs LLC. Plain HTML and CSS in `public/`, no build step. Same setup as `peloruslabs-site`.

Right now it is a one-page site for an app that is not out yet (marked `noindex`). The hero is the layered 3D phone: a live, tappable mock of the Aelos gauges screen driven by a small sailing simulation. Below it are six sections (reading at a glance, building pages, supported gateways, autopilot, remote viewing, and what is on the way) and a closing section.

| URL | File | What |
|---|---|---|
| `/` | `public/index.html` | Home page: the 3D phone, then the feature sections |
| `/privacy` | `public/privacy.html` | Privacy policy. Privacy URL for App Store Connect and Play Console |
| `/support` | `public/support.html` | Support page. Support URL for the store listings |
| `/showcase` | `public/showcase.html` | Tuning page: the same phone plus a control panel for every setting |
| anything else | `public/404.html` | |

The phone's markup is duplicated in `index.html` and `showcase.html`; change both together. Its styles are in `public/css/showcase.css`, the animation in `public/js/showcase.js`, and every default value in `public/js/settings.js`. Any setting can be overridden in the URL on either page (for example `/?yaw=-10`).

The home page's sections are styled in `public/css/home.css` and fade in on scroll through `public/js/home.js`. Their figures are live app gauges, not screenshots: `home.js` builds them (any element with `class="app"` and a `data-app` list), `home.css` styles them with the phone's theme colours, and they show the same readings as the phone because `showcase.js` publishes its simulation on the feed in `public/js/gaugekit.js`, which also holds the shared wind dial drawing. The autopilot panel in the page steers the same simulated boat as the phone. Feature claims follow the app's store listing and the Support page; the "On the way" section lists features that exist in the app but are not in the first release, so check it against the app before each launch.

## Themes

`public/js/theme.js` sets two attributes on `<html>`:

- `data-theme`, the page: light or dark, always the visitor's system setting. Page colours (`--ink`, `--chalk` and so on) are in `public/css/site.css`.
- `data-screen`, the phone screen: light, dark or night (the red night-vision theme). It matches the page until the visitor picks one with the icon switch at the phone's top left corner, and the pick is remembered. The screen's colours (`--a-*`) are in `public/css/showcase.css`. They are copied from the app's theme roles in `src/core/theme/tokens.ts` in the Aelos repo; if the app's palette changes, update them here.

The phone's hardware stays dark whatever the screen shows, and the `/showcase` control panel keeps its own dark look. For screenshots, `?theme=light|dark` forces the page and `?screen=light|dark|night` the phone.

## Cache busting

GitHub Pages lets browsers keep each file for ten minutes, so after a deploy a visitor can get the new HTML with an old stylesheet or script. The pages link their CSS and JS with a `?v=N` suffix to prevent that. When you change any file in `public/css` or `public/js`, raise the number in every HTML file in `public/` and in the `import` lines of `public/js/home.js` and `public/js/showcase.js`. Keep it the same number everywhere: the two scripts share `gaugekit.js`, and a different suffix would load it twice and split the gauge feed.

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
- [ ] **The live site says the app is out before it is.** Pushed on 2026-12-20 at Colin's request, ahead of App Store approval. The store buttons link to `https://apps.apple.com/app/id6782714396` (the ID is `ascAppId` in the app repo's `eas.json`), which will not resolve until the app is approved. Check both buttons once it is.
- [ ] **Privacy policy placeholders.** Three values are highlighted on `/privacy` (search `class="confirm"`): effective date, Supabase region, backup retention. Fill them before the privacy URL goes into App Store Connect or Play Console.
- [ ] Build the real site, then remove the `noindex` meta tag from `public/index.html`.

## Rules

- No em dashes in copy (house rule from the Aelos store listing).
- The app is Aelos. The company is Pelorus Labs LLC; never call the app "Pelorus".
- Privacy and support pages live here, styled by `public/css/doc.css`; peloruslabs.co only redirects to them. The contact addresses stay `support@` and `privacy@peloruslabs.co`.
- `public/privacy.html` mirrors `docs/store/privacy-policy.md` in the Aelos repo, and its "what we collect" content must match `docs/store/privacy-forms.md`. Change them together.
- Fonts are Geist and Geist Mono (SIL Open Font License), the same faces the app uses.

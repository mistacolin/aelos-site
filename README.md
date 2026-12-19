# aelos.app

The public website for Aelos, the sailing instruments app from Pelorus Labs LLC. Plain HTML and CSS in `public/`, no build step. Same setup as `peloruslabs-site`.

Right now it is a single "coming soon" placeholder (marked `noindex`) so the hosting can be proven end to end before the real site is built.

| URL | File |
|---|---|
| `/` | `public/index.html` |
| anything else | `public/404.html` |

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

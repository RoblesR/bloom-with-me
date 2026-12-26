# Installing Bloom on a phone (PWA)

Bloom can be added to an iPhone or Android home screen so it opens like an app (full screen, its own
icon). That only works on a **published HTTPS site** that serves the files below. A GitHub commit is
not enough: grok.me does not auto-deploy from the repo (see the research notes at the end).

## What's in the repo

| File | Role |
| --- | --- |
| `public/manifest.webmanifest` | Name, colors, `standalone` display, 192 and 512 icons, plus a maskable 512 icon |
| `public/icons/icon-192.png`, `icon-512.png`, `icon-512-maskable.png` | Home-screen icons, the watercolor Bloom With Me logo on warm cream |
| `public/apple-touch-icon.png` | 180×180 watercolor Bloom With Me logo icon for iOS (Safari ignores SVG favicons for Add to Home Screen) |
| `public/sw.js` | Service worker: network-first for pages so a new deploy is seen immediately; cache-first for hashed `/assets/*`. **Never caches Supabase or `/auth/v1` (magic links, tokens).** |
| `src/lib/pwa/register.ts` | Registers `/sw.js` in production builds only |
| `src/lib/pwa/cachePolicy.ts` | The same cache rules, with tests. Keep in lockstep with `public/sw.js` |

`index.html` links the manifest and the Apple icon, and sets `apple-mobile-web-app-capable` /
`apple-mobile-web-app-title`.

## Site URL used in link previews (`og:url`, `og:image`)

Social crawlers need an **absolute** image URL. Both tags are built from `VITE_PUBLIC_SITE_URL` at
build time (see `.env.example`). The default, and the only `grok.me` address that actually serves
an app today, is `https://bloom-with-me.grok.me`. `https://bloomwithme.grok.me` (no hyphen) returns
xAI's "App not found" page, so it is not used for previews.

When you host on Vercel, Netlify, or a custom domain, set `VITE_PUBLIC_SITE_URL` to that origin
(no trailing slash) and rebuild.

## How a family installs it (once the new build is live)

- **iPhone / iPad (Safari):** open the live site → Share → **Add to Home Screen** → Add. Chrome and
  Firefox on iOS cannot add a PWA; it has to be Safari. iOS does not show an install banner.
- **Android (Chrome):** open the live site. Chrome should offer **Install app** / **Add to Home
  screen**. If it doesn't: menu → **Install app**. The site must be HTTPS, with the manifest and a
  registered service worker (this build has both).

## How to get this build onto a live HTTPS URL

Pushing to `main` does **not** update grok.me. Grok Build publishes the project that lives in the
Build *chat*, from the preview's **…** menu → **Publish Changes**. That chat still hosts the original
Grok-made app, not this Vite project, so "Publish Changes" there will not serve `public/sw.js`.

Practical path:

1. Connect [RoblesR/bloom-with-me](https://github.com/RoblesR/bloom-with-me) to **Vercel** or
   **Netlify**. Build command `npm run build`, output `dist`. Set `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, and `VITE_PUBLIC_SITE_URL` (your new origin). The repo already has
   `vercel.json` and `public/_redirects` so `/login` does not 404.
2. After the first deploy, add that origin's `/login` to Supabase → Authentication → URL Configuration
   (Redirect URLs). Change the Site URL when you're ready to make it the main address.
3. Install from that HTTPS URL using the iPhone and Android steps above.
4. Optional: in the original Grok Build chat, use the publish sheet's **Domain** tab only if you
   want a custom domain in front of the *old* grok.me app. To send people from
   `bloom-with-me.grok.me` to the new host, change that app's content to a short "we've moved" page
   with a link, or wait until Grok Build can host this Vite app (there is no documented way to
   import the GitHub repo into an existing grok.me site).

A ready-to-upload production zip is also at `/workspace/bloom-with-me-deploy/bloom-with-me-dist.zip`
(built with the env in `.env`, including the SPA fallback, `sw.js`, and the manifest at the zip root).

## About the earlier root files

A `sw.gs` (wrong extension, not `sw.js`) and a non-JSON `manifest.webmanifest` were committed at the
repo root. Vite only copies `public/` to the site root, those files were never registered, and even a
correct `sw.js` on GitHub would not appear on grok.me until this build is published on a real host.
They were replaced by the files in `public/`.

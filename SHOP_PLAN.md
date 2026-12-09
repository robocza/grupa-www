# Shop plan — handoff notes

Context for adding a small shop to this Astro site. These decisions were made in an earlier planning conversation; treat them as the agreed direction unless the owner says otherwise.

## Goals

- Sell a small catalog: **5–10 products, some with variants** (e.g. size/colour), Polish market.
- Low traffic (tens of visitors/day). Keep the site **static** wherever possible.
- **Non-technical editors** must be able to add/edit products **without a GitHub account**.
- **No lock-in to GitHub.** The repo is on GitHub today but will move to the owner's **self-hosted Gitea**.
- Customers must be able to choose **InPost Paczkomat (parcel locker)** delivery and **pick a locker on a map** during checkout.

## Agreed stack

| Part | Choice |
|---|---|
| Site + product pages | Astro, static output, hosted on **Netlify** |
| Product management | **Sveltia CMS** (Git-based, client-side, successor to Decap CMS) at `/admin` |
| CMS backend | **Gitea backend** — editors log in with accounts on the owner's Gitea instance |
| Repo hosting | **Gitea as primary**, **push mirror to GitHub** so Netlify keeps auto-deploying from GitHub |
| Cart | Client-side (localStorage), no backend |
| Delivery choice | **InPost Geowidget v5** on our own page, before redirecting to Stripe |
| Server code | **Netlify Functions** (via `@astrojs/netlify` on-demand routes) — only for checkout + webhook |
| Payment | **Stripe Checkout** (hosted) with cards and **BLIK**; Przelewy24 paused, see `PRZELEWY24_PLAN.md` |
| Fulfilment | Manual at first (InPost web panel); later ShipX API or a broker (Furgonetka/Apaczka) |

### Rejected options (and why)

- **WooCommerce / self-hosting on a small ARM board** — overkill for 10 products; maintenance burden.
- **Keystatic, Pages CMS** — tied to GitHub.
- **Decap + Netlify Identity / Git Gateway** — Git Gateway supports only GitHub/GitLab and is marked deprecated by Netlify.
- **Sanity** — good editor UX, but adds a hosted dependency; kept as a fallback if Git-based editing proves too awkward.
- **Stripe as the product catalog** — poor for rich product pages and gives editors access to the payment account.

## Key design decisions

1. **Products are content files in the repo**, edited via Sveltia, read by an Astro **content collection** with a Zod schema.
   - Each product: slug, name, description, images, active flag, and a **variants list** (label/options, price in PLN grosze, SKU, optional image, available flag).
2. **Prices live in the CMS, not in Stripe.** The checkout function looks up each cart item in the built catalog and creates line items with inline `price_data`. **Never trust prices sent from the browser.** No Stripe Products need to be created.
3. **Checkout flow:**
   1. Cart page (client-side).
   2. Delivery step: Paczkomat or courier. For Paczkomat, show the InPost Geowidget (`<inpost-geowidget>`, config `parcelCollect`, language `pl`); store the selected locker ID.
   3. POST to a Netlify Function that validates the cart, then creates a Stripe Checkout Session with:
      - only the selected shipping rate (`shipping_options` with inline `shipping_rate_data`),
      - locker ID + delivery method in `metadata`,
      - locker shown to the customer via `custom_text`,
      - `phone_number_collection` enabled (InPost needs phone/email for locker parcels),
      - shipping address collection only for courier delivery,
      - BLIK enabled (PLN currency); Przelewy24 paused, see `PRZELEWY24_PLAN.md`.
   4. Redirect to Stripe Checkout; success/cancel pages on our site.
4. **Webhook** (`checkout.session.completed`) as a Netlify Function: verify signature, then notify the owner with order details incl. locker ID. Later: create InPost shipment automatically.
5. **Stock**: manual for now (editor toggles a variant to unavailable). Optional later: counts in Netlify Blobs, decremented by the webhook, checked by the checkout function.

## Gitea / deployment notes

- Sveltia Gitea backend needs Gitea **1.20+** (faster on **1.24+**), **CORS enabled**, instance reachable over HTTPS from editors' browsers.
- Register Sveltia as an **OAuth2 application** in Gitea (non-confidential client, PKCE); redirect URI = `https://<site>/admin/`.
- Editors need **push access** to the repo. Consider Gitea branch protection with **protected file patterns** so editors can only change product content/media.
- Netlify cannot auto-deploy from Gitea directly → use Gitea's **push mirror to GitHub** and keep Netlify's GitHub integration. (Alternative later: Gitea Actions + `netlify deploy --prod`.)
- Until the repo moves to Gitea, Sveltia can be configured and tested locally; switch the backend config when the migration happens.

## Environment variables (Netlify)

- `STRIPE_SECRET_KEY` (the webhook and its secret will live in a separate repository, see "CMS and content repositories")
- `PUBLIC_INPOST_GEOWIDGET_TOKEN` (from the InPost business account)
- Owner notification settings (email provider / address) — TBD

## Before launch (non-code)

- Regulamin (terms) with returns, complaints and the 14-day right of withdrawal (with the model form), and a privacy policy. Customers accept both with Stripe's required checkbox in checkout, so the website needs no consent line of its own; the pages only have to exist at the URLs set in Stripe.
- Przelewy24 (paused) has its own website requirements, see `PRZELEWY24_PLAN.md`.
- Confirm fiscal receipt obligations with an accountant.

## Open questions

- Answered: Gitea is https://git.robocza.org (1.25.3 then, 28.4.0 as of 2026-11-22); Astro 4.16.6 then (Astro 7 since 2026-11-22, see "Dependency upgrade" below); shipping is pickup 0 zł / Paczkomat 18 zł / courier 20 zł, no free-shipping threshold.
- Order notifications: to be designed in a separate repository (2026-10-18). Decided so far: emails from and to `sklep@robocza.org`; no email to the customer for now, Stripe's receipt is the confirmation (2026-10-25, the owner makes sure it has everything needed); our own customer email will be added later; robocza.org is already verified in MailerSend.
- Netlify production branch: `main` (answered).
- Hosting: stay on Netlify with the public GitHub mirror for now; options for a private repository or self-hosting are in `HOSTING_PLAN.md` (2026-10-20).

## Suggested order of work

1. Inspect the repo (Astro version, structure, existing content collections, adapter).
2. Add the `products` content collection schema with variants.
3. Add Sveltia CMS (`/admin` page + config) mapped to that collection; test locally.
4. Product listing + product detail pages with variant selection.
5. Client-side cart.
6. Delivery step with InPost Geowidget.
7. Netlify adapter + checkout function (Stripe Checkout Session).
8. Success/cancel pages + webhook function.
9. Gitea migration, push mirror, switch Sveltia backend to Gitea.

## Progress (as of 2026-10-14)

Work is on branch `feature/shop`, PR #6 against `develop` (Netlify deploy preview:
https://deploy-preview-6--fastidious-moxie-126f16.netlify.app).

| Step | Status | Where |
|---|---|---|
| 1. Inspect repo | Done | Astro 4 legacy content collections (now content layer, `src/content.config.ts`), Tailwind |
| 2. Products collection | Done | `src/content.config.ts`, `src/content/products/` (+ `images/`) |
| 3. Sveltia CMS | Done; Gitea backend, branch `feature/shop` until merge | `public/admin/` |
| 4. Listing + product pages | Done | `src/pages/sklep.astro`, `src/pages/sklep/[slug].astro`, `src/lib/shop.ts` |
| 5. Cart | Done | `src/lib/cart.ts`, `src/pages/sklep/koszyk.astro`, `/sklep/katalog.json` |
| 6. Delivery + Geowidget | Done | `src/pages/sklep/dostawa.astro`, prices in `src/lib/shipping.ts` |
| 7. Checkout function | Done, tested on preview (test mode) | `src/pages/api/checkout.ts`, `src/lib/checkout.ts` |
| 8. Success/cancel | Done; webhook and emails moved out of this repo (to be built in another repository) | `src/pages/sklep/dziekujemy.astro`, cancel -> `/sklep/dostawa/?anulowano` |
| 9. Gitea migration | Done (2026-10-17); merged to `main` 2026-10-25 | see below |

Decisions made along the way:

- Only shop images are optimised (custom service `src/lib/image-service.ts`, opt-in via `optimize`). Sharp/WebP visibly ruins the blog's dithered images, so they are served as is. Netlify Image CDN is disabled for the same reason.
- Netlify adapter `@astrojs/netlify` 8.x (Astro 7; was 5.x with `output: "hybrid"` on Astro 4), default static output: pages are static, only `/api/checkout` and `/sklep/dziekujemy` (`prerender = false`) run on demand.
- Components rendered on demand must not import `astro.config.mjs` (crashes the function); locales live in `src/i18n.mjs`.
- Shop is Polish only and not linked from the homepage/nav (owner's choice for now).
- Max 10 pcs per cart line (`MAX_QUANTITY` in `src/lib/cart.ts`). SKUs must be unique across products (build fails otherwise).
- Sveltia: stock photos and URL input disabled (Astro `image()` needs files in the repo); empty optional fields omitted. Image fields only accept `.jpg, .jpeg, .png, .webp, .avif, .gif`: Astro can't process other formats (e.g. `.jfif`, `.heic`), and the products schema fails the build with a clear message if one gets in.

Local dev:

- Node 26 and npm run in the docker container; `just build-dev` starts the dev server (`npm run dev` inside the container). The image pins Deno 2.9.5 for the Netlify adapter's dev server (see the Dockerfile comment).
- In dev, the adapter's Image CDN emulation is off (`devFeatures: {images: false}`): it fetches originals over plain HTTP, which fails on the HTTPS dev server.
- HTTPS via self-signed cert (`just dev-cert`, gitignored in `.docker/certs/`).
- Site at https://gr.local (port 443 via gitignored `docker-compose.override.yml`). The InPost token is bound to domains without a port, so `gr.local:4321` gets "Brak dostępu".
- Env vars in `.env`: `PUBLIC_INPOST_GEOWIDGET_TOKEN`, `STRIPE_SECRET_KEY` (test mode). Same on Netlify.

### Before merging / launch

- [x] CMS moved to grupa-cms (cms.robocza.org), content to grupa-content, synced here by the "Sync content" workflow (see "CMS and content repositories").
- [ ] After merging: check that a CMS save triggers the webhook and the sync commits to `main` (until then deliveries fail because the workflow isn't on `main`).
- [x] Merge on Gitea (not with GitHub's merge button; the mirror would overwrite it).
- [x] Test product turned into the real `makroskop` product via the CMS.
- [x] Inactive example product `przyklad` deleted (`book.png` is a real Makroskop photo and stays).
- [x] Activate BLIK in Stripe **live** mode; switch Netlify `STRIPE_SECRET_KEY` to a live **restricted key** with only "Checkout Sessions: Write" (Developers → API keys → Create restricted key), not the full secret key. If it leaks, it can only create and read checkout sessions. No code change needed.
- [x] In Stripe **live** mode, set the terms of service and privacy policy URLs (Settings → Business details → Public). Checkout requires terms consent and fails without them (done in the sandbox).
- [ ] Legal items from "Before launch" above.
- [x] In Stripe **live** mode, turn on receipts (Settings → Customer emails → Successful payments) and check what they contain.
- [x] Netlify env vars per deploy context: Production = Stripe **live** `STRIPE_SECRET_KEY`; Deploy previews = sandbox key.

### Step 9 (Gitea)

Repo: `grupa-robocza/grupa-www` on Gitea (private), SSH `git@git.robocza.org:grupa-robocza/grupa-www.git`.
GitHub `robocza/grupa-www` (public) is only updated by the push mirror. Don't push to it, and don't use the CMS until it is switched to Gitea: commits made on GitHub are overwritten by the next mirror sync.

The GitHub Action that updated the blog submodule (`.github/workflows/update_submodule.yml`) is removed: it committed on GitHub, which the push mirror would overwrite. Until it's reintroduced with Gitea Actions (planned), update the blog manually with `just git-submodule-sync`. `dispatch_update.yml` in the blog repo now dispatches to nothing; disable it there too.

Owner's tasks:

1. ~~Gitea: create the org, migrate the repo from GitHub as a normal repo (not a mirror), all branches.~~ Done.
2. ~~Push mirror to `https://github.com/robocza/grupa-www.git` with a GitHub fine-grained PAT (Contents + Workflows RW, as the password), sync on push.~~ Done. Renew the token before it expires, or GitHub/Netlify stop updating.
3. ~~Enable CORS~~ Done, via `GITEA__cors__*` environment variables in Coolify (Gitea's compose file):
   `[cors] ENABLED = true`, `ALLOW_DOMAIN` = site, `https://gr.local`, preview URLs; `METHODS = GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS`; `HEADERS = Content-Type,User-Agent,Authorization`.
4. ~~OAuth2 app~~ Done (`app_id` in `public/admin/config.yml`). It's under the `grupa-robocza` org (not confidential), redirect URIs `https://grupa.robocza.org/admin/`, `https://gr.local/admin/index.html`, preview `/admin/`. Share the Client ID.
5. Editors: Gitea accounts with write access; branch protection with unprotected file pattern `src/content/products/**` (verify it applies to API commits).
6. Point local clones at Gitea; stop pushing to GitHub directly. (Done for the owner's checkout: `origin` = Gitea, `github` remote is fetch-only.)

Then (code): ~~switch `public/admin/config.yml` to `backend: gitea`~~ and ~~add `app_id`~~ (done; "Sign In with Gitea" tested). The CMS now lives in grupa-cms and edits `main` of grupa-content. Add new deploy-preview or site URLs to both the OAuth app's redirect URIs and `GITEA__cors__ALLOW_DOMAIN` if the CMS should work there. Make GitHub private too if the code should not be public.

Later: reintroduce automatic blog submodule updates with Gitea Actions (needs a runner).

## CMS and content repositories (set up and tested 2026-10-18)

Goal: editors never get access to this repo, and editing stays easy.

- `grupa-robocza/grupa-content` (editors have write access): data only, `products/*.md` and `products/images/`, later the blog and other content types. Set up with the current products.
- `grupa-robocza/grupa-cms` (admins only): Sveltia `public/index.html` (pinned, with SRI) and `public/config.yml`, editing grupa-content. Static site at https://cms.robocza.org, preferably on Coolify (publish directory `public`, no build step); it only redeploys when the CMS itself changes.
- Content reaches this repo through the Gitea Actions workflow `.gitea/workflows/sync-content.yml`: it copies grupa-content's `products/` into `src/content/products/` and commits to the branch it runs on. grupa-content has a webhook that calls Gitea's workflow dispatch API for this workflow on every push to `main` (the push payload's `"ref": "refs/heads/main"` selects `main` here), so every CMS save is committed to `main` and deployed. It can also be run by hand on any branch (e.g. `feature/shop` for testing).
- Bot account `content-sync`: org team with Code Read + Actions Write on grupa-www and Code Read on grupa-content. One token (`write:repository`) in grupa-content's webhook Authorization header and as the Actions secret `CONTENT_SYNC_TOKEN` here. Pushing uses the built-in Actions token. Nothing runs in grupa-content, so editors can't run code with these credentials.
- `src/content/products/` stays tracked here but is owned by the sync; don't edit it by hand.
- `public/admin/` is removed here. OAuth app redirect URI becomes `https://cms.robocza.org/`; Gitea CORS `https://cms.robocza.org`.
- The Zod schema (here, `src/content.config.ts`) and `config.yml` (grupa-cms) must be kept in sync by hand.
- Sveltia is pinned in grupa-cms (0.270.1 since 2026-11-22). Versions before ~0.270 took Gitea 28.x for Forgejo and failed after sign-in with "There was an error while loading site data"; after a Gitea upgrade, check the CMS still loads.
- Webhooks and order emails will live in another repository (to be discussed).

## Dependency upgrade (2026-11-22)

Everything was upgraded to the latest versions, one step per commit: Node 26 (Docker, `.node-version`, `engines`), Yarn → npm, Make → `just`, Tailwind 3 → 4 (config in `src/styles/global.css`), Astro 4 → 5 → 7 with `@astrojs/netlify` 8, sharp 0.35, TypeScript 6. URLs and the rendered pages stayed the same (checked with screenshots and the built file list). Things that matter for the shop:

- Entry ids replace `slug`: product URLs still come from the file names.
- `compressHTML: true` keeps Astro 6's whitespace handling; Astro 7's default dropped spaces between inline elements.
- Astro 6+ never upscales images, so a variant larger than the source image comes out at the source's size.
- TypeScript 7 is held back: Astro's editor plugin and `astro check` don't support it yet. `tsconfig.json` is ready for it.
- To do: check checkout on a Netlify deploy (tested locally with the built function and Stripe test mode only).

## Direct purchase / buy-now page (2026-12-09)

For selling at events (e.g. book talks, through a QR code): buy one product without the cart, still through the shop.

- `/sklep/kup/<slug>` exists for every active product (variant, quantity, delivery, pay). It is not linked from the site; links are shared by hand (e.g. `/kup-kjut-akceleracjonizm` redirects to the book's page).
- The delivery block is shared with `/sklep/dostawa`: `src/components/DeliveryOptions.astro` + `src/lib/delivery-form.ts`.
- Checkout takes `source: 'cart' | 'direct'` (direct = exactly one product) and stores it in the session metadata. `dziekujemy` only empties the cart for cart orders; a cancelled direct payment returns to the buy-now page.
- Delivery method `event`, "Odbiór na miejscu (wydarzenie)", 0 zł: `directOnly` in `src/lib/shipping.ts`, so only the buy-now page offers it (preselected) and the server rejects it for cart orders. Someone choosing it from home is handled by contacting them (owner's decision, no CMS events collection).
- For `event` Stripe asks no phone number (InPost was the reason it is required). The billing address stays required: the admin panel needs the customer's country to import an order, and with `auto` Stripe may collect no address (e.g. BLIK). Making it optional needs a change in administracja first.
- `dziekujemy` shows a large "Opłacone" box for `event` orders, shown to the seller at the stand.
- Admin panel: the `event` shipping rate is created automatically from `metadata.code`. Sellers mark these orders "zrealizowane" by hand, on purpose. Idea for later: a quick way to do that on a phone.

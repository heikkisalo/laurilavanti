# Baseline — laurilavanti.fi before the redesign

A frozen record of the site as it stood at upstream commit `dfe5d455f9a9f703a0de2b1e9ac71157e0f18b3f` (2026-08-03), captured before any redesign work began. The point is to be able to answer, at any later moment, *"was this already like that, or did I break it?"*

Scope of the redesign this supports: **restructure + reskin, staying on Astro**, keeping the MDX content and the URL surface.

| File | What it is |
|---|---|
| [`RESULTS.md`](./RESULTS.md) | Proof the baseline commit builds and tests green, with tool versions |
| [`design-system.md`](./design-system.md) | Design tokens, typography, colour, spacing, 53 components, 4 layouts |
| [`seo.md`](./seo.md) | URL surface, redirects, hreflang, JSON-LD, feeds — what must not regress |
| [`urls.csv`](./urls.csv) | 704 rows, one per built HTML page |
| [`content.csv`](./content.csv) | 195 rows — 65 posts × 3 locales |
| [`screenshots/`](./screenshots/) | 74 full-page "before" shots, desktop + mobile, ~64 MB |

## Regenerating

```bash
npm run build && node scripts/baseline/inventory.mjs
```

```bash
npm run preview & node scripts/baseline/capture.mjs
```

`capture.mjs` takes `--all` to shoot all 309 sitemap URLs instead of one page per template, and honours `BASE_URL` (default `http://localhost:4321`) if you want to shoot production instead of a local build.

## Headline numbers

- **704** built HTML pages = **313** real pages + **391** redirect stubs
- **309** sitemap URLs, 103 per locale — byte-identical to the live sitemap
- **65** blog posts × 3 locales; **31** tags → 93 category pages
- **53** Astro components, **4** layouts, **1** breakpoint (1200px)
- **745** unit tests, **386** E2E tests, 100% line coverage

## Three things worth knowing before you design

1. **The redirect surface is bigger than the site.** 391 of 704 built pages exist only to redirect — including 103 pre-i18n Finnish URLs (`/blogi/*`, `/kategoria/*`). This is a decade of inbound links for a working politician. See [`seo.md`](./seo.md).
2. **Lauri has already drafted a rebrand.** `upstream/feat/visual-rebrand-draft` — 9 commits from 2026-07-17, unmerged: a new open-source heading font, a `forestGreen` palette replacing the teal, a `NameLogo` wordmark component, and a WCAG-driven move to unitless line-heights. Read it before designing anything. See [design-system.md § Prior art](./design-system.md#prior-art-an-unmerged-rebrand-draft).
3. **The single 1200px breakpoint is a rule, not an accident.** The repo's own spec forbids adding a second one. A restructure will collide with this; decide deliberately.

## Caveats

- Screenshots come from a **local production build**, not the live site. Images still load from the Cloudflare Images CDN, so capture needs network and is not fully hermetic. The MailerLite newsletter embed is third-party and may render differently between runs.
- The committed Playwright screenshot baselines under `tests/e2e/**-snapshots/` are **Linux** (from `ubuntu-latest` CI). The macOS equivalents generated here are a separate, local-only set — see [`RESULTS.md`](./RESULTS.md).
- Cloudflare edge headers (CSP, `x-frame-options`, image rewrite rule) are not reproduced by a local build. They are recorded in [`seo.md`](./seo.md) but must be verified against production.

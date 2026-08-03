# URL & SEO baseline

Captured at upstream commit `dfe5d455f9a9f703a0de2b1e9ac71157e0f18b3f` (2026-08-03), from a local `npm run build`.

Regenerate with:

```bash
npm run build && node scripts/baseline/inventory.mjs
```

Outputs [`urls.csv`](./urls.csv) (704 rows, one per built HTML page) and [`content.csv`](./content.csv) (195 rows, 65 posts × 3 locales).

**This is the highest-stakes part of the baseline.** It is a sitting municipal politician's site with a decade of accumulated inbound links, and a restructure is exactly where URLs quietly break.

---

## Verified against production

The local build's sitemap is **identical to the live sitemap** — 309 URLs, 103 per locale, zero set difference. The fork reproduces production.

The only apparent difference is encoding: two Swedish slugs contain `ä` (`.../38/en-kall-skord-for-kyrkslätt/`, `.../39/fullmaktigemotion-arlig-pride-flaggning-i-kyrkslätt/`) and appear percent-encoded in the XML but literal on disk. Anything comparing these two sets must `decodeURIComponent` first — the inventory script does.

## The URL surface: 704 pages

Only 44% of built pages are content. The rest is redirect infrastructure, and it is the part most likely to be lost in a rewrite.

| | Count | |
|---|---:|---|
| **Real pages** | **313** | |
| — blog posts | 195 | 65 × 3 locales |
| — category pages | 93 | 31 tags × 3 |
| — standard pages | 21 | home, about, contact, blog index, blog/all, newsletter, privacy-policy × 3 |
| — recommendations | 3 | see caveat below |
| — 404 | 1 | |
| **Redirect stubs** | **391** | |
| — post-id → slug | 195 | `/{lang}/blog/{id}/` → canonical slug |
| — pre-i18n legacy | 103 | `/blogi/*`, `/kategoria/*`, `/minusta`, `/ota-yhteytta`, `/about-me`, `/om-mig` |
| — changed category slugs | 72 | `/{lang}/category/{old}/` |
| — changed post slugs | 17 | `/{lang}/blog/{id}/{old-slug}/` |
| — `/{lang}/topics/` | 3 | → `/{lang}/blog/` |
| — root | 1 | `/` → `/{lang}/` by `Accept-Language` |

Of the 313 real pages, **309 are in the sitemap** — the 4 excluded are the 404 and the three recommendations pages, both deliberate (`astro.config.mjs` filters recommendations, bare blog ids, and `/kategoria/`).

## Redirect mechanisms — three, not one

1. **Build-time static redirects.** `src/lib/redirects.ts` exports a 210-entry map consumed by `astro.config.mjs`'s `redirects` option. Emits `<meta http-equiv="refresh">` + `noindex` + `<link rel="canonical">` stubs. This is the entire pre-i18n URL history and **has no test coverage beyond `npm run audit:redirects`** (chain/dead-end audit).
2. **Dynamic id → slug 301.** `src/pages/[lang]/blog/[id]/index.astro`, one route covering all locales.
3. **Client-side slug correction.** The 404 page carries a `window.__postIndex` lookup (visible in the served `/sitemap.xml`) that rewrites a wrong slug to the right one in JS. Fragile but currently load-bearing.

`trailingSlash: 'always'` is set globally. Changing it would invalidate every entry in all three mechanisms at once.

## Structured data

JSON-LD is unusually thorough — 21 distinct `@type`s. This is a genuine asset and easy to lose in a rewrite. Built by `src/lib/jsonld.ts`.

| Type | Pages | Type | Pages |
|---|---:|---|---:|
| `Person` | 313 | `BlogPosting` | 195 |
| `BreadcrumbList` / `ListItem` | 288 | `ImageObject` | 195 |
| `WebPage` | 210 | `FAQPage` / `Question` / `Answer` | 174 |
| `CollectionPage` | 93 | `WebSite` | 4 |
| `ProfilePage` | 3 | `Organization`, `Occupation`, `PoliticalParty`, `City`, `Country`, `Place`, `CollegeOrUniversity`, `EducationalOrganization`, `HighSchool` | 6 each |

`Person` appears on **every** page — the author entity is site-wide, not per-post. `FAQPage` on 174 pages (58 posts × 3) comes from an optional `faq` field in post frontmatter.

## hreflang & canonical

Every localised real page carries a complete 4-entry alternate set — `fi`, `sv`, `en`, and `x-default` pointing at the Finnish URL:

```html
<link href="https://laurilavanti.fi/fi/about/" hreflang="fi" rel="alternate">
<link href="https://laurilavanti.fi/sv/about/" hreflang="sv" rel="alternate">
<link href="https://laurilavanti.fi/en/about/" hreflang="en" rel="alternate">
<link href="https://laurilavanti.fi/fi/about/" hreflang="x-default" rel="alternate">
```

Coverage: 310/313 real pages have all four; canonical on 309; `og:image` on 309; `description` on all 313.

> Attributes are emitted **alphabetically sorted** (enforced by eslint `astro/sort-attributes`), so `href` precedes `hreflang` and `rel`. Any tooling that scrapes this HTML must parse attributes, not assume order.

**The 3 recommendations pages are the one real gap**: no hreflang, no canonical, no `og:image`, excluded from the sitemap. They are half-wired — reachable but invisible to search. Decide during the redesign whether to finish them or drop them; right now they are neither.

## Feeds and machine-readable endpoints

| Path | Source |
|---|---|
| `/{lang}/rss.xml` | `src/pages/[lang]/rss.xml.ts` — per-locale, `@astrojs/rss` |
| `/sitemap-index.xml` → `/sitemap-0.xml` | `@astrojs/sitemap`, `lastmod` from `src/lib/sitemapLastmod.ts` |
| `/robots.txt` | `src/pages/robots.txt.ts` — explicitly **allows** GPTBot, ClaudeBot, PerplexityBot, GoogleOther, Amazonbot |
| `/llms.txt` | `src/pages/llms.txt.ts` |

The AI-crawler allowlist is a deliberate editorial position for someone who writes about AI policy. Keep it unless told otherwise.

## Production hosting headers (not reproduced locally)

Set at the Cloudflare edge, so a local build will not show them — verify these survive any hosting change:

- CSP (report-only) allowing `groot.mailerlite.com`, `scripts.simpleanalyticscdn.com`, `static.cloudflareinsights.com`
- `x-frame-options: DENY`, `frame-ancestors 'none'`, `nosniff`, `strict-origin-when-cross-origin`
- `permissions-policy: camera=(), microphone=(), geolocation=(), interest-cohort=()`
- Image rewrite: `images/* → cdn-cgi/imagedelivery/iOe5UJ6bvcdboiEsn9unNQ/${1}`

## What must not regress

1. All 391 redirect stubs keep resolving to a live target. `npm run audit:redirects` checks chains and dead ends — run it after any URL change.
2. Post `id` is permanent; only `slug` may change, and a changed slug must add a stub (the existing 17 are the precedent).
3. The 4-entry hreflang set stays complete, with `x-default` → Finnish.
4. JSON-LD `@type` coverage does not shrink — particularly `Person` site-wide and `FAQPage` on the 174 pages that have it.
5. `trailingSlash: 'always'` unchanged, or all three redirect mechanisms are updated together.

# Design system baseline

Captured at upstream commit `dfe5d455f9a9f703a0de2b1e9ac71157e0f18b3f` (2026-08-03).

Single source of truth for all tokens: [`src/lib/styles.ts`](../../src/lib/styles.ts). Tokens reach components exclusively through Astro's `define:vars` CSS-variable injection — no CSS files, no preprocessor.

```astro
<style define:vars={{ colorsEvening: colors.evening, sizes1: sizes[1] }}>
    div { background: var(--colorsEvening); padding: var(--sizes1); }
</style>
```

Naming convention: `camelCase(exportName) + key` → `sizes[1]` becomes `--sizes1`.

> **Docs drift found during capture.** `ARCHITECTURE.md` and `.agents/specs/design-system/spec.md` are mostly accurate but stale in three places, corrected below: `gridTemplateRowsLayout` is `1fr auto` (not `1fr 6rem`), tags now live in `src/content/tags/*.ts` (not a flat `tags.ts` array), and `fontFamilies.heading` uses a third typeface the specs never mention.

---

## Typography

Three families, all self-hosted from `public/fonts/`, declared in [`src/components/GlobalStyle.astro`](../../src/components/GlobalStyle.astro).

| Token | Stack | Files |
|---|---|---|
| `fontFamilies.heading` | `"Krana Fat", Trebuchet MS` | `Krana_Fat_A.otf`, `Krana_Fat_B.otf` (only `_B` is referenced) |
| `fontFamilies.sans` | `"IBM Plex Sans", Trebuchet MS` | woff2 + ttf @ 300, 400, 400-italic, 500 |
| `fontFamilies.mono` | `"IBM Plex Mono", Lucida Sans Typewriter` | woff2 + ttf @ 400, 400-italic, 500 |

**Krana Fat is the open question for a reskin.** It is the Finnish Green Party's display typeface, shipped here as `.otf` only (no woff2, no subsetting, no `unicode-range`) and used for every `h1`/`h2` at weight 1000. It is also the one real performance liability in an otherwise fast site — an unsubsetted OTF for display text.

Lauri has already drafted a replacement on an unmerged branch — see [Prior art](#prior-art-an-unmerged-rebrand-draft) below. Read that before settling a type direction.

`fontWeights`: `light: 300`, `regular: 400`, `medium: 500`, `black: 1000`.

### Composed styles (`typographics`)

| Token | Size / line-height | Family | Weight | Notes |
|---|---|---|---|---|
| `h1` | 3.75rem / 1 | heading | 1000 | |
| `h2` | 2.25rem / 2.5rem | heading | 1000 | |
| `h3` | 1.5rem / 2rem | sans | 500 | drops to sans — only h1/h2 use Krana |
| `ingress` | 1.875rem / 2.25rem | sans | 300 | lead paragraph |
| `body` | 1.125rem / 1.75rem | sans | 400 | also hardcoded on `p` in GlobalStyle |
| `quote` | 1.125rem / 1.75rem | sans | 400 italic | |
| `blockQuote` | 1.5rem / 2rem | mono | 400 italic | |
| `additionalInfo` | 1rem / 1.5rem | mono | 400 | |
| `definition` | 1rem / 1.5rem | mono | 500 | `text-transform: uppercase` |

`fontSizes` offers 11 steps: 1, 1.125, 1.25, 1.5, 1.75, 1.875, 2.25, 3, 3.75, 5, 6 rem. The four largest (3+) all use `line-height: 1`.

## Colour

```
Brand      evening      rgb(0, 98, 114)     teal — page background, primary surface
           evening70    rgba(0,98,114,.7)   image overlay
           peach        rgb(248, 207, 169)
           sand         rgb(214, 210, 196)
           moss         rgb(90, 94, 0)
           darkMoss     rgb(72, 75, 0)      AAA-contrast variant of moss
           sky          #bbdde6
UI         white / black / gray rgb(235,235,236) / transparent
           darkGreenText rgb(0, 104, 69)
Social     bluesky #0060df · facebook #4267B2 · linkedin #0E76A8 · mastodon #6363ff
           threads rgb(0,0,0) · rss #f26522 · regionalPurple #865C97
           instagramGradient → url(#instagram-gradient) (SVG ref, not a colour)
```

`html { background-color: rgb(0, 98, 114) }` is hardcoded in GlobalStyle rather than read from `colors.evening` — the one place the token discipline leaks.

Note `darkMoss` exists purely to hit AAA contrast. Whatever palette replaces this needs the same treatment; the site currently passes both axe and Siteimprove, and that is a baseline worth not regressing.

## Spacing

`sizes` — 33 steps, all rem, aligned to a 2px (0.125rem) grid. Range `0` → `75rem`. Frequently used: `0.5` (8px), `1` (16px), `1.5` (24px), `2.5` (40px), `3.75` (60px), `75` (1200px).

Named constants:

| Constant | Value | Role |
|---|---|---|
| `HEADER_SIZE` | `sizes[3.75]` = 60px | `<header>` height **and** mobile-menu top offset — coupled |
| `CONTENT_SIZE` | `sizes[75]` = 1200px | max content width **and** the sole breakpoint |
| `CONTENT_PADDING` | `sizes[0.5]` = 8px | article gutter |

## Layout grid

```ts
gridTemplateColumnsArticle =
  `1fr ${CONTENT_PADDING} min(calc(75rem - 1rem), calc(100% - 1.125rem)) ${CONTENT_PADDING} 1fr`
gridTemplateColumns          = 'repeat(1, minmax(0, 1fr))'
gridTemplateRowsLayout       = '1fr auto'
gridTemplateRowsLayoutMobile = '1fr auto'
gridAreas                    = { main: 'main', footer: 'footer' }
zIndices                     = { 50: header, 100: skip links }
```

The two row templates are now identical (`1fr auto`) — the mobile/desktop split is vestigial and could collapse to one constant.

**Single breakpoint: 1200px.** Not exported as a token — hardcoded in every component's media query. This is the constraint most likely to bite a restructure: adding a tablet tier means touching every component that has a media query, and the spec explicitly forbids a second breakpoint. Decide early whether you're honouring that rule or replacing the whole approach.

## Component tree — 53 components

Nesting mirrors composition; `a/b/C.astro` is used by `a/B.astro`.

**Page-level chrome**
`Head` · `Header` · `Footer` · `GlobalStyle` · `SkipLinks`

**Header** → `header/DesktopMenu` · `header/MobileMenu` · `header/SkipLinks` · `header/components/{MainNavigationLink, NavigationLink}`

**Footer** → `footer/Link` · `footer/InstagramLink` · `footer/TikTokLink` (the latter two exist solely to render gradient/custom brand marks)

**Banners** → `HeroBanner` → `heroBanner/{Images, Titles}` → `heroBanner/images/BackgroundImage`
`TitleBanner` → `titleBanner/{Image, Title}` → `titleBanner/title/H1`

**Post listing** → `FrontPageExcerptList` → `ExcerptList` → `excerptList/Excerpt` → `excerptList/excerpt/{Banner, Description}` + `Meta`
Plus `AllPostsLink`, `TagPill`, `TopicsList`, `TopicsWithExcerpts`, `Byline`

**MDX body primitives** (what MDX maps to) → `Paragraph` · `H2` · `H3` · `UL` · `LI` · `Link` · `SmartLink` · `ExternalLink` · `SummaryBox` · `body/BlockQuote` · `body/Hr` · `body/ImageWithCaption`

**CV** → `CurriculumVitae` → `curriculumVitae/Section` → `curriculumVitae/section/Row` → `row/{Label, Description, Meta}`

**Other** → `Recommendations` → `recommendations/Recommendation` · `NewsletterSubscribe` (MailerLite embed) · `SocialShare`

## Layouts — 4

| Layout | Used by | Count |
|---|---|---|
| `BaseLayout` | wrapped by all three below; owns `<html>/<head>/<body>`, `<main id="main">`, banner slot, default slot | — |
| `FrontPageLayout` | `{fi,sv,en}/index.mdx` | 3 |
| `PageLayout` | about, contact, blog index, blog/all, newsletter, recommendations, privacy-policy + `.astro` pages (404, category) | 21 MDX + dynamic |
| `PostLayout` | all 65 blog posts × 3 locales | 195 |

`PageLayout` is **dual-mode** — it is called both from MDX (props arrive under `frontmatter`) and from `.astro` files (props at top level), handled by `(Astro.props.frontmatter as Props | undefined) ?? Astro.props`. Any restructure that touches layout props must preserve both call paths.

## Navigation & i18n

`src/content/nav.ts` holds `navLinks` and `skipLinks` per locale. Four content links (About / Writing / Contact / Newsletter) plus two language switchers per locale.

Language switching is deliberately library-free: links carrying `switchToLang` render a `data-switch-to-lang` attribute, and an inline script in `BaseLayout.astro` rewrites the href by swapping the locale prefix in `window.location.pathname` on load. Cheap, but it means the switcher is only correct for URLs whose path shape is identical across locales — which is exactly what post slugs are *not*. Verify this still holds after any URL change.

## Tags — 31

Barrel at `src/content/tags.ts` re-exporting one file per tag from `src/content/tags/`, each with `id` + `names: {fi, sv, en}`. Single source of truth; drives the 31 category pages per locale. Unknown tag ids fail silently by design.

## Prior art: an unmerged rebrand draft

`upstream/feat/visual-rebrand-draft` — 9 commits by Lauri on **2026-07-17**, never merged, 77 files. Not part of the baseline (the baseline is `main`), but it is the most important context for this redesign: he has already worked out a direction, and it resolves two of the three open questions above.

```bash
git fetch upstream feat/visual-rebrand-draft
git diff main...FETCH_HEAD -- src/lib/styles.ts
```

What it changes:

| | Baseline (`main`) | Draft |
|---|---|---|
| Heading font | `Krana Fat` (party `.otf`) | **`Big Shoulders Display`** — open-source Google font |
| `fontWeights.black` | 1000 | 900 (that font's heaviest) |
| Dark-block colour | `evening` teal `rgb(0,98,114)` | **`forestGreen` `rgb(22,62,53)`** + `forestGreen70` |
| Accent | `peach` | `white` nav links, `sky` `#bbdde6` accent |
| `HEADER_SIZE` | `3.75rem` (60px) | `5rem` (80px) — fits the two-line wordmark |
| Line-height | absolute rem | **unitless** — `1.2`, or `1.5` on `<p>` sizes |
| `typographics.body` | `fontSizes[1.125]` | `fontSizes[1.25]` |
| `typographics.h1` | `fontSizes[3.75]` | `fontSizes[3]` |

It also introduces a **`NameLogo.astro`** component: the "Lauri Lavanti" wordmark as a reusable shape — Big Shoulders Display Black, uppercase via `text-transform` (so the accessible name is unaffected), `rotate(-10deg) skew(-10deg)` applied once to the whole two-line block, at two sizes (24px nav, 48px hero h1). Plus a negative two-language party logo in the footer.

Three things to take from it regardless of whether you keep the aesthetic:

1. **The Krana Fat licensing problem is already solved** by moving to an open-source display face. That constraint need not block you.
2. **The unitless line-height change is a WCAG fix, not taste.** WCAG 1.4.8 requires ≥1.5× paragraph line-spacing, and this repo *enforces it* via the Siteimprove `sia-r73` E2E check. Any new `fontSizes` entry consumed by a `<p>`-rendering component needs `1.5`, not `1.2`, or the E2E suite fails.
3. `evening` is retained in the token file but consumed by nothing — deliberately kept, not dead code.

The draft is 2.5 weeks older than the baseline commit and has diverged; treat it as a design reference, not a branch to merge blindly.

## Constraints inherited from the current system

The repo's own spec lists these as anti-patterns. A restructure will collide with at least the first two — decide deliberately rather than by accident:

1. No second breakpoint beyond 1200px.
2. No hardcoded px/rem in component `<style>` — tokens via `define:vars` only.
3. Spacing values must be multiples of 0.125rem.
4. New colours need a semantic name, not a value name.
5. No CSS strings exported from `styles.ts` — TypeScript constants only.
6. Typographic styles live in `typographics`, never inlined per component.

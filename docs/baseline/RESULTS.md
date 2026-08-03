# Baseline verification results

Proof that the baseline commit builds and tests green on this machine, before any redesign work. If something breaks later, this is the receipt that it was working first.

## Provenance

| | |
|---|---|
| Upstream | `github.com/Lapanti/laurilavanti` (remote named `upstream`) |
| Commit | `dfe5d455f9a9f703a0de2b1e9ac71157e0f18b3f` |
| Commit date | 2026-08-03T14:27:48+03:00 |
| Subject | `chore(deps): update all non-major dependencies` |
| Tag | `baseline-2026-08-03` |
| Licence | MIT (code) / CC BY-SA 4.0 (content) |
| Clone | `git clone --filter=blob:none` — 68 MB on disk vs ~970 MB full |

## Toolchain

| | |
|---|---|
| OS | macOS 26.5.2 (arm64) |
| Node | v24.19.0 — Homebrew `node@24`, keg-only at `/opt/homebrew/opt/node@24/bin` |
| npm | 11.17.0 |
| Astro | 7.1.6 |
| Vitest | 4.1.10 |
| Playwright | 1.62.1 |
| Google Chrome | 151.0.7922.71 |

The repo pins Node 24 (`.nvmrc`, `engines`); this machine's default is Node 25.9.0 via Herd. **Every command below must be run with Node 24 on PATH:**

```bash
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
```

`engines` also asks for npm 12 while Node 24 ships 11.17.0. `.npmrc` sets only `legacy-peer-deps=true` — no `engine-strict` — so this is a warning, not a failure, and everything below passes on npm 11.

npm 11 declined to run install scripts for `esbuild`, `sharp`, `fsevents`, and `unrs-resolver` (`allow-scripts` gate). **This turned out not to matter** — build, unit tests and E2E all pass without them.

## Results

All commands run at the baseline commit with no source modifications.

| Command | Result | Detail |
|---|---|---|
| `npm ci` | **pass** | 4 install scripts skipped, no impact |
| `npm run build` | **pass** | 509 routes → 704 HTML files, 3.3 s |
| `npm run check` | **pass** | 244 files, 0 errors, 0 warnings, 34 hints |
| `npm run lint` | **pass** | exit 0 |
| `npm run test:coverage` | **pass** | 57 files, **745 tests**, 100% lines |
| `npm run test:e2e` | **pass** | **438 tests**, 1.6 min |
| `npm run knip` | **pass** | after wiring in the two new baseline scripts |
| `npm run audit:redirects` | **pass** | no chains, no dead ends |
| `npm run validate-translations` | **fail** | pre-existing — see below |
| `npm run validate-slugs` | **fail** | pre-existing — see below |

### Coverage

```
Statements   98.7%  (152/154)
Branches     94.54% (52/55)
Functions    96.96% (32/33)
Lines        100%   (141/141)
```

Three files carry the only uncovered branches: `byline.ts:32`, `posts.ts:83`, `sitemapLastmod.ts:102`.

### E2E composition (438 tests)

Two projects — `Google Chrome` (channel `chrome`, desktop) and `Mobile Chrome` (Galaxy S24). Per page: render, aria snapshot, axe accessibility, Siteimprove/alfa audit, screenshot. Plus `horizontalScroll`, `langSwap`, `legacyRedirects`, `rootLanguageRedirect`.

Notably, **axe and Siteimprove need no secrets and pass locally** — accessibility is fully verifiable in the fork. Only SonarCloud and the Cloudflare Pages deploy require tokens.

## Known failures — pre-existing, not caused by this work

`npm run validate-translations` and `npm run validate-slugs` reference `scripts/validate-translations.mjs` and `scripts/validate-slugs.mjs`, **neither of which exists in the repo**. Confirmed against the pristine tree, not the working copy:

```bash
git ls-tree -r --name-only HEAD scripts/   # only check-overflow.mjs and mdx-validate.sh
```

Both fail instantly with `MODULE_NOT_FOUND`. Neither is referenced by `.github/workflows/main.yml`, so CI is green regardless — they are dead entries in `package.json`. Nothing in this baseline depends on them.

## Screenshot baselines — the macOS/Linux split

The committed Playwright baselines are **Linux** (`…-Google-Chrome-linux.png`, `…-Mobile-Chrome-linux.png`), produced by `ubuntu-latest` CI. Playwright suffixes snapshots by platform, so on macOS it looks for `…-darwin.png` and finds nothing.

Docker is not installed on this machine, so the Linux set cannot be reproduced locally. Resolution: generated a parallel **58-file darwin set** with `npm run test:e2e:screenshots:update` at the baseline commit. The 58 Linux files are untouched.

```
58  *-darwin.png   new, local regression guardrail
58  *-linux.png    untouched, upstream/CI baseline
```

This is the right trade for a restructure — both sets churn once layouts change anyway, and the darwin set is what makes `npm run test:e2e` meaningful on this machine. If you later need Linux parity (e.g. to open a PR upstream), regenerate via Docker `mcr.microsoft.com/playwright:v1.62.1-noble` or a GitHub Actions run in the fork.

## Changes made to the working tree

The baseline commit itself is unmodified — `git status` shows only additions:

- `docs/baseline/` — this directory
- `scripts/baseline/{inventory,capture}.mjs` — inventory and screenshot generators
- `package.json` — two script entries, `baseline:inventory` and `baseline:capture` (required, or knip fails the new files as unused)
- `tests/e2e/**/*-darwin.png` — 58 macOS screenshot baselines

## Reproducing

```bash
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
npm ci
npm run build && npm run check && npm run lint && npm run test:coverage
npx playwright install chromium
npm run test:e2e
npm run baseline:inventory
npm run preview & npm run baseline:capture
```

Use plain `npx playwright install chromium` — the repo's `test:e2e:setup` uses `--with-deps`, which wants root on macOS and is only needed on Linux.

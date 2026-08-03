#!/usr/bin/env node
/**
 * Visual baseline capture — "before" shots for the redesign.
 *
 * Deliberately NOT part of tests/e2e: those snapshots are a regression gate and
 * will churn as soon as the restructure starts. This archive is a frozen record
 * of how the site looked at the baseline commit, for human before/after review.
 *
 * Usage:
 *   npm run preview &                       # or any server on BASE_URL
 *   node scripts/baseline/capture.mjs       # one page per template x 3 locales
 *   node scripts/baseline/capture.mjs --all # every sitemap URL (309)
 *
 * Env:
 *   BASE_URL  default http://localhost:4321
 *
 * Output: docs/baseline/screenshots/{viewport}/{slugified-path}.jpg
 *
 * JPEG, not PNG: these are for human eyeballing, and full-page mobile shots of
 * /blog/all/ are ~15000px tall. The same 74 captures are 317 MB as PNG versus
 * ~20 MB as quality-85 JPEG — the difference between an archive you can commit
 * and one you cannot.
 */

import { chromium, devices } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const OUT = join(ROOT, 'docs/baseline/screenshots')
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4321'
const ALL = process.argv.includes('--all')

const LANGS = ['fi', 'sv', 'en']

/**
 * One representative URL per template. Posts and categories are visually one
 * template each, so a couple of instances covers them; `--all` captures the
 * full 309 when a true page-by-page diff is needed.
 */
const REPRESENTATIVE = [
    ...LANGS.flatMap((l) => [
        `/${l}/`,
        `/${l}/about/`,
        `/${l}/contact/`,
        `/${l}/blog/`,
        `/${l}/blog/all/`,
        `/${l}/newsletter/`,
        `/${l}/privacy-policy/`,
        `/${l}/recommendations/`,
        // Post 60 has an FAQ block; post 59 is a long council motion.
        `/${l}/blog/60/`,
        `/${l}/blog/59/`,
        `/${l}/category/artificial-intelligence/`,
        `/${l}/category/kirkkonummi/`,
    ]),
    '/does-not-exist/',
]

/** Every canonical URL, read from the built sitemap. */
const fromSitemap = () => {
    const xml = readFileSync(join(ROOT, 'dist/sitemap-0.xml'), 'utf8')

    return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
        .map((m) => decodeURIComponent(new URL(m[1]).pathname))
        .sort()
}

/**
 * deviceScaleFactor is forced to 1. The Galaxy S24 descriptor defaults to 3,
 * which makes a full-page shot of /{lang}/blog/ 1080x62000px — this archive is
 * for comparing layout, not for inspecting retina assets.
 */
const VIEWPORTS = [
    {
        name: 'desktop',
        options: { ...devices['Desktop Chrome'], deviceScaleFactor: 1, viewport: { height: 900, width: 1440 } },
    },
    { name: 'mobile', options: { ...devices['Galaxy S24'], deviceScaleFactor: 1 } },
]

const slugify = (urlPath) => urlPath.replace(/^\/|\/$/g, '').replace(/[^a-zA-Z0-9]+/g, '_') || 'root'

const paths = ALL ? fromSitemap() : REPRESENTATIVE

console.log(`Capturing ${paths.length} pages x ${VIEWPORTS.length} viewports from ${BASE_URL}\n`)

const browser = await chromium.launch()
const manifest = []
let failures = 0

for (const { name, options } of VIEWPORTS) {
    const dir = join(OUT, name)

    mkdirSync(dir, { recursive: true })

    const context = await browser.newContext({ ...options, reducedMotion: 'reduce' })
    const page = await context.newPage()

    for (const urlPath of paths) {
        const file = join(dir, `${slugify(urlPath)}.jpg`)

        try {
            const response = await page.goto(BASE_URL + urlPath, { timeout: 30_000, waitUntil: 'networkidle' })

            // Self-hosted fonts must be ready or headings render in fallback metrics.
            await page.evaluate(() => document.fonts.ready)
            await page.screenshot({ fullPage: true, path: file, quality: 85, type: 'jpeg' })

            manifest.push({
                file: `${name}/${slugify(urlPath)}.jpg`,
                status: response?.status() ?? 0,
                url: urlPath,
                viewport: name,
            })
            process.stdout.write('.')
        } catch (error) {
            failures += 1
            manifest.push({ error: String(error.message).split('\n')[0], url: urlPath, viewport: name })
            process.stdout.write('x')
        }
    }

    await context.close()
    console.log(` ${name} done`)
}

await browser.close()

writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify({ baseUrl: BASE_URL, captured: manifest }, null, 2)}\n`)

console.log(`\n${manifest.length - failures} captured, ${failures} failed → ${OUT}`)

if (failures > 0) process.exitCode = 1

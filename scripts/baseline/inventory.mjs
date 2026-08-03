#!/usr/bin/env node
/**
 * Baseline inventory generator.
 *
 * Walks the built `dist/` tree and emits two CSVs describing the site as it
 * exists today, so a redesign can be diffed against a known-good starting point.
 *
 *   docs/baseline/urls.csv     one row per built HTML page
 *   docs/baseline/content.csv  one row per blog post per locale
 *
 * Reads only from `dist/` and `src/content/posts/` — no network, no build.
 * Run after `npm run build`:  node scripts/baseline/inventory.mjs
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DIST = join(ROOT, 'dist')
const POSTS = join(ROOT, 'src/content/posts')
const OUT = join(ROOT, 'docs/baseline')

/** Recursively collect every file under `dir` matching `predicate`. */
const walk = (dir, predicate, acc = []) => {
    for (const entry of readdirSync(dir)) {
        const full = join(dir, entry)

        if (statSync(full).isDirectory()) walk(full, predicate, acc)
        else if (predicate(full)) acc.push(full)
    }

    return acc
}

const first = (html, re) => html.match(re)?.[1]?.trim()

const decode = (s) =>
    s === undefined
        ? ''
        : s
              .replace(/&quot;/g, '"')
              .replace(/&#39;|&#x27;/g, "'")
              .replace(/&amp;/g, '&')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&nbsp;/g, ' ')

/**
 * This codebase enforces alphabetically sorted attributes (eslint
 * `astro/sort-attributes`), so `content=` precedes `name=` and `href=` precedes
 * `hreflang=`/`rel=`. Parse each tag into an attribute map rather than assuming
 * an order.
 */
const attrs = (tag) => {
    const out = {}

    for (const m of tag.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) out[m[1].toLowerCase()] = m[2]

    return out
}

/** All `<tagName ...>` occurrences, as attribute maps. */
const tags = (html, tagName) => [...html.matchAll(new RegExp(`<${tagName}\\b[^>]*>`, 'gi'))].map((m) => attrs(m[0]))

const meta = (html, attr, value) =>
    decode(tags(html, 'meta').find((a) => a[attr] === value)?.content)

const csv = (rows) =>
    rows
        .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n')

/**
 * Derive a coarse page type so rows can be grouped.
 *
 * The URL surface has three tiers: canonical localised pages, the
 * `/{lang}/blog/{id}/` slug redirects, and 210 pre-i18n legacy paths
 * (`/blogi/*`, `/kategoria/*`, `/minusta`, ...) kept alive via astro.config
 * `redirects`. Only the first tier is in the sitemap.
 */
const pageType = (urlPath) => {
    if (urlPath === '/') return 'root-redirect'
    if (urlPath === '/404.html') return '404'

    const localised = /^\/(fi|sv|en)\//.test(urlPath)
    const rest = urlPath.replace(/^\/(fi|sv|en)\//, '').replace(/\/$/, '')

    if (!localised) return 'legacy-redirect'
    if (rest === '') return 'home'
    if (rest.startsWith('blog/all')) return 'blog-all'
    if (/^blog\/\d+$/.test(rest)) return 'post-id-redirect'
    if (rest.startsWith('blog/')) return 'post'
    if (rest === 'blog') return 'blog-index'
    if (rest.startsWith('category/')) return 'category'

    return rest || 'other'
}

/** URLs the build advertises in its sitemap — the set search engines see. */
const sitemapPaths = (() => {
    try {
        const xml = readFileSync(join(DIST, 'sitemap-0.xml'), 'utf8')

        // Slugs with non-ASCII characters (e.g. sv "kyrkslätt") are percent-encoded
        // in the sitemap but literal on disk — decode so the two sets are comparable.
        return new Set(
            [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodeURIComponent(new URL(m[1]).pathname)),
        )
    } catch {
        return new Set()
    }
})()

// ---------------------------------------------------------------- urls.csv

const pages = walk(DIST, (f) => f.endsWith('.html')).sort()

const urlRows = pages.map((file) => {
    const html = readFileSync(file, 'utf8')
    const urlPath = `/${relative(DIST, file).replace(/index\.html$/, '')}`.replace(/\/+/g, '/')
    const links = tags(html, 'link')
    const alternates = links.filter((a) => a.hreflang).map((a) => `${a.hreflang}=${a.href}`)
    const jsonLd = [...html.matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map((m) => m[1])

    return [
        urlPath,
        first(html, /<html[^>]*lang="([^"]*)"/i) ?? '',
        pageType(urlPath),
        decode(first(html, /<title[^>]*>([\s\S]*?)<\/title>/i)),
        meta(html, 'name', 'description'),
        links.find((a) => a.rel === 'canonical')?.href ?? '',
        alternates.join(' | '),
        [...new Set(jsonLd)].join(' | '),
        meta(html, 'property', 'og:image'),
        // A meta-refresh page is how /{lang}/blog/{id}/ reaches its canonical slug.
        /http-equiv="refresh"/i.test(html) ? 'yes' : 'no',
        sitemapPaths.has(urlPath) ? 'yes' : 'no',
        Buffer.byteLength(html),
    ]
})

writeFileSync(
    join(OUT, 'urls.csv'),
    csv([
        [
            'url',
            'lang',
            'page_type',
            'title',
            'description',
            'canonical',
            'hreflang_alternates',
            'jsonld_types',
            'og_image',
            'is_redirect',
            'in_sitemap',
            'html_bytes',
        ],
        ...urlRows,
    ]) + '\n',
)

// ------------------------------------------------------------- content.csv

const LANGS = ['fi', 'sv', 'en']
const contentRows = []

for (const id of readdirSync(POSTS).sort((a, b) => Number(a) - Number(b))) {
    const dir = join(POSTS, id)

    if (!statSync(dir).isDirectory()) continue

    const metaJson = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))

    for (const lang of LANGS) {
        let raw

        try {
            raw = readFileSync(join(dir, `${lang}.mdx`), 'utf8')
        } catch {
            contentRows.push([id, lang, 'MISSING', '', '', '', '', '', ''])
            continue
        }

        const fm = raw.split('---')[1] ?? ''
        const field = (name) => decode(first(fm, new RegExp(`^${name}:\\s*['"]?(.*?)['"]?\\s*$`, 'm')) ?? '')

        contentRows.push([
            id,
            lang,
            field('slug'),
            field('title'),
            field('description'),
            metaJson.publishDate ?? '',
            metaJson.updatedDate ?? '',
            (metaJson.tags ?? []).join(' | '),
            metaJson.heroImage ?? '',
            (metaJson.authors ?? []).join(' | '),
            raw.length,
        ])
    }
}

writeFileSync(
    join(OUT, 'content.csv'),
    csv([
        [
            'id',
            'lang',
            'slug',
            'title',
            'description',
            'published',
            'updated',
            'tags',
            'hero_image',
            'authors',
            'mdx_bytes',
        ],
        ...contentRows,
    ]) + '\n',
)

// ------------------------------------------------------------------ report

const byType = {}
const byLang = {}

for (const [, lang, type] of urlRows) {
    byType[type] = (byType[type] ?? 0) + 1
    byLang[lang || '(none)'] = (byLang[lang || '(none)'] ?? 0) + 1
}

console.log(`urls.csv     ${urlRows.length} pages`)
console.log(`content.csv  ${contentRows.length} rows (${contentRows.length / 3} posts x 3 locales)`)
console.log('\nby page_type:')
for (const [k, v] of Object.entries(byType).sort((a, b) => b[1] - a[1])) console.log(`  ${String(v).padStart(4)}  ${k}`)
console.log('\nby lang:')
for (const [k, v] of Object.entries(byLang).sort()) console.log(`  ${String(v).padStart(4)}  ${k}`)
console.log(`\nsitemap: ${sitemapPaths.size} urls`)

const sitemapByLang = {}

for (const p of sitemapPaths) {
    const lang = p.split('/')[1] || '(root)'

    sitemapByLang[lang] = (sitemapByLang[lang] ?? 0) + 1
}
for (const [k, v] of Object.entries(sitemapByLang).sort()) console.log(`  ${String(v).padStart(4)}  ${k}`)

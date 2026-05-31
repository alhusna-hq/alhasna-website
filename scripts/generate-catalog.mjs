/**
 * generate-catalog.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Scans /public/furniture for product images and writes a typed furniture
 * manifest to /src/data/furnitureCatalog.ts.
 *
 *   node scripts/generate-catalog.mjs           (or: npm run catalog)
 *
 * This is how YOUR real Home Center furniture photos become the live product
 * library. Drop images into /public/furniture (optionally inside category
 * sub-folders) and re-run. Nothing here is invented — every catalog entry maps
 * 1:1 to one of your image files. See /public/furniture/README.md.
 *
 * Optional overrides: /public/furniture/metadata.json — see README for shape.
 */

import { readdirSync, statSync, writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs'
import { join, relative, extname, basename, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const FURNITURE_DIR = join(ROOT, 'public', 'furniture')
const OUT_FILE = join(ROOT, 'src', 'data', 'furnitureCatalog.ts')
const METADATA_FILE = join(FURNITURE_DIR, 'metadata.json')

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif'])
const DEFAULT_CURRENCY = 'IQD'

/**
 * Canonical categories. `keywords` drive inference from folder/file names.
 * `dim` = sensible real-world default size in metres [width, height, depth]
 * used when no explicit dimensions are supplied, so 3D scale stays believable.
 */
const CATEGORIES = [
  { id: 'beds',     keywords: ['bed', 'bedframe', 'bedstead', 'headboard', 'divan', 'king', 'queen', 'mattress'],                         dim: [1.7, 1.15, 2.1] },
  { id: 'sofas',    keywords: ['sofa', 'couch', 'settee', 'loveseat', 'sectional', 'chesterfield', 'sleeper', 'lounge'],                  dim: [2.1, 0.85, 0.95] },
  { id: 'chairs',   keywords: ['chair', 'armchair', 'accent', 'recliner', 'stool', 'pouf', 'pouffe', 'ottoman', 'bench', 'seat'],         dim: [0.65, 0.95, 0.65] },
  { id: 'dining',   keywords: ['dining', 'dinette', 'diningtable', 'dining-set', 'dining-table'],                                          dim: [1.6, 0.76, 0.9] },
  { id: 'tables',   keywords: ['table', 'coffee', 'console', 'desk', 'nightstand', 'bedside', 'sidetable', 'side-table', 'endtable'],      dim: [1.2, 0.45, 0.6] },
  { id: 'cabinets', keywords: ['cabinet', 'dresser', 'sideboard', 'buffet', 'commode', 'vanity', 'chest', 'tv', 'media', 'credenza'],     dim: [1.3, 0.85, 0.48] },
  { id: 'storage',  keywords: ['storage', 'wardrobe', 'closet', 'armoire', 'cupboard', 'shelf', 'shelving', 'bookcase', 'bookshelf', 'rack', 'locker'], dim: [1.4, 2.15, 0.62] },
  { id: 'lighting', keywords: ['light', 'lamp', 'chandelier', 'sconce', 'pendant', 'lantern', 'floorlamp', 'tablelamp', 'luminaire'],      dim: [0.42, 1.6, 0.42] },
  { id: 'rugs',     keywords: ['rug', 'carpet', 'mat', 'runner', 'kilim', 'dhurrie'],                                                      dim: [2.4, 0.02, 1.7] },
  { id: 'decor',    keywords: ['decor', 'vase', 'mirror', 'art', 'painting', 'frame', 'plant', 'sculpture', 'clock', 'candle', 'ornament', 'accessory', 'cushion', 'throw'], dim: [0.4, 0.5, 0.4] },
]
const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id))
const FALLBACK = { id: 'other', dim: [1.0, 1.0, 0.6] }

// Material / colour tokens we recognise in filenames -> normalised tags.
const TAG_KEYWORDS = {
  // colours
  beige: 'beige', cream: 'cream', ivory: 'ivory', white: 'white', offwhite: 'off-white',
  black: 'black', charcoal: 'charcoal', grey: 'grey', gray: 'grey', graphite: 'graphite',
  walnut: 'walnut', oak: 'oak', ash: 'ash', wenge: 'wenge', mahogany: 'mahogany', teak: 'teak',
  brown: 'brown', mocha: 'mocha', taupe: 'taupe', sand: 'sand', stone: 'stone', natural: 'natural',
  gold: 'gold', brass: 'brass', champagne: 'champagne', bronze: 'bronze',
  navy: 'navy', blue: 'blue', green: 'green', sage: 'sage', olive: 'olive', terracotta: 'terracotta',
  // materials
  wood: 'wood', wooden: 'wood', solidwood: 'solid wood', leather: 'leather', faux: 'faux leather',
  fabric: 'fabric', velvet: 'velvet', linen: 'linen', boucle: 'bouclé', cotton: 'cotton',
  rattan: 'rattan', wicker: 'wicker', cane: 'cane', marble: 'marble', glass: 'glass',
  metal: 'metal', steel: 'steel', iron: 'iron', upholstered: 'upholstered', tufted: 'tufted',
  mirrored: 'mirrored', lacquer: 'lacquer', gloss: 'gloss', matte: 'matte',
  // style
  modern: 'modern', classic: 'classic', luxury: 'luxury', minimalist: 'minimalist',
  scandinavian: 'scandinavian', rustic: 'rustic', industrial: 'industrial', contemporary: 'contemporary',
}

const CATEGORY_LABEL = {
  beds: 'Beds', sofas: 'Sofas', chairs: 'Chairs', tables: 'Tables', dining: 'Dining',
  cabinets: 'Cabinets', storage: 'Storage', lighting: 'Lighting', rugs: 'Rugs', decor: 'Decor', other: 'Furniture',
}

/** Recursively collect image files under a directory. */
function walk(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith('.')) continue
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...walk(full))
    else if (IMAGE_EXTS.has(extname(entry).toLowerCase())) out.push(full)
  }
  return out
}

/** Normalise a token stream from a path for matching (lowercase words). */
function tokens(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
}

/** Turn a filename into a clean, title-cased product name. */
function cleanName(file) {
  let name = basename(file, extname(file))
  name = name.replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim()
  // Drop leading pure-numeric SKU-ish prefixes ("01 sofa" -> "sofa") but keep numbers that carry meaning ("3 seater").
  name = name.replace(/^(\d{1,4})\s+(?=[a-zA-Z])/, '')
  // Title-case, preserving small joining words lowercase mid-phrase.
  const small = new Set(['and', 'of', 'the', 'with', 'in', 'on'])
  const words = name.split(' ').map((w, i) => {
    const lw = w.toLowerCase()
    if (i > 0 && small.has(lw)) return lw
    if (/^\d/.test(w)) return w // keep things like "3-seater" tokens
    return w.charAt(0).toUpperCase() + w.slice(1)
  })
  let out = words.join(' ').trim()
  if (!out) out = 'Furniture Piece'
  return out
}

/** Infer category from (a) a category sub-folder, else (b) filename keywords. */
function inferCategory(relPath) {
  const parts = relPath.split(sep)
  // (a) explicit category sub-folder by id, label or keyword
  for (const part of parts.slice(0, -1)) {
    const p = part.toLowerCase()
    if (CATEGORY_IDS.has(p)) return p
    const byLabel = Object.entries(CATEGORY_LABEL).find(([, l]) => l.toLowerCase() === p)
    if (byLabel) return byLabel[0]
    const byKw = CATEGORIES.find((c) => c.keywords.includes(p) || c.keywords.some((k) => p.includes(k)))
    if (byKw) return byKw.id
  }
  // (b) keyword match against the whole path (most specific category wins)
  const toks = tokens(relPath)
  let best = null
  for (const c of CATEGORIES) {
    for (const kw of c.keywords) {
      if (toks.includes(kw) || toks.some((t) => t.includes(kw) && kw.length >= 4)) {
        // Prefer longer keyword matches (more specific)
        if (!best || kw.length > best.kwLen) best = { id: c.id, kwLen: kw.length }
      }
    }
  }
  return best ? best.id : FALLBACK.id
}

/** Derive material / colour / style tags from the path. */
function inferTags(relPath, categoryId) {
  const toks = new Set(tokens(relPath))
  const tags = new Set()
  for (const [kw, tag] of Object.entries(TAG_KEYWORDS)) {
    if (toks.has(kw)) tags.add(tag)
  }
  tags.add(CATEGORY_LABEL[categoryId].toLowerCase())
  return [...tags]
}

function defaultDim(categoryId) {
  const c = CATEGORIES.find((x) => x.id === categoryId)
  const [width, height, depth] = (c ? c.dim : FALLBACK.dim)
  return { width, height, depth, estimated: true }
}

function slugify(relPath) {
  return relPath
    .replace(extname(relPath), '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// ── Run ──────────────────────────────────────────────────────────────────────
function main() {
  // Optional overrides
  let metadata = { defaults: {}, items: {} }
  if (existsSync(METADATA_FILE)) {
    try {
      metadata = { defaults: {}, items: {}, ...JSON.parse(readFileSync(METADATA_FILE, 'utf8')) }
    } catch (e) {
      console.warn(`⚠  Could not parse ${relative(ROOT, METADATA_FILE)}: ${e.message}`)
    }
  }
  const currency = metadata.defaults?.currency || DEFAULT_CURRENCY

  const files = walk(FURNITURE_DIR).sort()
  const usedIds = new Set()
  const items = []

  for (const file of files) {
    const relFromPublic = relative(join(ROOT, 'public'), file).split(sep).join('/')
    const relFromFurniture = relative(FURNITURE_DIR, file).split(sep).join('/')
    // URL-encode each path segment so filenames with spaces/parens (e.g. "furniture (1).jpeg")
    // resolve correctly in <img> and the WebGL texture loader, in dev and production.
    const webPath = '/' + relFromPublic.split('/').map(encodeURIComponent).join('/')

    // Match overrides by furniture-relative path or by bare filename.
    const ov = metadata.items?.[relFromFurniture] || metadata.items?.[basename(file)] || {}

    const category = ov.category && (CATEGORY_IDS.has(ov.category) || ov.category === 'other')
      ? ov.category
      : inferCategory(relFromFurniture)

    let id = slugify(relFromFurniture)
    while (usedIds.has(id)) id = id + '-2'
    usedIds.add(id)

    const dimensions = ov.dimensions
      ? { width: 1, height: 1, depth: 1, estimated: false, ...ov.dimensions }
      : defaultDim(category)

    const tags = ov.tags ?? inferTags(relFromFurniture, category)

    items.push({
      id,
      name: ov.name ?? cleanName(file),
      category,
      image: webPath,
      ...(ov.thumbnail ? { thumbnail: ov.thumbnail } : {}),
      dimensions,
      tags,
      price: ov.price ?? null,
      currency,
    })
  }

  // Stable ordering: by category display order, then name.
  const order = ['beds', 'sofas', 'chairs', 'tables', 'dining', 'cabinets', 'storage', 'lighting', 'rugs', 'decor', 'other']
  items.sort((a, b) => {
    const d = order.indexOf(a.category) - order.indexOf(b.category)
    return d !== 0 ? d : a.name.localeCompare(b.name)
  })

  mkdirSync(dirname(OUT_FILE), { recursive: true })
  const header = `// AUTO-GENERATED by scripts/generate-catalog.mjs — DO NOT EDIT BY HAND.
// Source of truth: image files in /public/furniture (run \`npm run catalog\` to refresh).
// Generated: ${new Date().toISOString()}
import type { FurnitureItem } from './catalog-types'

export const catalogGeneratedAt = ${JSON.stringify(new Date().toISOString())}

export const furnitureCatalog: FurnitureItem[] = ${JSON.stringify(items, null, 2)}
`
  writeFileSync(OUT_FILE, header, 'utf8')

  // Summary
  const byCat = {}
  for (const it of items) byCat[it.category] = (byCat[it.category] || 0) + 1
  console.log(`✔ Catalog generated: ${items.length} product(s) -> ${relative(ROOT, OUT_FILE)}`)
  if (items.length === 0) {
    console.log('  (No images found yet. Add product photos to /public/furniture and re-run.)')
  } else {
    for (const [cat, n] of Object.entries(byCat).sort()) console.log(`    ${CATEGORY_LABEL[cat] || cat}: ${n}`)
  }
}

main()

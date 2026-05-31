/**
 * Furniture image loading for the 3D room.
 *  - Loads YOUR real product photos and turns them into textures.
 *  - Optionally removes a uniform light background (flood-fill from the borders)
 *    so catalog "cutout" shots stand naturally in the room. Lifestyle/room photos
 *    are left untouched (their borders aren't uniform), so this never damages them.
 *  - Falls back to a tasteful vector glyph ONLY when an item has no usable image.
 */
import * as THREE from 'three'
import type { FurnitureItem, CategoryId } from '../data/catalog-types'

export interface LoadedTexture {
  texture: THREE.Texture
  /** width / height of the visible artwork. */
  aspect: number
  /** true when the real photo failed and we synthesised a vector. */
  usedFallback: boolean
  /** true when a light background was auto-detected (knockout recommended). */
  bgIsLight: boolean
}

const _cache = new Map<string, LoadedTexture>()

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`image failed: ${src}`))
    img.src = src
  })
}

/** Average colour + uniformity of the image border (to decide on background knockout). */
function analyseBorder(data: Uint8ClampedArray, w: number, h: number) {
  let r = 0, g = 0, b = 0, n = 0
  const samples: number[][] = []
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4
    samples.push([data[i], data[i + 1], data[i + 2]])
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++
  }
  for (let x = 0; x < w; x += Math.max(1, (w / 64) | 0)) { push(x, 0); push(x, h - 1) }
  for (let y = 0; y < h; y += Math.max(1, (h / 64) | 0)) { push(0, y); push(w - 1, y) }
  const avg = [r / n, g / n, b / n]
  let varSum = 0
  for (const s of samples) varSum += (s[0] - avg[0]) ** 2 + (s[1] - avg[1]) ** 2 + (s[2] - avg[2]) ** 2
  const std = Math.sqrt(varSum / samples.length)
  const lum = (0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2]) / 255
  return { avg, std, lum, isLight: lum > 0.8 && std < 26 }
}

/** Flood-fill transparency from the borders for pixels close to the background colour. */
function knockoutBackground(ctx: CanvasRenderingContext2D, w: number, h: number, bg: number[], tol = 42) {
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const visited = new Uint8Array(w * h)
  const stack: number[] = []
  const tol2 = tol * tol
  const match = (i: number) =>
    (d[i] - bg[0]) ** 2 + (d[i + 1] - bg[1]) ** 2 + (d[i + 2] - bg[2]) ** 2 <= tol2

  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x) }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1) }

  while (stack.length) {
    const p = stack.pop()!
    if (visited[p]) continue
    visited[p] = 1
    const i = p * 4
    if (!match(i)) continue
    d[i + 3] = 0 // transparent
    const x = p % w, y = (p / w) | 0
    if (x > 0) stack.push(p - 1)
    if (x < w - 1) stack.push(p + 1)
    if (y > 0) stack.push(p - w)
    if (y < h - 1) stack.push(p + w)
  }
  // feather: soften the alpha edge by one pixel
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = (y * w + x) * 4
      if (d[p + 3] === 0) continue
      const neigh = [d[p - 4 + 3], d[p + 4 + 3], d[p - w * 4 + 3], d[p + w * 4 + 3]]
      if (neigh.some((a) => a === 0)) d[p + 3] = Math.min(d[p + 3], 200)
    }
  }
  ctx.putImageData(img, 0, 0)
}

function textureFromCanvas(canvas: HTMLCanvasElement): THREE.Texture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

/** Build the upright product texture (cached). */
export async function loadFurnitureTexture(item: FurnitureItem, knockout = false): Promise<LoadedTexture> {
  const key = `${item.image}::${knockout}`
  const cached = _cache.get(key)
  if (cached) return cached

  try {
    const img = await loadImage(item.thumbnail || item.image)
    const max = 1024
    const scale = Math.min(1, max / Math.max(img.width, img.height))
    const w = Math.max(2, Math.round(img.width * scale))
    const h = Math.max(2, Math.round(img.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0, w, h)

    const border = analyseBorder(ctx.getImageData(0, 0, w, h).data, w, h)
    if (knockout && border.isLight) knockoutBackground(ctx, w, h, border.avg)

    const result: LoadedTexture = {
      texture: textureFromCanvas(canvas),
      aspect: w / h,
      usedFallback: false,
      bgIsLight: border.isLight,
    }
    _cache.set(key, result)
    return result
  } catch {
    const result = makeFallbackTexture(item)
    _cache.set(key, result)
    return result
  }
}

/** Elegant vector fallback (only used when a real photo is unavailable). */
export function makeFallbackTexture(item: FurnitureItem): LoadedTexture {
  const w = 512, h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  // warm card background
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#f3ede3')
  bg.addColorStop(1, '#e3d8c6')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = 'rgba(26,25,22,0.10)'
  ctx.lineWidth = 2
  ctx.strokeRect(28, 28, w - 56, h - 56)

  // category glyph
  ctx.strokeStyle = '#b8955a'
  ctx.fillStyle = '#5a5650'
  ctx.lineWidth = 8
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  drawCategoryGlyph(ctx, item.category, w / 2, h / 2 - 24)

  // name
  ctx.fillStyle = '#1a1916'
  ctx.font = '600 30px "Cormorant Garamond", Georgia, serif'
  ctx.textAlign = 'center'
  const name = item.name.length > 24 ? item.name.slice(0, 22) + '…' : item.name
  ctx.fillText(name, w / 2, h - 70)
  ctx.fillStyle = '#8a8680'
  ctx.font = '300 15px "Jost", sans-serif'
  ctx.fillText('Home Center', w / 2, h - 44)

  return { texture: textureFromCanvas(canvas), aspect: 1, usedFallback: true, bgIsLight: true }
}

function drawCategoryGlyph(ctx: CanvasRenderingContext2D, cat: CategoryId, cx: number, cy: number) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(5, 5) // glyphs drawn in ~24px space
  ctx.translate(-12, -12)
  const p = new Path2D(GLYPHS[cat] || GLYPHS.other)
  ctx.stroke(p)
  ctx.restore()
}

const GLYPHS: Record<string, string> = {
  beds: 'M3 18v-5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5M3 14h18M7 10V8a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2',
  sofas: 'M2 13a2 2 0 0 1 4 0v3h12v-3a2 2 0 0 1 4 0v5H2zM6 13V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5',
  chairs: 'M6 10V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v5M6 10h8a2 2 0 0 1 2 2v2H6zM6 14v6M16 14v6',
  tables: 'M3 9h18M5 9l1 11M19 9l-1 11M3 9l2-4h14l2 4',
  dining: 'M3 10h18v2H3zM5 12v8M19 12v8M8 6v4M16 6v4',
  cabinets: 'M5 3h14v18H5zM12 3v18M9 8h.01M15 8h.01',
  storage: 'M4 3h16v18H4zM12 3v18M7 7h2M15 7h2',
  lighting: 'M9 18h6M10 21h4M8 11a4 4 0 1 1 8 0c0 2-1.5 2.8-2 4h-4c-.5-1.2-2-2-2-4z',
  rugs: 'M3 6h18v12H3zM6 6v12M18 6v12',
  decor: 'M12 3c2 3 4 4.5 4 8a4 4 0 0 1-8 0c0-3.5 2-5 4-8z',
  other: 'M4 4h16v16H4zM4 12h16M12 4v16',
}

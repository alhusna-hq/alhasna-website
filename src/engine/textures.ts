/**
 * Procedural, self-contained textures (no network, no asset files).
 * They give the room believable warm-wood floors, soft plaster walls and
 * grounded contact shadows — the difference between "luxury interior" and "game".
 */
import * as THREE from 'three'

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  return [c, ctx]
}

/** Warm engineered-wood plank floor. */
export function makeWoodFloorTexture(): THREE.Texture {
  const [canvas, ctx] = makeCanvas(1024, 1024)
  const planks = 6
  const ph = canvas.height / planks
  const base = ['#c9b290', '#c1a883', '#cdb795', '#bba079', '#c6ad88', '#d0bb9a']

  for (let i = 0; i < planks; i++) {
    const y = i * ph
    const offset = (i % 2) * 180 // staggered seams
    ctx.fillStyle = base[i % base.length]
    ctx.fillRect(0, y, canvas.width, ph)

    // long grain streaks
    for (let s = 0; s < 60; s++) {
      const gy = y + Math.random() * ph
      ctx.strokeStyle = `rgba(${90 + Math.random() * 40}, ${68 + Math.random() * 30}, ${44 + Math.random() * 24}, ${0.04 + Math.random() * 0.06})`
      ctx.lineWidth = 0.6 + Math.random() * 1.4
      ctx.beginPath()
      const gx = Math.random() * canvas.width
      ctx.moveTo(gx, gy)
      ctx.bezierCurveTo(gx + 120, gy + (Math.random() - 0.5) * 8, gx + 240, gy + (Math.random() - 0.5) * 8, gx + 360, gy)
      ctx.stroke()
    }
    // plank seams (vertical) + horizontal divider
    ctx.fillStyle = 'rgba(60, 44, 28, 0.32)'
    ctx.fillRect(0, y, canvas.width, 1.5)
    for (let x = offset; x < canvas.width; x += 360) {
      ctx.fillRect(x, y, 1.5, ph)
    }
  }
  // gentle overall sheen variation
  const grad = ctx.createRadialGradient(512, 512, 80, 512, 512, 760)
  grad.addColorStop(0, 'rgba(255,250,240,0.10)')
  grad.addColorStop(1, 'rgba(40,30,18,0.10)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** Soft, faintly textured plaster wall. */
export function makePlasterTexture(hex = '#efe9e0'): THREE.Texture {
  const [canvas, ctx] = makeCanvas(512, 512)
  ctx.fillStyle = hex
  ctx.fillRect(0, 0, 512, 512)
  // very subtle noise so flat walls catch light naturally
  for (let i = 0; i < 9000; i++) {
    const a = Math.random() * 0.025
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(60,52,40,${a})`
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 1, 1)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Soft elliptical blob used as a grounded contact shadow under furniture. */
let _shadowTex: THREE.Texture | null = null
export function getContactShadowTexture(): THREE.Texture {
  if (_shadowTex) return _shadowTex
  const [canvas, ctx] = makeCanvas(256, 256)
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 124)
  g.addColorStop(0, 'rgba(20, 16, 10, 0.42)')
  g.addColorStop(0.55, 'rgba(20, 16, 10, 0.22)')
  g.addColorStop(1, 'rgba(20, 16, 10, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(128, 128, 124, 100, 0, 0, Math.PI * 2)
  ctx.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  _shadowTex = tex
  return tex
}

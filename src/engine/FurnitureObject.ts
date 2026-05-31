/**
 * A single placed piece of furniture in the room.
 *
 * Rendered as an upright, photo-textured billboard (the real product image),
 * grounded by a soft elliptical contact shadow so it reads as a solid object
 * sitting on the floor — not a floating sprite or a toy cube. Rugs lay flat.
 */
import * as THREE from 'three'
import type { FurnitureItem } from '../data/catalog-types'
import { getContactShadowTexture } from './textures'
import { loadFurnitureTexture } from './loaders'

let _counter = 0

export class FurnitureObject {
  readonly instanceId: string
  readonly item: FurnitureItem
  readonly group = new THREE.Group()

  rotationY = 0
  scaleFactor = 1
  knockout = false
  private readonly isRug: boolean

  private billboard!: THREE.Mesh
  private billboardMat!: THREE.MeshStandardMaterial
  private shadow!: THREE.Mesh
  private ring!: THREE.Mesh
  private baseW = 1 // visual plane width (m) at scale 1
  private baseH = 1 // visual plane height (m) at scale 1

  constructor(item: FurnitureItem) {
    this.item = item
    this.instanceId = `${item.id}-${++_counter}`
    this.isRug = item.category === 'rugs'
    this.group.userData.furniture = this
    this.buildPlaceholderShadow()
    this.buildRing()
  }

  /** Async: load the real photo and build the billboard. */
  async init(): Promise<void> {
    const loaded = await loadFurnitureTexture(this.item, this.knockout)
    const d = this.item.dimensions

    if (this.isRug) {
      this.baseW = d.width
      this.baseH = d.depth
      const geo = new THREE.PlaneGeometry(this.baseW, this.baseH)
      this.billboardMat = new THREE.MeshStandardMaterial({
        map: loaded.texture, roughness: 0.95, metalness: 0,
        side: THREE.FrontSide, transparent: true,
      })
      this.billboard = new THREE.Mesh(geo, this.billboardMat)
      this.billboard.rotation.x = -Math.PI / 2
      this.billboard.position.y = 0.006
      this.billboard.receiveShadow = true
      this.billboard.renderOrder = 1
    } else {
      // Keep the photo undistorted: height = real height, width follows the image aspect.
      this.baseH = d.height
      this.baseW = d.height * loaded.aspect
      const geo = new THREE.PlaneGeometry(this.baseW, this.baseH)
      this.billboardMat = new THREE.MeshStandardMaterial({
        map: loaded.texture, roughness: 0.85, metalness: 0,
        transparent: true, alphaTest: 0.04, side: THREE.DoubleSide,
      })
      this.billboard = new THREE.Mesh(geo, this.billboardMat)
      this.billboard.position.y = this.baseH / 2
      this.billboard.renderOrder = 3
    }
    this.billboard.userData.furnitureId = this.instanceId
    this.group.add(this.billboard)
    this.refreshShadow()
    this.applyTransform()
  }

  private buildPlaceholderShadow() {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.9,
    })
    this.shadow = new THREE.Mesh(geo, mat)
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.position.y = 0.012
    this.shadow.renderOrder = 2
    this.group.add(this.shadow)
  }

  private refreshShadow() {
    const d = this.item.dimensions
    const footW = Math.max(this.baseW, d.width) * 1.12
    const footD = Math.max(d.depth, this.isRug ? this.baseH : d.depth) * (this.isRug ? 1.02 : 1.3)
    this.shadow.scale.set(footW, footD, 1)
    ;(this.shadow.material as THREE.MeshBasicMaterial).opacity = this.isRug ? 0.0 : 0.9
  }

  private buildRing() {
    const geo = new THREE.RingGeometry(0.5, 0.56, 48)
    const mat = new THREE.MeshBasicMaterial({ color: 0xc8a96e, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })
    this.ring = new THREE.Mesh(geo, mat)
    this.ring.rotation.x = -Math.PI / 2
    this.ring.position.y = 0.02
    this.ring.renderOrder = 4
    this.ring.visible = false
    this.group.add(this.ring)
  }

  /** Re-apply position/rotation/scale to the group + ring sizing. */
  private applyTransform() {
    this.group.rotation.y = this.rotationY
    this.group.scale.setScalar(this.scaleFactor)
    const d = this.item.dimensions
    const r = (Math.max(this.baseW, d.width) * 0.5) + 0.18
    this.ring.scale.set(r / 0.53, r / 0.53, 1)
  }

  setPosition(x: number, z: number) { this.group.position.x = x; this.group.position.z = z }
  get position() { return this.group.position }

  setRotationY(rad: number) { this.rotationY = rad; this.group.rotation.y = rad }
  setScaleFactor(s: number) { this.scaleFactor = THREE.MathUtils.clamp(s, 0.4, 2.5); this.applyTransform() }

  /** Toggle background knockout (reloads the texture). */
  async setKnockout(on: boolean) {
    if (on === this.knockout) return
    this.knockout = on
    const loaded = await loadFurnitureTexture(this.item, on)
    if (this.billboardMat) {
      this.billboardMat.map = loaded.texture
      this.billboardMat.needsUpdate = true
      if (!this.isRug) {
        this.baseW = this.item.dimensions.height * loaded.aspect
        ;(this.billboard.geometry as THREE.PlaneGeometry).dispose()
        this.billboard.geometry = new THREE.PlaneGeometry(this.baseW, this.baseH)
        this.refreshShadow()
        this.applyTransform()
      }
    }
  }

  setSelected(on: boolean) {
    this.ring.visible = on
    if (this.billboardMat) {
      this.billboardMat.emissive = new THREE.Color(on ? 0x3a2f18 : 0x000000)
      this.billboardMat.emissiveIntensity = on ? 0.25 : 0
      this.billboardMat.needsUpdate = true
    }
  }

  /** AABB half-extents (metres) of the footprint after rotation + scale — used for clamping. */
  getHalfExtents(): { x: number; z: number } {
    const d = this.item.dimensions
    const w = Math.max(this.baseW, d.width) * this.scaleFactor
    const depth = (this.isRug ? this.baseH : d.depth) * this.scaleFactor
    const c = Math.abs(Math.cos(this.rotationY)), s = Math.abs(Math.sin(this.rotationY))
    return { x: (w * c + depth * s) / 2, z: (w * s + depth * c) / 2 }
  }

  /** Live (scaled) real-world dimensions for the inspector. */
  get liveDimensions() {
    const d = this.item.dimensions
    return { width: d.width * this.scaleFactor, height: d.height * this.scaleFactor, depth: d.depth * this.scaleFactor }
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
      const mat = m.material as THREE.Material | THREE.Material[]
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else if (mat) mat.dispose()
    })
    this.group.removeFromParent()
  }
}

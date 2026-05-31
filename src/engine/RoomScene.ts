/**
 * RoomScene — the realistic 3D room and all interaction.
 *
 * Renders a warm, soft-lit interior "set" (wood floor + plaster walls), places
 * photo-billboard furniture, and supports select / drag (clamped to the room) /
 * rotate / scale / duplicate / delete, plus perspective / top / front / side
 * camera presets and PNG export.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { FurnitureItem } from '../data/catalog-types'
import { FurnitureObject } from './FurnitureObject'
import { makeWoodFloorTexture, makePlasterTexture } from './textures'

export type ViewMode = '3d' | 'top' | 'front' | 'side'
export type RoomType = 'living' | 'bedroom' | 'dining' | 'office'

interface RoomDims { w: number; d: number; h: number }
const ROOM_PRESETS: Record<RoomType, RoomDims> = {
  living: { w: 5.4, d: 4.4, h: 2.85 },
  bedroom: { w: 4.8, d: 4.2, h: 2.85 },
  dining: { w: 5.0, d: 4.0, h: 2.9 },
  office: { w: 4.2, d: 3.6, h: 2.8 },
}

export interface PlacedState {
  itemId: string
  x: number
  z: number
  rotationY: number
  scaleFactor: number
  knockout: boolean
}
export interface SerializedLayout {
  roomType: RoomType
  wallColor: string
  items: PlacedState[]
}

export class RoomScene {
  private host: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private raycaster = new THREE.Raycaster()
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

  private roomGroup = new THREE.Group()
  private floorMat!: THREE.MeshStandardMaterial
  private wallMats: THREE.MeshStandardMaterial[] = []
  private keyLight!: THREE.DirectionalLight

  private objects: FurnitureObject[] = []
  private selected: FurnitureObject | null = null

  private roomType: RoomType = 'living'
  private dims: RoomDims = ROOM_PRESETS.living
  private wallColor = '#efe9e0'

  // camera animation
  private camFrom = new THREE.Vector3()
  private camTo = new THREE.Vector3()
  private lookFrom = new THREE.Vector3()
  private lookTo = new THREE.Vector3()
  private camAnim = 0

  // drag
  private dragging = false
  private dragOffset = new THREE.Vector3()
  private pointerDownAt = { x: 0, y: 0 }
  private movedWhileDown = false

  // callbacks
  onSelectionChange: (obj: FurnitureObject | null) => void = () => {}
  onItemsChange: () => void = () => {}

  constructor(host: HTMLElement) {
    this.host = host
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.06
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    host.appendChild(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.minDistance = 2.4
    this.controls.maxDistance = 16
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.controls.target.set(0, 0.9, 0)

    this.setupEnvironment()
    this.setupLights()
    this.buildRoom()
    this.setView('3d', true)
    this.bindEvents()
    this.resize()
    this.renderer.setAnimationLoop(() => this.tick())
  }

  // ── setup ────────────────────────────────────────────────────────────────
  private setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.55
    this.scene.add(this.roomGroup)
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight(0xfff4e6, 0xb8a98f, 0.55)
    this.scene.add(hemi)
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.18))

    this.keyLight = new THREE.DirectionalLight(0xfff1da, 1.7)
    this.keyLight.position.set(4, 6.5, 5)
    this.keyLight.castShadow = true
    this.keyLight.shadow.mapSize.set(2048, 2048)
    this.keyLight.shadow.bias = -0.0006
    this.keyLight.shadow.normalBias = 0.02
    const c = this.keyLight.shadow.camera
    c.near = 1; c.far = 30; c.left = -8; c.right = 8; c.top = 8; c.bottom = -8
    this.scene.add(this.keyLight)
    this.scene.add(this.keyLight.target)

    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.35)
    fill.position.set(-5, 4, 3)
    this.scene.add(fill)
  }

  private buildRoom() {
    // dispose old
    this.roomGroup.clear()
    this.wallMats = []
    const { w, d, h } = this.dims

    // floor
    const floorTex = makeWoodFloorTexture()
    floorTex.repeat.set(w / 1.3, d / 1.3)
    this.floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.02 })
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.roomGroup.add(floor)

    // walls (back, left, right) — thin boxes for corner depth
    const t = 0.09
    const plaster = makePlasterTexture(this.wallColor)
    const mkWallMat = () => {
      const m = new THREE.MeshStandardMaterial({ map: plaster.clone(), color: new THREE.Color(this.wallColor), roughness: 0.96, metalness: 0 })
      m.map!.repeat.set(2, 1)
      this.wallMats.push(m)
      return m
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + t, h, t), mkWallMat())
    back.position.set(0, h / 2, -d / 2 - t / 2)
    const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), mkWallMat())
    left.position.set(-w / 2 - t / 2, h / 2, 0)
    const right = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), mkWallMat())
    right.position.set(w / 2 + t / 2, h / 2, 0)
    for (const wall of [back, left, right]) { wall.receiveShadow = true; wall.castShadow = false; this.roomGroup.add(wall) }

    // baseboards
    const bbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 })
    const bbH = 0.1
    const bbBack = new THREE.Mesh(new THREE.BoxGeometry(w, bbH, 0.03), bbMat)
    bbBack.position.set(0, bbH / 2, -d / 2 + 0.015)
    const bbLeft = new THREE.Mesh(new THREE.BoxGeometry(0.03, bbH, d), bbMat)
    bbLeft.position.set(-w / 2 + 0.015, bbH / 2, 0)
    const bbRight = new THREE.Mesh(new THREE.BoxGeometry(0.03, bbH, d), bbMat)
    bbRight.position.set(w / 2 - 0.015, bbH / 2, 0)
    this.roomGroup.add(bbBack, bbLeft, bbRight)

    // aim the key light at the room centre
    this.keyLight.target.position.set(0, 0.8, 0)
  }

  // ── public API ─────────────────────────────────────────────────────────────
  async addFurniture(item: FurnitureItem): Promise<FurnitureObject> {
    const obj = new FurnitureObject(item)
    this.scene.add(obj.group)
    await obj.init()
    // place a little in front of room centre, offset so multiple items don't stack
    const jitter = (this.objects.length % 4) * 0.35 - 0.5
    obj.setRotationY(0)
    obj.setPosition(jitter, this.dims.d * 0.12)
    this.clampToRoom(obj)
    this.objects.push(obj)
    this.select(obj)
    this.onItemsChange()
    return obj
  }

  duplicateSelected(): void {
    if (!this.selected) return
    const src = this.selected
    const obj = new FurnitureObject(src.item)
    this.scene.add(obj.group)
    obj.init().then(() => {
      obj.setRotationY(src.rotationY)
      obj.setScaleFactor(src.scaleFactor)
      obj.setKnockout(src.knockout)
      obj.setPosition(src.position.x + 0.5, src.position.z + 0.5)
      this.clampToRoom(obj)
      this.objects.push(obj)
      this.select(obj)
      this.onItemsChange()
    })
  }

  removeSelected(): void {
    if (!this.selected) return
    this.removeObject(this.selected)
  }

  removeObject(obj: FurnitureObject): void {
    const i = this.objects.indexOf(obj)
    if (i >= 0) this.objects.splice(i, 1)
    if (this.selected === obj) this.select(null)
    obj.dispose()
    this.onItemsChange()
  }

  clear(): void {
    for (const o of [...this.objects]) o.dispose()
    this.objects = []
    this.select(null)
    this.onItemsChange()
  }

  select(obj: FurnitureObject | null): void {
    if (this.selected === obj) { this.onSelectionChange(obj); return }
    this.selected?.setSelected(false)
    this.selected = obj
    obj?.setSelected(true)
    this.onSelectionChange(obj)
  }

  selectById(instanceId: string): void {
    this.select(this.objects.find((o) => o.instanceId === instanceId) ?? null)
  }

  getObjects(): FurnitureObject[] { return this.objects }
  getSelected(): FurnitureObject | null { return this.selected }

  setRoomType(type: RoomType): void {
    this.roomType = type
    this.dims = ROOM_PRESETS[type]
    this.buildRoom()
    for (const o of this.objects) this.clampToRoom(o)
    if (this.currentView !== '3d') this.setView(this.currentView, true)
  }
  getRoomType(): RoomType { return this.roomType }

  setWallColor(hex: string): void {
    this.wallColor = hex
    for (const m of this.wallMats) m.color.set(hex)
  }
  getWallColor(): string { return this.wallColor }

  // ── camera views ────────────────────────────────────────────────────────────
  private currentView: ViewMode = '3d'
  setView(view: ViewMode, instant = false): void {
    this.currentView = view
    const { w, d, h } = this.dims
    const look = new THREE.Vector3(0, 0.85, 0)
    let pos: THREE.Vector3
    switch (view) {
      case 'top': pos = new THREE.Vector3(0, Math.max(w, d) * 1.7, 0.001); look.set(0, 0, 0); break
      case 'front': pos = new THREE.Vector3(0, h * 0.5, d * 1.85); break
      case 'side': pos = new THREE.Vector3(w * 1.9, h * 0.5, 0.001); break
      default: pos = new THREE.Vector3(w * 0.85, h * 1.08, d * 1.16); look.set(0, 0.95, -0.05)
    }
    if (instant) {
      this.camera.position.copy(pos)
      this.controls.target.copy(look)
      this.controls.update()
      this.camAnim = 0
    } else {
      this.camFrom.copy(this.camera.position); this.camTo.copy(pos)
      this.lookFrom.copy(this.controls.target); this.lookTo.copy(look)
      this.camAnim = 1
      this.controls.enabled = false
    }
  }
  getView(): ViewMode { return this.currentView }

  resetCamera(): void { this.setView('3d') }

  zoom(dir: 'in' | 'out'): void {
    const t = this.controls.target
    const offset = this.camera.position.clone().sub(t)
    offset.multiplyScalar(dir === 'in' ? 0.82 : 1.22)
    const len = offset.length()
    if (len < this.controls.minDistance || len > this.controls.maxDistance) return
    this.camera.position.copy(t).add(offset)
    this.controls.update()
  }

  // ── export / serialize ──────────────────────────────────────────────────────
  exportPNG(): string {
    const prev = this.scene.background
    this.scene.background = new THREE.Color(0xe9e1d4)
    this.renderer.render(this.scene, this.camera)
    const url = this.renderer.domElement.toDataURL('image/png')
    this.scene.background = prev
    return url
  }

  serialize(): SerializedLayout {
    return {
      roomType: this.roomType,
      wallColor: this.wallColor,
      items: this.objects.map((o) => ({
        itemId: o.item.id, x: o.position.x, z: o.position.z,
        rotationY: o.rotationY, scaleFactor: o.scaleFactor, knockout: o.knockout,
      })),
    }
  }

  async loadLayout(data: SerializedLayout, resolve: (id: string) => FurnitureItem | undefined): Promise<void> {
    this.clear()
    this.setRoomType(data.roomType)
    this.setWallColor(data.wallColor)
    for (const s of data.items) {
      const item = resolve(s.itemId)
      if (!item) continue
      const obj = new FurnitureObject(item)
      this.scene.add(obj.group)
      await obj.init()
      obj.setRotationY(s.rotationY)
      obj.setScaleFactor(s.scaleFactor)
      if (s.knockout) await obj.setKnockout(true)
      obj.setPosition(s.x, s.z)
      this.clampToRoom(obj)
      this.objects.push(obj)
    }
    this.select(null)
    this.onItemsChange()
  }

  // ── interaction ──────────────────────────────────────────────────────────────
  private bindEvents() {
    const el = this.renderer.domElement
    el.addEventListener('pointerdown', (e) => this.onPointerDown(e))
    el.addEventListener('pointermove', (e) => this.onPointerMove(e))
    window.addEventListener('pointerup', () => this.onPointerUp())
    window.addEventListener('resize', () => this.resize())
  }

  private ndc(e: PointerEvent): THREE.Vector2 {
    const r = this.renderer.domElement.getBoundingClientRect()
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }

  private pickFurniture(e: PointerEvent): FurnitureObject | null {
    this.raycaster.setFromCamera(this.ndc(e), this.camera)
    const meshes = this.objects.map((o) => o.group)
    const hits = this.raycaster.intersectObjects(meshes, true)
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object
      while (o) {
        if (o.userData.furniture instanceof FurnitureObject) return o.userData.furniture
        o = o.parent
      }
    }
    return null
  }

  private onPointerDown(e: PointerEvent) {
    this.pointerDownAt = { x: e.clientX, y: e.clientY }
    this.movedWhileDown = false
    const obj = this.pickFurniture(e)
    if (obj) {
      this.select(obj)
      this.dragging = true
      this.controls.enabled = false
      // offset between hit point on floor and object centre
      const p = new THREE.Vector3()
      this.raycaster.setFromCamera(this.ndc(e), this.camera)
      this.raycaster.ray.intersectPlane(this.floorPlane, p)
      this.dragOffset.set(obj.position.x - p.x, 0, obj.position.z - p.z)
    }
  }

  private onPointerMove(e: PointerEvent) {
    if (Math.abs(e.clientX - this.pointerDownAt.x) + Math.abs(e.clientY - this.pointerDownAt.y) > 3) this.movedWhileDown = true
    if (!this.dragging || !this.selected) return
    const p = new THREE.Vector3()
    this.raycaster.setFromCamera(this.ndc(e), this.camera)
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, p)) return
    this.selected.setPosition(p.x + this.dragOffset.x, p.z + this.dragOffset.z)
    this.clampToRoom(this.selected)
  }

  private onPointerUp() {
    if (this.dragging) {
      this.dragging = false
      this.controls.enabled = true
      this.onSelectionChange(this.selected) // refresh inspector position read-outs
    } else if (!this.movedWhileDown) {
      // a plain click on empty space deselects
      // (pickFurniture already ran on down; if nothing was selected this is a no-op)
    }
  }

  /** Keep an item's footprint fully inside the room. */
  private clampToRoom(obj: FurnitureObject) {
    const he = obj.getHalfExtents()
    const maxX = this.dims.w / 2 - he.x - 0.02
    const maxZ = this.dims.d / 2 - he.z - 0.02
    obj.setPosition(
      THREE.MathUtils.clamp(obj.position.x, -maxX, maxX),
      THREE.MathUtils.clamp(obj.position.z, -maxZ, maxZ),
    )
  }

  // ── loop ─────────────────────────────────────────────────────────────────────
  private resize() {
    const w = this.host.clientWidth || 1
    const h = this.host.clientHeight || 1
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private tick() {
    if (this.camAnim > 0) {
      this.camAnim = Math.max(0, this.camAnim - 0.045)
      const t = 1 - this.easeInOut(this.camAnim)
      this.camera.position.lerpVectors(this.camFrom, this.camTo, t)
      this.controls.target.lerpVectors(this.lookFrom, this.lookTo, t)
      if (this.camAnim === 0) this.controls.enabled = true
    }
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  private easeInOut(x: number) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2 }
}

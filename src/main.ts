/**
 * Al-Hasani Home Center — Room Planner bootstrap.
 * Wires the 3D room, catalog, inspector, top bar, bottom strip and persistence.
 */
import './styles/planner.css'
import { RoomScene, type ViewMode, type RoomType, type SerializedLayout } from './engine/RoomScene'
import { CatalogPanel } from './ui/catalog'
import { InspectorPanel } from './ui/inspector'
import { furnitureCatalog } from './data/furnitureCatalog'
import type { FurnitureItem } from './data/catalog-types'

const SAVE_KEY = 'ahc_planner_layout_v1'
const byId = new Map(furnitureCatalog.map((i) => [i.id, i]))

const host = document.getElementById('sceneHost')!
const scene = new RoomScene(host)
const inspector = new InspectorPanel(scene)
const hint = document.getElementById('stageHint')!

let hintDismissed = false
function dismissHint() { if (!hintDismissed) { hint.classList.add('is-hidden'); hintDismissed = true } }

// ── Catalog → add to room ──────────────────────────────────────────────────
const catalog = new CatalogPanel(async (item: FurnitureItem) => {
  dismissHint()
  await scene.addFurniture(item)
  closeMobilePanels()
  openInspectorMobile()
})
void catalog

// ── Scene callbacks ──────────────────────────────────────────────────────────
scene.onSelectionChange = (obj) => {
  inspector.render(obj)
  renderStrip()
}
scene.onItemsChange = () => renderStrip()
inspector.render(null)

// ── Bottom strip (placed items) ───────────────────────────────────────────────
const stripEl = document.getElementById('placedItems')!
function renderStrip() {
  const objs = scene.getObjects()
  const sel = scene.getSelected()
  if (objs.length === 0) {
    stripEl.innerHTML = `<span class="pl-strip__empty">No furniture yet — pick something from the catalog to begin.</span>`
    return
  }
  stripEl.innerHTML = objs.map((o) => `
    <div class="pl-pill ${o === sel ? 'is-active' : ''}" data-id="${o.instanceId}">
      <img class="pl-pill__img" src="${attr(o.item.thumbnail || o.item.image)}" alt="" onerror="this.style.visibility='hidden'">
      <span class="pl-pill__name">${esc(o.item.name)}</span>
      <button class="pl-pill__x" data-remove="${o.instanceId}" aria-label="Remove">×</button>
    </div>`).join('')
  stripEl.querySelectorAll<HTMLElement>('.pl-pill').forEach((pill) => {
    pill.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).dataset.remove) return
      scene.selectById(pill.dataset.id!)
    })
  })
  stripEl.querySelectorAll<HTMLElement>('.pl-pill__x').forEach((x) => {
    x.addEventListener('click', (e) => {
      e.stopPropagation()
      const obj = scene.getObjects().find((o) => o.instanceId === x.dataset.remove)
      if (obj) scene.removeObject(obj)
    })
  })
}
renderStrip()

// ── Top bar: room type & views ─────────────────────────────────────────────────
const roomSelect = document.getElementById('roomType') as HTMLSelectElement
roomSelect.addEventListener('change', () => scene.setRoomType(roomSelect.value as RoomType))

const viewBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-view-btn]'))
function setActiveView(view: ViewMode) {
  viewBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.viewBtn === view))
  document.getElementById('planner-root')!.dataset.view = view
}
viewBtns.forEach((b) => b.addEventListener('click', () => {
  const v = b.dataset.viewBtn as ViewMode
  scene.setView(v)
  setActiveView(v)
}))

document.getElementById('btnReset')!.addEventListener('click', () => { scene.resetCamera(); setActiveView('3d') })

document.getElementById('btnClear')!.addEventListener('click', () => {
  if (scene.getObjects().length === 0) return
  scene.clear()
  toast('Room cleared')
})

// ── Zoom ───────────────────────────────────────────────────────────────────────
document.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((b) =>
  b.addEventListener('click', () => scene.zoom(b.dataset.zoom as 'in' | 'out')))

// ── Save / load (localStorage) ────────────────────────────────────────────────
document.getElementById('btnSave')!.addEventListener('click', () => {
  localStorage.setItem(SAVE_KEY, JSON.stringify(scene.serialize()))
  toast('Layout saved to this browser')
})

document.getElementById('btnExport')!.addEventListener('click', () => {
  const url = scene.exportPNG()
  const a = document.createElement('a')
  a.href = url
  a.download = `home-center-room-${Date.now()}.png`
  a.click()
  toast('Snapshot downloaded')
})

// Restore a saved layout on load (only if the referenced products still exist)
;(async () => {
  const raw = localStorage.getItem(SAVE_KEY)
  if (!raw || furnitureCatalog.length === 0) return
  try {
    const data = JSON.parse(raw) as SerializedLayout
    if (data.items?.some((i) => byId.has(i.itemId))) {
      await scene.loadLayout(data, (id) => byId.get(id))
      roomSelect.value = data.roomType
      if (scene.getObjects().length > 0) { dismissHint(); toast('Restored your saved layout') }
    }
  } catch { /* ignore corrupt save */ }
})()

// ── Mobile drawers ───────────────────────────────────────────────────────────
const catalogPanel = document.getElementById('catalogPanel')!
const inspectorPanel = document.getElementById('inspectorPanel')!
document.getElementById('btnMobileCatalog')!.addEventListener('click', () => {
  catalogPanel.classList.toggle('is-open')
  inspectorPanel.classList.remove('is-open')
})
function closeMobilePanels() { catalogPanel.classList.remove('is-open') }
function openInspectorMobile() { if (window.innerWidth <= 1024) inspectorPanel.classList.add('is-open') }
host.addEventListener('pointerdown', () => { catalogPanel.classList.remove('is-open') })

// ── Toast ──────────────────────────────────────────────────────────────────────
let toastTimer: number | undefined
function toast(msg: string) {
  let el = document.querySelector<HTMLElement>('.pl-toast')
  if (!el) { el = document.createElement('div'); el.className = 'pl-toast'; document.body.appendChild(el) }
  el.textContent = msg
  el.classList.add('is-show')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el!.classList.remove('is-show'), 2200)
}

// ── Hide loading overlay once the first frame is up ────────────────────────────
requestAnimationFrame(() => requestAnimationFrame(() => {
  document.getElementById('sceneLoading')!.classList.add('is-done')
}))

function esc(s: string): string { return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!)) }
function attr(s: string): string { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)) }

/**
 * Right panel — settings for the selected piece, or room settings when nothing
 * is selected. Drives rotate / scale / background-knockout / duplicate / delete.
 */
import type { RoomScene, RoomType } from '../engine/RoomScene'
import type { FurnitureObject } from '../engine/FurnitureObject'
import { CATEGORY_LABEL } from '../data/catalog-types'
import { formatPrice } from './catalog'

const WALL_SWATCHES = [
  { hex: '#efe9e0', name: 'Ivory' },
  { hex: '#e6ddcd', name: 'Greige' },
  { hex: '#dcd2c0', name: 'Sand' },
  { hex: '#dde1d4', name: 'Sage' },
  { hex: '#d9c7b4', name: 'Clay' },
]
const ROOM_LABELS: Record<RoomType, string> = { living: 'Living Room', bedroom: 'Bedroom', dining: 'Dining Room', office: 'Home Office' }

export class InspectorPanel {
  private body: HTMLElement
  constructor(private scene: RoomScene) {
    this.body = document.getElementById('inspectorBody')!
  }

  render(obj: FurnitureObject | null) {
    if (!obj) { this.renderRoom(); return }
    const it = obj.item
    const cm = (m: number) => Math.round(m * 100)
    const d = obj.liveDimensions
    this.body.innerHTML = `
      <div class="pl-insp__section">
        <div class="pl-insp__eyebrow">Selected piece</div>
        <div class="pl-insp__title">${esc(it.name)}</div>
        <div class="pl-insp__preview"><img src="${escA(it.image)}" alt="${escA(it.name)}"
             onerror="this.style.opacity='0.25'"></div>
        <div class="pl-card__meta">
          <span class="pl-card__price ${it.price == null ? 'pl-card__price--ask' : ''}">${formatPrice(it)}</span>
          <span class="pl-card__tag">${CATEGORY_LABEL[it.category]}</span>
        </div>
        <div class="pl-insp__tags">${it.tags.map((t) => `<span class="pl-insp__tag">${esc(t)}</span>`).join('')}</div>
      </div>

      <div class="pl-insp__section">
        <div class="pl-insp__eyebrow">Dimensions</div>
        <div class="pl-dims" id="dimRead">
          <div class="pl-dim"><div class="pl-dim__k">Width</div><div class="pl-dim__v" data-d="w">${cm(d.width)}</div><div class="pl-dim__u">cm</div></div>
          <div class="pl-dim"><div class="pl-dim__k">Depth</div><div class="pl-dim__v" data-d="d">${cm(d.depth)}</div><div class="pl-dim__u">cm</div></div>
          <div class="pl-dim"><div class="pl-dim__k">Height</div><div class="pl-dim__v" data-d="h">${cm(d.height)}</div><div class="pl-dim__u">cm</div></div>
        </div>
        ${it.dimensions.estimated ? `<div class="pl-est">Estimated size — set exact values in metadata.json.</div>` : ''}
      </div>

      <div class="pl-insp__section">
        <div class="pl-insp__eyebrow">Arrange</div>
        <div class="pl-control">
          <div class="pl-control__label"><span>Rotation</span><span class="pl-control__val" id="rotVal">${Math.round((obj.rotationY * 180 / Math.PI) % 360)}°</span></div>
          <input class="pl-range" type="range" id="rotRange" min="0" max="360" step="1" value="${Math.round((obj.rotationY * 180 / Math.PI) % 360)}">
        </div>
        <div class="pl-control">
          <div class="pl-control__label"><span>Scale</span><span class="pl-control__val" id="scaleVal">${Math.round(obj.scaleFactor * 100)}%</span></div>
          <input class="pl-range" type="range" id="scaleRange" min="40" max="250" step="1" value="${Math.round(obj.scaleFactor * 100)}">
        </div>
        <div class="pl-toggle" id="knockoutToggle" role="button" tabindex="0">
          <div><div class="pl-toggle__txt">Remove background</div><div class="pl-toggle__hint">For product shots on white</div></div>
          <div class="pl-switch ${obj.knockout ? 'is-on' : ''}" id="knockoutSwitch"></div>
        </div>
      </div>

      <div class="pl-insp__section">
        <div class="pl-row">
          <button class="pl-action" id="btnDuplicate">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="9" y="9" width="11" height="11" rx="1.5"/><path d="M5 15V5a1.5 1.5 0 0 1 1.5-1.5H15"/></svg>
            Duplicate</button>
          <button class="pl-action pl-action--danger" id="btnDelete">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>
            Delete</button>
        </div>
      </div>`

    const rot = this.body.querySelector<HTMLInputElement>('#rotRange')!
    const rotVal = this.body.querySelector<HTMLElement>('#rotVal')!
    rot.addEventListener('input', () => {
      obj.setRotationY((+rot.value) * Math.PI / 180)
      rotVal.textContent = `${rot.value}°`
    })
    const sc = this.body.querySelector<HTMLInputElement>('#scaleRange')!
    const scVal = this.body.querySelector<HTMLElement>('#scaleVal')!
    sc.addEventListener('input', () => {
      obj.setScaleFactor((+sc.value) / 100)
      scVal.textContent = `${sc.value}%`
      const dd = obj.liveDimensions
      this.body.querySelector('[data-d="w"]')!.textContent = String(cm(dd.width))
      this.body.querySelector('[data-d="d"]')!.textContent = String(cm(dd.depth))
      this.body.querySelector('[data-d="h"]')!.textContent = String(cm(dd.height))
    })
    const toggle = this.body.querySelector<HTMLElement>('#knockoutToggle')!
    const sw = this.body.querySelector<HTMLElement>('#knockoutSwitch')!
    const doToggle = () => { const on = !obj.knockout; sw.classList.toggle('is-on', on); obj.setKnockout(on) }
    toggle.addEventListener('click', doToggle)
    toggle.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doToggle() } })
    this.body.querySelector('#btnDuplicate')!.addEventListener('click', () => this.scene.duplicateSelected())
    this.body.querySelector('#btnDelete')!.addEventListener('click', () => this.scene.removeSelected())
  }

  private renderRoom() {
    const type = this.scene.getRoomType()
    const wall = this.scene.getWallColor()
    const n = this.scene.getObjects().length
    this.body.innerHTML = `
      <div class="pl-insp__section">
        <div class="pl-insp__eyebrow">Room</div>
        <div class="pl-insp__title">${ROOM_LABELS[type]}</div>
        <div class="pl-est" style="margin-top:6px">${n} item${n === 1 ? '' : 's'} placed</div>
      </div>
      <div class="pl-insp__section">
        <div class="pl-insp__eyebrow">Wall finish</div>
        <div class="pl-swatches" id="wallSwatches">
          ${WALL_SWATCHES.map((s) => `<button class="pl-swatch ${s.hex.toLowerCase() === wall.toLowerCase() ? 'is-on' : ''}" data-hex="${s.hex}" style="background:${s.hex}" title="${s.name}"></button>`).join('')}
        </div>
      </div>
      <div class="pl-insp__section">
        <div class="pl-hint-empty">
          <svg viewBox="0 0 24 24" fill="none" stroke-width="1.4"><path d="M3 21V8l9-5 9 5v13M3 21h18M9 21v-6h6v6"/></svg>
          <p>Select a piece in the room to rotate, resize, duplicate or remove it.</p>
        </div>
      </div>`
    this.body.querySelectorAll<HTMLButtonElement>('.pl-swatch').forEach((b) => {
      b.addEventListener('click', () => {
        this.scene.setWallColor(b.dataset.hex!)
        this.body.querySelectorAll('.pl-swatch').forEach((x) => x.classList.toggle('is-on', x === b))
      })
    })
  }
}

function esc(s: string): string { return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!)) }
function escA(s: string): string { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)) }

/**
 * Left rail — the product catalog built from YOUR furniture library.
 * Search + category filters + premium product cards. Never shows a broken
 * image: a tasteful vector card is substituted only if a photo fails to load.
 */
import { furnitureCatalog } from '../data/furnitureCatalog'
import { CATEGORY_META, CATEGORY_LABEL, type CategoryId, type FurnitureItem } from '../data/catalog-types'

const fallbackCache = new Map<CategoryId, string>()

/** Inline SVG data-URL used if a product photo is missing/broken. */
function fallbackSVG(cat: CategoryId): string {
  if (fallbackCache.has(cat)) return fallbackCache.get(cat)!
  const meta = CATEGORY_META.find((c) => c.id === cat) ?? CATEGORY_META[CATEGORY_META.length - 1]
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240' viewBox='0 0 240 240'>
    <defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'>
      <stop offset='0' stop-color='#f3ede3'/><stop offset='1' stop-color='#e3d8c6'/></linearGradient></defs>
    <rect width='240' height='240' fill='url(%23g)'/>
    <g transform='translate(108,98) scale(4)' fill='none' stroke='#b8955a' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'><path d='${meta.icon}'/></g>
    <text x='120' y='196' text-anchor='middle' font-family='Georgia,serif' font-size='15' fill='#8a8680'>Home Center</text>
  </svg>`
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27')
  fallbackCache.set(cat, url)
  return url
}

export function formatPrice(item: FurnitureItem): string {
  if (item.price == null) return 'Price on request'
  return `${item.price.toLocaleString('en-US')} ${item.currency ?? 'IQD'}`
}

export class CatalogPanel {
  private gridEl: HTMLElement
  private chipsEl: HTMLElement
  private searchEl: HTMLInputElement
  private countEl: HTMLElement
  private active: CategoryId | 'all' = 'all'
  private query = ''

  constructor(private onAdd: (item: FurnitureItem) => void) {
    this.gridEl = document.getElementById('productGrid')!
    this.chipsEl = document.getElementById('categoryChips')!
    this.searchEl = document.getElementById('searchInput') as HTMLInputElement
    this.countEl = document.getElementById('catalogCount')!
    this.searchEl.addEventListener('input', () => { this.query = this.searchEl.value.trim().toLowerCase(); this.renderGrid() })
    this.renderChips()
    this.renderGrid()
  }

  private counts(): Record<string, number> {
    const c: Record<string, number> = {}
    for (const it of furnitureCatalog) c[it.category] = (c[it.category] || 0) + 1
    return c
  }

  private renderChips() {
    const counts = this.counts()
    const present = CATEGORY_META.filter((m) => counts[m.id])
    const chips: string[] = [
      `<button class="pl-chip ${this.active === 'all' ? 'is-active' : ''}" data-cat="all">All <span class="pl-chip__n">${furnitureCatalog.length}</span></button>`,
    ]
    for (const m of present) {
      chips.push(`<button class="pl-chip ${this.active === m.id ? 'is-active' : ''}" data-cat="${m.id}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="${m.icon}"/></svg>
        ${m.label} <span class="pl-chip__n">${counts[m.id]}</span></button>`)
    }
    this.chipsEl.innerHTML = chips.join('')
    this.chipsEl.querySelectorAll<HTMLButtonElement>('.pl-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.active = (btn.dataset.cat as CategoryId | 'all')
        this.chipsEl.querySelectorAll('.pl-chip').forEach((b) => b.classList.toggle('is-active', b === btn))
        this.renderGrid()
      })
    })
  }

  private filtered(): FurnitureItem[] {
    return furnitureCatalog.filter((it) => {
      if (this.active !== 'all' && it.category !== this.active) return false
      if (!this.query) return true
      const hay = `${it.name} ${it.tags.join(' ')} ${CATEGORY_LABEL[it.category]}`.toLowerCase()
      return hay.includes(this.query)
    })
  }

  private renderGrid() {
    const items = this.filtered()
    this.countEl.textContent = String(furnitureCatalog.length)

    if (furnitureCatalog.length === 0) {
      this.gridEl.innerHTML = `<div class="pl-empty">
        <h3>Your catalog is empty</h3>
        <p>Add your Home Center product photos to <code>/public/furniture</code> and run <code>npm run catalog</code>.<br>They'll appear here instantly — no broken images, no placeholders.</p>
      </div>`
      return
    }
    if (items.length === 0) {
      this.gridEl.innerHTML = `<div class="pl-empty"><h3>No matches</h3><p>Try a different search or category.</p></div>`
      return
    }

    this.gridEl.innerHTML = items.map((it) => {
      const ask = it.price == null
      return `<button class="pl-card" data-id="${it.id}" title="Add “${escapeHtml(it.name)}”">
        <div class="pl-card__img">
          <img src="${escapeAttr(it.thumbnail || it.image)}" alt="${escapeAttr(it.name)}" loading="lazy"
               onerror="this.onerror=null;this.src='${fallbackSVG(it.category)}'" />
          <span class="pl-card__add" aria-hidden="true">+</span>
        </div>
        <div class="pl-card__body">
          <div class="pl-card__name">${escapeHtml(it.name)}</div>
          <div class="pl-card__meta">
            <span class="pl-card__price ${ask ? 'pl-card__price--ask' : ''}">${formatPrice(it)}</span>
            <span class="pl-card__tag">${CATEGORY_LABEL[it.category]}</span>
          </div>
        </div>
      </button>`
    }).join('')

    this.gridEl.querySelectorAll<HTMLButtonElement>('.pl-card').forEach((card) => {
      card.addEventListener('click', () => {
        const item = furnitureCatalog.find((x) => x.id === card.dataset.id)
        if (item) this.onAdd(item)
      })
    })
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
}
function escapeAttr(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

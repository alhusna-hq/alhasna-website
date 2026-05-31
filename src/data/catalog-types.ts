/**
 * Shared catalog data model for the Al-Hasani Home Center room planner.
 *
 * The actual product list (`furnitureCatalog`) lives in `furnitureCatalog.ts`, which is
 * GENERATED from the images you drop into `/public/furniture/` by running:
 *
 *     npm run catalog
 *
 * Do not hand-edit the generated file — re-run the command instead. To override product
 * names, prices, dimensions or tags, add a `/public/furniture/metadata.json` file
 * (see `/public/furniture/README.md`).
 */

/** Canonical, IKEA-like top-level categories used across the planner UI. */
export type CategoryId =
  | 'beds'
  | 'sofas'
  | 'chairs'
  | 'tables'
  | 'dining'
  | 'cabinets'
  | 'storage'
  | 'lighting'
  | 'rugs'
  | 'decor'
  | 'other'

/** Real-world size in metres. Drives correct 3D scale inside the room. */
export interface Dimensions {
  /** Width across the front face (X), metres. */
  width: number
  /** Height off the floor (Y), metres. */
  height: number
  /** Depth front-to-back (Z), metres. */
  depth: number
  /** True when no real dimensions were supplied and a sensible per-category default was used. */
  estimated: boolean
}

/** A single product in the catalog. */
export interface FurnitureItem {
  /** Stable unique id (slug derived from the file path). */
  id: string
  /** Clean, human-friendly product name (auto-generated from the filename unless overridden). */
  name: string
  /** Canonical category. */
  category: CategoryId
  /** Web path to the product image, e.g. "/furniture/sofas/classic-beige.jpg". */
  image: string
  /** Optional separate thumbnail; falls back to `image` when absent. */
  thumbnail?: string
  /** Real-world dimensions (metres). */
  dimensions: Dimensions
  /** Material / colour / style tags (auto-derived from the filename). */
  tags: string[]
  /** Price, or null when unknown (UI shows a tasteful placeholder). */
  price: number | null
  /** ISO currency code for `price` (default "IQD"). */
  currency?: string
}

/** Display metadata for each category — labels, ordering and a minimalist line icon. */
export interface CategoryMeta {
  id: CategoryId
  label: string
  /** SVG path data (24x24 viewBox) for a thin line icon. */
  icon: string
}

/**
 * Category presentation. Order here = order in the catalog rail.
 * Icons are simple 24x24 line glyphs (stroke, no fill) to match the luxury aesthetic.
 */
export const CATEGORY_META: CategoryMeta[] = [
  { id: 'beds', label: 'Beds', icon: 'M3 18v-5a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5M3 14h18M3 18v2M21 18v2M7 10V8a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2' },
  { id: 'sofas', label: 'Sofas', icon: 'M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 13a2 2 0 0 1 2-2 2 2 0 0 1 2 2v3h12v-3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v5H2zM6 18v2M18 18v2' },
  { id: 'chairs', label: 'Chairs', icon: 'M6 10V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v5M6 10h8a2 2 0 0 1 2 2v2H6zM6 14v6M16 14v6M16 12V7' },
  { id: 'tables', label: 'Tables', icon: 'M3 9h18M4 9l1 11M20 9l-1 11M3 9l2-4h14l2 4' },
  { id: 'dining', label: 'Dining', icon: 'M3 10h18v2H3zM5 12v8M19 12v8M8 6v4M16 6v4M7 4h10' },
  { id: 'cabinets', label: 'Cabinets', icon: 'M5 3h14v18H5zM12 3v18M9 8h.01M15 8h.01' },
  { id: 'storage', label: 'Storage', icon: 'M4 3h16v18H4zM12 3v18M7 7h2M15 7h2M7 12h2M15 12h2' },
  { id: 'lighting', label: 'Lighting', icon: 'M9 18h6M10 21h4M8 11a4 4 0 1 1 8 0c0 1.7-1 2.5-1.5 3.3-.3.5-.5 1-.5 1.7h-4c0-.7-.2-1.2-.5-1.7C9 13.5 8 12.7 8 11z' },
  { id: 'rugs', label: 'Rugs', icon: 'M3 6h18v12H3zM6 6v12M18 6v12M3 9h3M18 9h3M3 15h3M18 15h3' },
  { id: 'decor', label: 'Decor', icon: 'M12 3c2 3 4 4.5 4 8a4 4 0 0 1-8 0c0-3.5 2-5 4-8zM9 21h6' },
  { id: 'other', label: 'Other', icon: 'M4 4h16v16H4zM4 12h16M12 4v16' },
]

export const CATEGORY_LABEL: Record<CategoryId, string> = Object.fromEntries(
  CATEGORY_META.map((c) => [c.id, c.label]),
) as Record<CategoryId, string>

# Al-Hasani Home Center — Room Planner

A premium, IKEA-style room planner (product catalog + realistic 3D room + drag/drop
arrangement) built with **Vite + TypeScript + Three.js**. It runs fully offline (no
external CDN) and uses **your own Home Center furniture photos** as the product library.

It is a **separate module** that lives alongside the existing Al-Hasna marketing site.
The marketing site (`index.html`, `style.css`, `script.js`, brand PNGs) is left
untouched except for a single added nav link → "Room Planner".

---

## Run it

```bash
npm install        # once
npm run dev        # dev server — open the printed URL, then go to /planner/
npm run build      # type-checks, regenerates the catalog, builds to /dist
npm run catalog    # regenerate the furniture catalog from /public/furniture
```

`npm run dev` opens the planner at **http://localhost:5173/planner/**.
The marketing homepage stays at **http://localhost:5173/**.

---

## Add your furniture (this is the product library)

1. Drop product photos into **`/public/furniture/`** — either in category sub-folders
   (`sofas/`, `beds/`, `chairs/`, `tables/`, `dining/`, `cabinets/`, `storage/`,
   `lighting/`, `rugs/`, `decor/`) or as flat files (category inferred from the filename).
2. Run **`npm run catalog`**. That's it — cards, names, categories and tags appear
   automatically. `.png` with a transparent background looks best in the 3D room.

Full guidance (naming tips + optional prices/sizes via `metadata.json`):
see **`/public/furniture/README.md`**.

---

## Where the catalog is defined

| Thing | Location |
|-------|----------|
| **Generated catalog (the manifest)** | `src/data/furnitureCatalog.ts` — *auto-generated, do not hand-edit* |
| Generator (filenames → catalog) | `scripts/generate-catalog.mjs` |
| Data model / categories / icons | `src/data/catalog-types.ts` |
| Add more furniture later | drop images in `public/furniture/` → `npm run catalog` |
| Optional overrides (name/price/size) | `public/furniture/metadata.json` |

---

## Files added (planner module)

```
package.json, vite.config.ts, tsconfig.json, .gitignore   # project config
planner/index.html                                         # planner page (layout shell)
src/main.ts                                                # bootstrap / wiring
src/styles/planner.css                                     # premium styling (brand palette)
src/data/catalog-types.ts                                  # types + category metadata
src/data/furnitureCatalog.ts                               # GENERATED manifest
src/engine/RoomScene.ts                                    # 3D room, lights, camera, drag, views
src/engine/FurnitureObject.ts                              # photo-billboard + contact shadow
src/engine/textures.ts                                     # procedural wood/plaster/shadow
src/engine/loaders.ts                                      # image load + bg-knockout + fallback
src/ui/catalog.ts                                          # left rail (search + filters + cards)
src/ui/inspector.ts                                        # right panel (rotate/scale/dup/delete)
scripts/generate-catalog.mjs                               # catalog generator
public/furniture/README.md                                 # where to drop photos
public/brand/*.png                                         # brand logos for the planner
```

**Existing file changed (1 line, additive):** `index.html` — added a "Room Planner"
link in the navbar. Nothing else in the marketing site was modified.

---

## How furniture is shown realistically

Real product photos are placed in the 3D room as **upright, correctly-scaled billboards
grounded by soft contact shadows** (not cubes). For catalog "cutout" shots on a white
background, an optional **Remove background** toggle knocks out the backdrop so the piece
sits naturally in the scene. A tasteful vector card is shown **only** if an image is
missing or fails to load — never a broken image.

---

## Deploy

`npm run build` outputs to `/dist`. Copy the **contents of `/dist`** into your web root
alongside the marketing site, so that `/planner/` and `/assets/` both exist. The navbar
link (`planner/`) then resolves to the built planner. Assets use relative paths, so it
also works from a sub-path.

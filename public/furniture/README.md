# Home Center furniture library  ← drop your product photos here

This folder is the **single source of truth** for the room planner's product catalog.
Everything in the catalog is built 1:1 from the images you place here — nothing is invented.

## How to add furniture

1. Copy your product images into this folder. Two layouts are supported (mix freely):

   **A. Category sub-folders (recommended — most reliable):**
   ```
   public/furniture/
     sofas/      classic-beige-3-seater.jpg
     beds/       lugano-upholstered-king.jpg
     storage/    corner-wardrobe-6-door.jpg
     cabinets/   dresser-with-mirror.jpg
     lighting/   walnut-tripod-floor-lamp.jpg
     ...
   ```
   Valid folder names: `beds, sofas, chairs, tables, dining, cabinets, storage, lighting, rugs, decor`.

   **B. Flat files (category is inferred from the filename):**
   ```
   public/furniture/
     sofa-classic-beige.jpg
     bed-lugano-king.jpg
     wardrobe-corner-6door.jpg
   ```

2. Regenerate the catalog:
   ```bash
   npm run catalog
   ```
   This rewrites `src/data/furnitureCatalog.ts`. The dev server hot-reloads automatically.

## Naming tips (better names & tags, zero config)

Filenames become product names and tags. The more descriptive, the better:

| Filename                              | Name                          | Category | Tags                        |
|---------------------------------------|-------------------------------|----------|-----------------------------|
| `sofa-classic-beige-fabric.jpg`       | Sofa Classic Beige Fabric     | sofas    | beige, fabric, sofas        |
| `walnut-tripod-floor-lamp.jpg`        | Walnut Tripod Floor Lamp      | lighting | walnut, lighting            |
| `corner-wardrobe-cream-6-door.jpg`    | Corner Wardrobe Cream 6 Door  | storage  | cream, storage              |

Supported image types: `.jpg .jpeg .png .webp .avif`.
Use `.png` with a transparent background for the cleanest look inside the 3D room.

## Optional: precise names, prices & sizes

Create `public/furniture/metadata.json` to override anything the auto-generator guesses.
Keys are either the path under `furniture/` or just the filename:

```json
{
  "defaults": { "currency": "IQD" },
  "items": {
    "sofas/classic-beige-3-seater.jpg": {
      "name": "Lugano 3-Seater Sofa",
      "price": 1450000,
      "dimensions": { "width": 2.15, "height": 0.85, "depth": 0.98 },
      "tags": ["beige", "fabric", "classic"],
      "category": "sofas"
    }
  }
}
```

`dimensions` are in **metres** and control real-world scale in the 3D room.
Anything you omit is auto-filled (sensible per-category defaults, flagged as estimated).

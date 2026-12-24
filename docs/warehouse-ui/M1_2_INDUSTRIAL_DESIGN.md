# HYDRA M1.2 — Industrial Design & Material System

## 1. Creative Direction
M1.2 elevates **HYDRA Magnetic Tape Echo (Model HT-300)** into a distinctive 1978 boutique studio instrument by **Warehouse Plugins**:
- Substantial dark-anodized outer chassis lip (`#222320`) enclosing a bolted warm industrial aluminum faceplate (`#E7E3D8`) with 4 structural corner screws.
- Flush full-width machined header fascia (`#DFD9CC`) and full-width engraved horizontal deck seam replacing floating web cards.
- Deep recessed dark mechanical transport chamber (`#191A18`), harmonized aluminum control plates (`#EBE7DC`), and recessed calibration sub-plate (`#D6D1C4`).
- Light-aware fluted black Bakelite rotary knobs with brushed-metal hero center caps (`TIME`, `FEEDBACK`, `MIX`), recessed switch wells, domed translucent LED lenses, and warm amber instrument windows.

## 2. Official Manufacturer Identity & Custom Wordmark (`ui/hydra/components/HydraBrandMark.ts`)
- **WAREHOUSE Official Logo (`drawOfficialWarehouseLogoVectors`):** Faithful portable vector polygon reconstruction of `host/web/assets/warehouse-logo.jpg` (condensed monolithic sharp-notched letters + signature red open perspective doorway `O`, with genuine open counters so it integrates natively onto the aluminum fascia with zero pasted-image box).
- **Reserved HYDRA Emblem Bay:** Dark recessed `38×38` machined badge depicting a continuous ferric-oxide tape ribbon rising into three stylized playback-head crests.
- **Custom Geometric HYDRA Wordmark:** Heavy architectural vector wordmark paired with `MAGNETIC TAPE ECHO` and a dark `MODEL HT-300 / 3-HEAD TAPE UNIT` technical plaque.
- **Offline Typography:** Removed remote Google Fonts `@import` from `host/web/warehouse/warehouse.css`.

## 3. Lighting Model & Reusable Kit
- Single coherent soft upper-left studio light across all materials (aluminum, steel, Bakelite, rubber, ferric oxide, translucent amber glass); lighting never rotates with reels or knobs.
- Reusable Warehouse UI Kit promotions in `ui/warehouse/`: `drawChassisFrame`, `drawHeaderFascia`, `drawMountingScrew`, `drawMetalBezel`, `drawEngravedDivider`, upgraded `drawRotaryKnob` (with local active-drag micro-window), `drawToggleButton`, `drawPushButton`, `drawSegmentedOption`, `drawLEDIndicator`, `drawNumericDisplay`, and `drawPresetHeader`.

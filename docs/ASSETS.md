# Touchline Football Manager — Assets & Audio Documentation

All visual and audio assets shipped in this project are **100% original/parody** and contain **zero real club crests, kits, sponsors, competition logos, or player likenesses**.

---

## 1. Procedural Vector Asset Suite (`src/components/assets/ProceduralAssets.tsx`)

Instead of shipping megabytes of static raster images that would break when modders add clubs or players in the Database Editor, Touchline uses deterministic procedural SVG generators seeded by stable entity IDs (`hashString(id)`) and club color palettes.

| Asset Component | Inputs | Description | Bundle Footprint |
|---|---|---|---|
| `ClubCrest` | `clubId`, `shortName`, `primary`, `secondary`, `reputation` | 6 heraldic shield silhouettes × 8 geometric patterns (stripes, hoops, sash, halves, quarters, chevron, cross, trim) with high-contrast monogram and elite reputation star. Scales to all 198+ clubs and custom modded clubs. | ~3.5 KB (shared JS) |
| `ClubKit` | `clubId`, `primary`, `secondary`, `variant`, `number` | Home & Away jersey SVG renderer with collar, cuffs, matching club pattern, and optional squad number. | ~1.5 KB (shared JS) |
| `PlayerAvatar` | `playerId`, `primary`, `secondary` | Stylized editorial broadcast portraits derived deterministically from `playerId` with club jersey collar and varied neutral palettes (non-real likenesses). | ~1.5 KB (shared JS) |
| `StadiumBackdrop` | `stadiumName`, `capacity`, `primary`, `weather` | Floodlit multi-tier stadium silhouette adapting to capacity (`<25k`, `25k–50k`, `50k+`), club fascia color, and matchday weather (`clear`, `overcast`, `rain`, `snow`, `windy`). | ~1.8 KB (shared JS) |
| `TrophyGraphic` | `kind` (`league`, `domestic_cup`, `continental`) | Original metallic vector trophies for League Titles, Domestic National Cups, and the Continental Champions Trophy. | ~1.2 KB (shared JS) |
| `NewsIllustration` | `category` (`match`, `transfer`, `board`, `finance`, `youth`, `general`) | Category-specific editorial SVG thumbnails for the Manager Hub inbox and news archive. | ~1.5 KB (shared JS) |
| `Icons` (`src/components/ui/Icons.tsx`) | `size`, `className` | Bespoke geometric inline SVG icon library replacing all emoji icons across navigation, HUD, and modals. | ~2.8 KB (shared JS) |

**Total new asset size:** ~14 KB of tree-shakeable TypeScript/SVG code (**0.14% of the 10 MB budget**), infinitely crisp at any DPI, instant load with zero extra HTTP requests.

---

## 2. Optional Procedural Web Audio (`src/ui/sound.ts`)

Matchday audio is synthesized on demand using the browser's Web Audio API with **zero binary MP3/WAV files**:
- **Default state:** Strictly **OFF (muted)** by default, persisted in `localStorage` (`fm-sound-enabled-v1`).
- **Controls:** One-tap `SFX: ON/OFF` toggle in the global top bar and Matchday broadcast scorebug.
- **Effects:**
  - `whistle` / `fulltime_whistle`: modulated dual-oscillator referee pea-whistle (kick-off, half-time, full-time).
  - `goal`: bandpass-filtered crowd noise swell on goals.
  - `woodwork`: metallic triangle-wave post/bar clang.
  - `card`: crisp disciplinary tone on yellow/red cards.
  - `click`: subtle UI acknowledgement.

---

## 3. Matchday Drawing (`src/components/match/`)

- `Pitch2D.tsx`: canvas pitch with gliding players, camera, crowd, weather, and a penalty layout. Uses each club's own colours, so clubs made in the Database Editor work without extra art.
- `EventBanner.tsx`, `CelebrationOverlay.tsx`: short CSS animations (`.goal-moment`, `.celebrate-in`, `.confetti` in `globals.css`). All can be dismissed with a tap and are still under `prefers-reduced-motion`.

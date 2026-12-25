# Touchline Football Manager — Visual & Audio Assets

All visual and audio assets shipped in Touchline are **100% original / fictional parody assets**. Zero real club crests, kit brands, real player likenesses, or copyrighted logos are used.

---

## 1. Modular Semi-3D WebP Asset Pack (`public/art/` & `mobile/assets/art/`)

Generated in one consistent **stylized semi-3D AAA mobile football game** art style (studio rim lighting in cool blue & warm gold over `#0B1528` deep navy studio backdrops), resized and encoded as WebP at exact display resolution.

**Total new raster footprint:** **290.8 KB (0.28 MB)** per app (50× under the 15 MB budget).

### File Manifest & Sizes

| Asset | Dimensions | WebP Size | Role |
|---|---:|---:|---|
| `backdrops/stadium_night.webp` | 1280×720 | 94.9 KB | Floodlit night arena backdrop (Start, Hub, Breaking News, Line-up Reveal) |
| `backdrops/stadium_tunnel.webp` | 1280×720 | 74.5 KB | Players' tunnel backdrop (Pre-match, Matchday, Club views) |
| `news/news_trophy.webp` | 800×450 | 35.4 KB | Championship trophy editorial art for Newspapers & Breaking News |
| `news/news_transfer.webp` | 800×450 | 30.7 KB | Transfer desk & contract editorial art for Newspapers |
| `managers/manager_01.webp` | 256×256 | 4.3 KB | Modular fictional manager portrait 1 (navy suit) |
| `managers/manager_02.webp` | 256×256 | 4.6 KB | Modular fictional manager portrait 2 (navy blazer) |
| `managers/manager_03.webp` | 256×256 | 4.7 KB | Modular fictional manager portrait 3 (veteran training zip) |
| `managers/manager_04.webp` | 256×256 | 4.4 KB | Modular fictional manager portrait 4 (tactical glasses & headset) |
| `players/player_01.webp` – `player_08.webp` | 256×256 | 4.1–5.2 KB each | Modular fictional player heads/busts in neutral white/grey jersey collars, composited deterministically from `hashString(playerId)` with a live SVG club-tinted jersey & trim overlay |

### Deterministic Modular Composition (6,495+ Players)
- Rather than shipping thousands of player images, `PlayerBust` (`src/components/assets/ModularArt.tsx` on Web, `mobile/src/components/ModularArt.tsx` on Mobile) selects a portrait deterministically via `hashString("p_art:" + playerId) % 8` and composites an SVG jersey shoulder/collar layer tinted with `club.colors.primary` and `club.colors.secondary` plus optional shirt number plate.
- Every player always keeps the exact same face across all screens, adapts immediately when transferred to a new club, and works for newly promoted youth players or Database Editor additions.

### Lazy Loading & Caching
- **Mobile (`expo-image`):** All WebP assets use `cachePolicy="memory-disk"` with `transition={120..180}` over an instant `#0B1528` placeholder. No button or screen waits for image decode.
- **Web (`next/image`):** All WebP assets use native lazy-loading (`loading="lazy"`) with fixed aspect/dimensions and `#0B1528` placeholders; only above-the-fold hero images opt into `priority`.

---

## 2. Generation Prompts & License Record

- **Generator:** Built-in AI image generation model (original synthetic outputs created specifically for Touchline on 2026-12-25).
- **License:** Project-owned original generated game art (no third-party stock, likeness, or trademarked IP).
- **Prompts used:**
  1. `stadium_night.webp`: *"Dramatic stylized semi-3D mobile football game background of a packed modern European football stadium at night, glowing bright stadium floodlights piercing deep navy-blue evening sky, lush emerald striped pitch, atmospheric golden and electric blue crowd bokeh lights, high contrast, energetic AAA mobile sports game art style, clean composition with darker upper sky for UI readability, no text, no logos, no watermarks"*
  2. `stadium_tunnel.webp`: *"Stylized semi-3D mobile football game background looking out from a dramatic dark navy stadium players tunnel toward a sunlit glowing emerald football pitch and packed cheering stands, volumetric stadium light rays, bold energetic AAA sports game art style, rich navy shadows and crisp highlights, no text, no logos, no watermarks"*
  3. `news_trophy.webp`: *"Stylized semi-3D mobile football game editorial illustration of a gleaming silver and gold football championship cup trophy resting on a dark navy pedestal under dramatic stadium floodlights and falling gold confetti, bold sports broadcast illustration style, vivid highlights, no text, no logos, no real brands"*
  4. `news_transfer.webp`: *"Stylized semi-3D mobile football game editorial illustration of a shiny modern football resting next to a fountain pen and official signing contract folder on a sleek dark navy press conference desk under glowing yellow and blue stadium spotlights, energetic AAA sports game art style, no text, no logos, no real brands"*
  5. `managers/manager_01..04.webp`: *"Stylized semi-3D mobile football game character bust portrait of a [varied fictional manager archetype], studio rim lighting in cool blue and warm gold, solid deep navy background #0B1528, clean modern 3D stylized sports game art, centered shoulders-up bust, no text, no logos"*
  6. `players/player_01..04.webp` (plus studio-graded mirrored variants `05..08.webp` encoded via Pillow 13.0): *"Stylized semi-3D mobile football game character bust portrait of a [varied fictional footballer], wearing a plain clean white football jersey collar with neutral grey shoulders, studio rim lighting in cool blue and warm gold, solid deep navy background #0B1528, clean modern 3D stylized sports game art, centered shoulders-up bust, no text, no badges, no logos"*

---

## 3. Procedural Vector & Audio Suite

- **SVG Crests, Kits, Trophies & Icons:** `ClubCrest`, `ClubKit`, `TrophyGraphic` (`src/components/assets/ProceduralAssets.tsx` & `mobile/src/components/ProceduralAssets.tsx`) and bespoke inline SVG icons (`src/components/ui/Icons.tsx`).
- **Procedural Web Audio (`src/ui/sound.ts`):** Muted by default, zero binary audio files.

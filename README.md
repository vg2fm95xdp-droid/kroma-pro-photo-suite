# Kroma Pro — Mobile Photography Suite (PWA)

**Kroma Pro** is a complete, mobile-first photography editing suite engineered specifically for **iPhone** (installable directly from Safari via **Add to Home Screen** with zero Mac or Xcode required) and desktop browsers. All image processing runs 100% client-side with non-destructive edit recipes and instant privacy.

![Kroma Pro Icon](./public/icons/icon-192.png)

## Core Features

1. **Professional RAW-Style Develop (`Develop`)**
   - Exposure (EV), Contrast, Highlights, Shadows, Whites, Blacks
   - Interactive monotone-cubic **Tone Curve Editor** (`RGB`, `Red`, `Green`, `Blue`) with presets (`Film S`, `Matte Lift`, `High Key`, `Moody Low`, `Hard Punch`)
   - Vibrance (skin-tone protected), Saturation, and **8-Channel Selective HSL Mixer**
   - Clarity (midtone local contrast), Unsharp-Mask Sharpen, Dehaze, Edge-Aware Noise Reduction, Optical Bloom/Halation, and Vignette
   - **Auto-Enhance** powered by percentile luminance & gray-world calibration
   - Aspect Ratio Crop (`1:1`, `4:5`, `3:4`, `9:16`, `16:9`, `3:2`, `2.39:1`), Straighten with auto-zoom corner protection, Rotate 90°, Flip H/V
   - **Studio Print Frames** (`Gallery White`, `Obsidian`, `Archival Cream`, `Instant Frame`, `EXIF Print Strip`) and custom **Photographer Watermark Stamp**

2. **24+ Curated Filters & Custom Presets (`Filters`)**
   - **Film**: Portra 400, Gold 200, CineStill 800T, Velvia 50, Ektachrome, Instant 600
   - **Cinema**: Teal & Orange, Noir 35mm, Tokyo Neon, Nordic Mist, Desert Amber, Emerald Mood
   - **Editorial**: Golden Hour, Soft Studio, Porcelain, Editorial Matte, Warm Cashmere, Crisp Daylight
   - **B&W**: Ilford HP5, Tri-X 400, Silver Gelatin, Selenium Tone, Cyanotype, Infrared B&W
   - Live miniature preview thumbnails rendered from your active photo, adjustable **Filter Strength**, Favorites ⭐, and persistent **My Presets** saved locally

3. **Light Room, Temperature & Procedural Textures (`Light Room`)**
   - Calibrated blackbody **Kelvin Temperature** (`2000K–10000K`) & **Green/Magenta Tint** slider
   - Interactive **White Balance Eyedropper** — tap any gray/white area on the photo to calibrate
   - **Directional Studio Relight** (`Golden Rim`, `Studio Key`, `Duotone Glow`, `Window Beam`, `Spotlight`) with a touch-drag light origin pad and warmth slider
   - **3-Way Split Toning** (`Highlights`, `Midtones`, `Shadows` with zone balance)
   - **Optical Light Leaks** (`Prism Amber`, `Crimson Edge`, `Sunburst`, `Rainbow Flare`, `Anamorphic`)
   - **Procedural Analog Textures**: Film Grain (Amount + Size), Dust & Micro-Scratches, plus `Cotton Paper`, `Woven Canvas`, `Newsprint`, `Soft Bokeh`, and `Edge Frost` with blend modes (`Overlay`, `Soft Light`, `Screen`, `Multiply`)

4. **Art Studio — Pencil Sketch & Anime Transformation (`Art Studio`)**
   - **Graphite Pencil** (color-dodge + diagonal cross-hatching + paper tooth)
   - **Charcoal** (heavy dark strokes + rough cotton grain)
   - **Color Pencil** (pencil luminance + boosted chromatic strokes)
   - **Anime Cel** (edge-preserving smoothing + quantized shading levels + Sobel dark ink outlines)
   - **Manga Tone** (halftone screentone dot matrix on archival paper)
   - **Comic Pop** (posterized cel colors + halftone shadow dots + bold ink)
   - **Watercolor** (soft pigment smoothing + wet-edge pooling + cold-press grain)
   - One-tap **Animate Photo → Pencil / Anime GIF** bridge into GIF Studio

5. **Animated GIF Studio (`GIF Studio`)**
   - Real client-side **GIF89a** encoding powered by `gifenc`
   - **7 Single-Photo Motion FX**: `Pencil Reveal`, `Anime Morph`, `Ken Burns Zoom`, `Cinematic Pan`, `Sketch Boil`, `8mm Flicker`, `Neon Pulse`
   - **Multi-Photo Sequence Builder**: reorder, duplicate, or remove frames from your filmstrip
   - FPS, frame count, width, color palette depth (`64/128/256`), and **Boomerang Loop**
   - Live animated preview with dimensions, frame count, byte size, Save, iOS Share, and Email GIF actions

6. **Native iPhone Email & Export Studio**
   - **Send via Email** tab with `To` / `CC` / `Subject` / `Message`, quick photographer templates, recent recipients history, and optional camera/color specs footer
   - **Attach & Share to Mail / Gmail (iOS)** via Web Share API (opens native iOS Share Sheet with the edited image or GIF attached)
   - **Apple Mail Draft** (`mailto:`) and **Gmail Compose** shortcuts
   - Export as **JPEG**, **PNG Lossless**, **WebP**, or **Animated GIF** with quality slider, resolution selector (`1080px` / `2048px` / `4096px`), Clipboard Copy, and **Strip GPS & Metadata** privacy toggle

7. **Bonus Pro Photographer Tools**
   - **Live RGB + Luminance Histogram** with Shadow/Highlight clipping warnings
   - **Before / After Split Wipe** & press-and-hold **Peek Original**
   - **40-Step Undo / Redo** & **Copy / Paste Recipe** across filmstrip photos
   - **Pro Camera Capture** (`getUserMedia` rear/front switch, rule-of-thirds grid, 3s/10s timer, plus iPhone system camera fallback)
   - **Binary JPEG EXIF Parser** inspecting camera model, lens, shutter, aperture, ISO, focal length, date, and GPS flag

## Install on iPhone (Safari PWA)

1. Open the hosted Kroma Pro URL in **Safari** on iPhone.
2. Tap the **Share** button in Safari.
3. Choose **Add to Home Screen**.
4. Open **Kroma Pro** from your Home Screen for full-screen darkroom editing, offline access, and direct Mail/Gmail sharing.

## Local Development & Verification

```bash
# Install dependencies (Bun or npm)
bun install

# Start Vite dev server
bun run dev

# Run unit tests (color math, pixel pipeline, GIF89a encoder, EXIF parser)
bun run test

# Type-check and build production bundle
bun run build

# Serve production bundle (Express on PORT=8080)
npm start
```

## Architecture

```
src/
├── types/studio.ts            # Domain models & recipe schema
├── data/presets.ts            # 24 curated filters, Kelvin/Curve/Email presets & samples
├── engine/
│   ├── colorMath.ts           # Blackbody Kelvin gains, monotone cubic curves, HSL, auto-enhance
│   ├── imagePipeline.ts       # Non-destructive pixel engine, Art shaders, textures, frames & histogram
│   ├── gifEngine.ts           # GIF89a encoder + 7 kinetic single-photo Motion FX
│   ├── exifParser.ts          # Binary JPEG APP1 EXIF metadata reader
│   ├── emailShare.ts          # iOS Share Sheet, mailto, Gmail compose, clipboard & download
│   └── __tests__/engine.test.ts
├── hooks/useStudioState.ts    # Filmstrip, undo/redo, localStorage presets/favorites/recipients
├── styles/                    # Handcrafted darkroom Vanilla CSS (tokens, layout, components)
└── components/                # TopBar, CanvasViewport, Develop, Filters, LightRoom, Art, GIF, Dialogs
```

## License

MIT

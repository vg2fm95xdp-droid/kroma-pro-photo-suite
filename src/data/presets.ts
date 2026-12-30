import type {
  CurvePoint,
  EditRecipe,
  FilterPreset,
  HSLSettings,
  PhotoAsset,
} from '../types/studio';

export const DEFAULT_CURVE: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 255, y: 255 },
];

export const DEFAULT_HSL: HSLSettings = {
  red: { h: 0, s: 0, l: 0 },
  orange: { h: 0, s: 0, l: 0 },
  yellow: { h: 0, s: 0, l: 0 },
  green: { h: 0, s: 0, l: 0 },
  aqua: { h: 0, s: 0, l: 0 },
  blue: { h: 0, s: 0, l: 0 },
  purple: { h: 0, s: 0, l: 0 },
  magenta: { h: 0, s: 0, l: 0 },
};

export function createDefaultRecipe(): EditRecipe {
  return {
    develop: {
      exposure: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      whites: 0,
      blacks: 0,
      vibrance: 0,
      saturation: 0,
      clarity: 0,
      sharpen: 0,
      dehaze: 0,
      denoise: 0,
      vignette: 0,
      bloom: 0,
    },
    curves: {
      rgb: DEFAULT_CURVE.map((p) => ({ ...p })),
      r: DEFAULT_CURVE.map((p) => ({ ...p })),
      g: DEFAULT_CURVE.map((p) => ({ ...p })),
      b: DEFAULT_CURVE.map((p) => ({ ...p })),
    },
    hsl: {
      red: { ...DEFAULT_HSL.red },
      orange: { ...DEFAULT_HSL.orange },
      yellow: { ...DEFAULT_HSL.yellow },
      green: { ...DEFAULT_HSL.green },
      aqua: { ...DEFAULT_HSL.aqua },
      blue: { ...DEFAULT_HSL.blue },
      purple: { ...DEFAULT_HSL.purple },
      magenta: { ...DEFAULT_HSL.magenta },
    },
    filter: {
      id: 'none',
      intensity: 100,
    },
    lightRoom: {
      kelvin: 5500,
      tint: 0,
      relightPreset: 'none',
      relightIntensity: 0,
      relightWarmth: 25,
      relightX: 0.72,
      relightY: 0.28,
      splitHighlightsHue: 42,
      splitHighlightsSat: 0,
      splitMidtonesHue: 28,
      splitMidtonesSat: 0,
      splitShadowsHue: 215,
      splitShadowsSat: 0,
      splitBalance: 0,
      lightLeakPreset: 'none',
      lightLeakIntensity: 0,
    },
    textures: {
      grainAmount: 0,
      grainSize: 1.4,
      dustAmount: 0,
      surfacePreset: 'none',
      surfaceOpacity: 0,
      surfaceBlend: 'overlay',
    },
    art: {
      mode: 'none',
      intensity: 100,
      strokeDetail: 52,
      inkOutline: 55,
      colorWash: 20,
      colorLevels: 5,
      paperGrain: 35,
    },
    crop: {
      aspect: 'original',
      straighten: 0,
      rotate90: 0,
      flipH: false,
      flipV: false,
      frameStyle: 'none',
      frameWidth: 40,
    },
    watermark: {
      enabled: false,
      text: '© Kroma Studio',
      position: 'bottom-right',
      opacity: 68,
      size: 20,
    },
  };
}

export function cloneRecipe(recipe: EditRecipe): EditRecipe {
  return {
    develop: { ...recipe.develop },
    curves: {
      rgb: recipe.curves.rgb.map((p) => ({ ...p })),
      r: recipe.curves.r.map((p) => ({ ...p })),
      g: recipe.curves.g.map((p) => ({ ...p })),
      b: recipe.curves.b.map((p) => ({ ...p })),
    },
    hsl: {
      red: { ...recipe.hsl.red },
      orange: { ...recipe.hsl.orange },
      yellow: { ...recipe.hsl.yellow },
      green: { ...recipe.hsl.green },
      aqua: { ...recipe.hsl.aqua },
      blue: { ...recipe.hsl.blue },
      purple: { ...recipe.hsl.purple },
      magenta: { ...recipe.hsl.magenta },
    },
    filter: { ...recipe.filter },
    lightRoom: { ...recipe.lightRoom },
    textures: { ...recipe.textures },
    art: { ...recipe.art },
    crop: { ...recipe.crop },
    watermark: { ...recipe.watermark },
  };
}

export const FILTER_PRESETS: FilterPreset[] = [
  // Film (6)
  {
    id: 'portra-400',
    name: 'Portra 400',
    category: 'Film',
    description: 'Creamy skin tones, gentle contrast, lifted golden shadows',
    recipe: {
      develop: { exposure: 0.15, contrast: -10, highlights: -18, shadows: 20, blacks: 12, vibrance: 10, saturation: -4 },
      lightRoom: { kelvin: 5850, tint: 4, splitHighlightsHue: 40, splitHighlightsSat: 10, splitShadowsHue: 195, splitShadowsSat: 5 },
      textures: { grainAmount: 14, grainSize: 1.2 },
    },
  },
  {
    id: 'kodak-gold',
    name: 'Gold 200',
    category: 'Film',
    description: 'Warm nostalgic afternoon amber and saturated earth tones',
    recipe: {
      develop: { exposure: 0.1, contrast: 14, highlights: -12, shadows: 14, whites: 10, vibrance: 18, saturation: 6 },
      lightRoom: { kelvin: 6350, tint: 6, splitHighlightsHue: 42, splitHighlightsSat: 18, splitShadowsHue: 28, splitShadowsSat: 8 },
      textures: { grainAmount: 18, grainSize: 1.3 },
    },
  },
  {
    id: 'cinestill-800t',
    name: 'CineStill 800T',
    category: 'Film',
    description: 'Tungsten cinema stock with cool shadows and warm halation',
    recipe: {
      develop: { contrast: 18, highlights: -10, shadows: 8, whites: 12, blacks: -12, vibrance: 16, bloom: 32 },
      lightRoom: { kelvin: 4400, tint: 10, splitHighlightsHue: 18, splitHighlightsSat: 18, splitShadowsHue: 196, splitShadowsSat: 24, lightLeakPreset: 'crimson-edge', lightLeakIntensity: 24 },
      textures: { grainAmount: 22, grainSize: 1.4 },
    },
  },
  {
    id: 'fuji-velvia',
    name: 'Velvia 50',
    category: 'Film',
    description: 'Rich slide film saturation with deep emerald and vivid skies',
    recipe: {
      develop: { contrast: 28, highlights: -12, shadows: -10, whites: 14, blacks: -14, vibrance: 32, saturation: 18, clarity: 14 },
      hsl: { green: { h: -6, s: 24, l: -8 }, blue: { h: -4, s: 26, l: -12 }, red: { h: 0, s: 18, l: -4 } },
      textures: { grainAmount: 8, grainSize: 1.1 },
    },
  },
  {
    id: 'ektachrome',
    name: 'Ektachrome',
    category: 'Film',
    description: 'Crisp cool blues and archival editorial reversal contrast',
    recipe: {
      develop: { exposure: 0.05, contrast: 22, highlights: -16, shadows: 6, clarity: 16, vibrance: 14, saturation: -4 },
      lightRoom: { kelvin: 5000, tint: -5, splitHighlightsHue: 205, splitHighlightsSat: 10, splitShadowsHue: 215, splitShadowsSat: 14 },
      textures: { grainAmount: 12, grainSize: 1.2 },
    },
  },
  {
    id: 'polaroid-600',
    name: 'Instant 600',
    category: 'Film',
    description: 'Faded matte blacks, pastel highlights, dreamy instant glow',
    recipe: {
      develop: { exposure: 0.12, contrast: -14, highlights: -22, shadows: 24, blacks: 28, saturation: -14, bloom: 18, vignette: 24 },
      curves: {
        rgb: [
          { x: 0, y: 24 },
          { x: 64, y: 74 },
          { x: 192, y: 194 },
          { x: 255, y: 242 },
        ],
      },
      lightRoom: { kelvin: 5900, tint: -6, splitShadowsHue: 175, splitShadowsSat: 12, splitHighlightsHue: 44, splitHighlightsSat: 14 },
      textures: { grainAmount: 24, grainSize: 1.6 },
    },
  },

  // Cinema (6)
  {
    id: 'teal-orange',
    name: 'Teal & Orange',
    category: 'Cinema',
    description: 'Blockbuster complementary split-tone separation and punch',
    recipe: {
      develop: { contrast: 22, highlights: -14, shadows: 12, blacks: -10, clarity: 16, dehaze: 12, vibrance: 16, vignette: 22 },
      lightRoom: { kelvin: 5650, splitHighlightsHue: 32, splitHighlightsSat: 28, splitShadowsHue: 192, splitShadowsSat: 32, splitBalance: -10 },
      hsl: { orange: { h: -4, s: 20, l: 4 }, blue: { h: -16, s: 22, l: -8 }, aqua: { h: -8, s: 24, l: -4 } },
    },
  },
  {
    id: 'noir-35mm',
    name: 'Noir 35mm',
    category: 'Cinema',
    description: 'High-contrast moody silver cinema with deep shadowed corners',
    recipe: {
      develop: { contrast: 42, highlights: 12, shadows: -24, whites: 18, blacks: -26, saturation: -100, clarity: 28, vignette: 46 },
      textures: { grainAmount: 30, grainSize: 1.6 },
    },
  },
  {
    id: 'tokyo-neon',
    name: 'Tokyo Neon',
    category: 'Cinema',
    description: 'Electric magenta-cyan night grade with glowing specular halation',
    recipe: {
      develop: { exposure: -0.08, contrast: 24, shadows: 16, blacks: -14, vibrance: 30, saturation: 12, bloom: 38, vignette: 26 },
      lightRoom: { kelvin: 4550, tint: 24, splitHighlightsHue: 322, splitHighlightsSat: 22, splitShadowsHue: 195, splitShadowsSat: 34 },
      hsl: { magenta: { h: -6, s: 32, l: 6 }, purple: { h: 10, s: 28, l: 4 }, aqua: { h: 0, s: 30, l: 8 } },
    },
  },
  {
    id: 'nordic-mist',
    name: 'Nordic Mist',
    category: 'Cinema',
    description: 'Cool slate blues, hushed saturation, airy architectural clarity',
    recipe: {
      develop: { exposure: 0.08, contrast: -6, highlights: -24, shadows: 22, blacks: 10, saturation: -28, clarity: 10, dehaze: -8 },
      lightRoom: { kelvin: 4700, tint: -8, splitShadowsHue: 210, splitShadowsSat: 16, splitHighlightsHue: 200, splitHighlightsSat: 8 },
    },
  },
  {
    id: 'desert-amber',
    name: 'Desert Amber',
    category: 'Cinema',
    description: 'Sun-baked ochre atmosphere with lifted copper midtones',
    recipe: {
      develop: { contrast: 18, highlights: -16, shadows: 18, blacks: 4, saturation: -8, vibrance: 14, dehaze: 16, vignette: 18 },
      lightRoom: { kelvin: 7000, tint: 8, splitHighlightsHue: 38, splitHighlightsSat: 26, splitMidtonesHue: 28, splitMidtonesSat: 16, splitShadowsHue: 24, splitShadowsSat: 12 },
    },
  },
  {
    id: 'emerald-mood',
    name: 'Emerald Mood',
    category: 'Cinema',
    description: 'Forest shadow depth with moody olive-emerald cinema midtones',
    recipe: {
      develop: { exposure: -0.1, contrast: 20, highlights: -18, shadows: 10, blacks: -8, saturation: -14, clarity: 18, vignette: 28 },
      lightRoom: { kelvin: 5200, tint: -16, splitShadowsHue: 158, splitShadowsSat: 22, splitHighlightsHue: 42, splitHighlightsSat: 10 },
      hsl: { green: { h: 12, s: 12, l: -16 }, yellow: { h: 14, s: -22, l: -6 } },
    },
  },

  // Editorial (6)
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    category: 'Editorial',
    description: 'Soft sunset wrap with luminous amber warmth and clean skin',
    recipe: {
      develop: { exposure: 0.16, contrast: 6, highlights: -20, shadows: 24, vibrance: 20, bloom: 20 },
      lightRoom: { kelvin: 6850, tint: 8, relightPreset: 'golden-rim', relightIntensity: 32, relightWarmth: 65, relightX: 0.85, relightY: 0.2 },
    },
  },
  {
    id: 'soft-studio',
    name: 'Soft Studio',
    category: 'Editorial',
    description: 'Balanced beauty fill light, crisp micro-detail, smooth roll-off',
    recipe: {
      develop: { exposure: 0.12, contrast: 8, highlights: -22, shadows: 26, whites: 8, blacks: 6, clarity: -6, sharpen: 18, vibrance: 10 },
      lightRoom: { kelvin: 5450, tint: 2 },
    },
  },
  {
    id: 'porcelain',
    name: 'Porcelain',
    category: 'Editorial',
    description: 'Clean fashion luminosity with muted reds and cool neutral air',
    recipe: {
      develop: { exposure: 0.24, contrast: -8, highlights: -14, shadows: 28, whites: 10, blacks: 10, saturation: -20, vibrance: 8 },
      lightRoom: { kelvin: 5050, tint: 4, splitHighlightsHue: 220, splitHighlightsSat: 6 },
      hsl: { orange: { h: 4, s: -18, l: 10 }, red: { h: 6, s: -22, l: 6 } },
    },
  },
  {
    id: 'editorial-matte',
    name: 'Editorial Matte',
    category: 'Editorial',
    description: 'Magazine print toe curve with restrained tones and tactile grain',
    recipe: {
      develop: { contrast: 4, highlights: -20, shadows: 18, blacks: 22, saturation: -18, clarity: 10 },
      curves: {
        rgb: [
          { x: 0, y: 20 },
          { x: 68, y: 66 },
          { x: 188, y: 198 },
          { x: 255, y: 244 },
        ],
      },
      textures: { grainAmount: 14, grainSize: 1.3 },
    },
  },
  {
    id: 'warm-cashmere',
    name: 'Warm Cashmere',
    category: 'Editorial',
    description: 'Luxe beige-terracotta palette tailored for lifestyle & fashion',
    recipe: {
      develop: { exposure: 0.08, contrast: 4, highlights: -16, shadows: 20, blacks: 12, saturation: -12, vibrance: 8 },
      lightRoom: { kelvin: 6200, tint: 6, splitMidtonesHue: 30, splitMidtonesSat: 14, splitShadowsHue: 25, splitShadowsSat: 10 },
      hsl: { blue: { h: 0, s: -42, l: 0 }, green: { h: -18, s: -38, l: -8 } },
    },
  },
  {
    id: 'crisp-daylight',
    name: 'Crisp Daylight',
    category: 'Editorial',
    description: 'True-to-life optical punch, lifted clarity, balanced highlights',
    recipe: {
      develop: { exposure: 0.08, contrast: 18, highlights: -24, shadows: 20, whites: 12, blacks: -8, clarity: 22, dehaze: 14, sharpen: 24, vibrance: 14 },
      lightRoom: { kelvin: 5500, tint: 0 },
    },
  },

  // B&W (6)
  {
    id: 'ilford-hp5',
    name: 'Ilford HP5',
    category: 'B&W',
    description: 'Classic flexible 400-speed monochrome with rich midtone grain',
    recipe: {
      develop: { contrast: 18, highlights: -12, shadows: 18, whites: 10, blacks: 4, saturation: -100, clarity: 16 },
      textures: { grainAmount: 24, grainSize: 1.5 },
    },
  },
  {
    id: 'trix-400',
    name: 'Tri-X 400',
    category: 'B&W',
    description: 'Bold photojournalist contrast with gritty blacks and crisp edge',
    recipe: {
      develop: { contrast: 38, highlights: 6, shadows: -12, whites: 18, blacks: -22, saturation: -100, clarity: 32, sharpen: 22 },
      textures: { grainAmount: 34, grainSize: 1.6 },
    },
  },
  {
    id: 'silver-gelatin',
    name: 'Silver Gelatin',
    category: 'B&W',
    description: 'Gallery darkroom print curve with luminous pearl highlights',
    recipe: {
      develop: { exposure: 0.06, contrast: 28, highlights: -18, shadows: 10, whites: 16, blacks: -16, saturation: -100, clarity: 20, vignette: 18 },
      curves: {
        rgb: [
          { x: 0, y: 6 },
          { x: 64, y: 50 },
          { x: 192, y: 208 },
          { x: 255, y: 250 },
        ],
      },
    },
  },
  {
    id: 'selenium-tone',
    name: 'Selenium Tone',
    category: 'B&W',
    description: 'Archival fiber print with subtle cool plum-slate shadows',
    recipe: {
      develop: { contrast: 26, highlights: -12, shadows: 8, blacks: -10, saturation: -100, clarity: 16, vignette: 14 },
      lightRoom: { splitShadowsHue: 258, splitShadowsSat: 16, splitHighlightsHue: 45, splitHighlightsSat: 8 },
    },
  },
  {
    id: 'cyanotype',
    name: 'Cyanotype',
    category: 'B&W',
    description: 'Historic Prussian-blue contact print process on cotton rag',
    recipe: {
      develop: { contrast: 22, highlights: -10, shadows: 12, saturation: -100, clarity: 14 },
      lightRoom: { splitShadowsHue: 212, splitShadowsSat: 68, splitMidtonesHue: 206, splitMidtonesSat: 54, splitHighlightsHue: 198, splitHighlightsSat: 16 },
      textures: { surfacePreset: 'cotton-paper', surfaceOpacity: 28, surfaceBlend: 'multiply' },
    },
  },
  {
    id: 'infrared-bw',
    name: 'Infrared B&W',
    category: 'B&W',
    description: 'Surreal glowing skies, crisp architectural blacks, stark mood',
    recipe: {
      develop: { contrast: 44, highlights: 16, shadows: -26, whites: 24, blacks: -28, saturation: -100, dehaze: 26, bloom: 26, vignette: 24 },
      textures: { grainAmount: 16, grainSize: 1.3 },
    },
  },
];

export const KELVIN_PRESETS = [
  { label: 'Tungsten', kelvin: 3200, tint: 4 },
  { label: 'Blue Hour', kelvin: 3800, tint: -2 },
  { label: 'Fluorescent', kelvin: 4200, tint: 10 },
  { label: 'Daylight', kelvin: 5500, tint: 0 },
  { label: 'Cloudy', kelvin: 6500, tint: 4 },
  { label: 'Golden', kelvin: 7400, tint: 6 },
];

export const CURVE_PRESETS: Array<{ label: string; points: CurvePoint[] }> = [
  { label: 'Linear', points: [{ x: 0, y: 0 }, { x: 255, y: 255 }] },
  { label: 'Film S', points: [{ x: 0, y: 0 }, { x: 64, y: 48 }, { x: 192, y: 208 }, { x: 255, y: 255 }] },
  { label: 'Matte Lift', points: [{ x: 0, y: 28 }, { x: 64, y: 70 }, { x: 192, y: 196 }, { x: 255, y: 240 }] },
  { label: 'High Key', points: [{ x: 0, y: 12 }, { x: 108, y: 138 }, { x: 255, y: 255 }] },
  { label: 'Moody Low', points: [{ x: 0, y: 0 }, { x: 88, y: 66 }, { x: 184, y: 170 }, { x: 255, y: 242 }] },
  { label: 'Hard Punch', points: [{ x: 0, y: 0 }, { x: 56, y: 30 }, { x: 196, y: 224 }, { x: 255, y: 255 }] },
];

export const EMAIL_TEMPLATES = [
  {
    id: 'client-proof',
    label: 'Client Proof Delivery',
    subject: 'Final Graded Photo — {name}',
    body: 'Hi,\n\nPlease find the color-graded proof for "{name}" attached from Kroma Pro.\n\nLet me know if you would like any tweaks to warmth, contrast, or framing before final print delivery.\n\nBest regards,',
  },
  {
    id: 'editorial',
    label: 'Editorial Submission',
    subject: 'Editorial Photo Submission: {name}',
    body: 'Hello Editorial Team,\n\nI am submitting "{name}" for consideration. Technical details are included below for print verification.\n\nThank you for your time,',
  },
  {
    id: 'print-lab',
    label: 'Print Lab Order',
    subject: 'Archival Print Request — {name}',
    body: 'Hello Print Lab,\n\nAttached is the finalized master file for "{name}". Please prepare on matte archival cotton rag with exact color calibration and no auto-adjustments.\n\nThanks,',
  },
  {
    id: 'quick-share',
    label: 'Quick Share',
    subject: 'Sharing "{name}"',
    body: 'Hey! Wanted to share this shot I just finished editing.\n\nSent via Kroma Pro.',
  },
];

export const SAMPLE_PHOTOS: PhotoAsset[] = [
  {
    id: 'sample-portrait',
    name: 'Editorial Portrait',
    src: './samples/editorial-portrait.jpg',
    width: 864,
    height: 1152,
    isSample: true,
    exif: {
      make: 'Apple',
      model: 'iPhone 16 Pro',
      lensModel: '77mm Telephoto f/2.8',
      exposureTime: '1/160s',
      fNumber: 'f/2.8',
      iso: 'ISO 125',
      focalLength: '77 mm',
      dateTime: '2026:12:18 16:42:10',
      software: 'Kroma Pro Studio',
      width: 864,
      height: 1152,
      mimeType: 'image/jpeg',
      hasGps: false,
    },
  },
  {
    id: 'sample-street',
    name: 'Golden Street',
    src: './samples/golden-street.jpg',
    width: 1152,
    height: 864,
    isSample: true,
    exif: {
      make: 'Apple',
      model: 'iPhone 16 Pro',
      lensModel: '24mm Main f/1.78',
      exposureTime: '1/640s',
      fNumber: 'f/1.8',
      iso: 'ISO 64',
      focalLength: '24 mm',
      dateTime: '2026:11:04 17:18:45',
      software: 'Kroma Pro Studio',
      width: 1152,
      height: 864,
      mimeType: 'image/jpeg',
      hasGps: false,
    },
  },
  {
    id: 'sample-coast',
    name: 'Twilight Coast',
    src: './samples/twilight-coast.jpg',
    width: 1344,
    height: 756,
    isSample: true,
    exif: {
      make: 'Apple',
      model: 'iPhone 16 Pro',
      lensModel: '13mm Ultra Wide f/2.2',
      exposureTime: '1/15s',
      fNumber: 'f/2.2',
      iso: 'ISO 400',
      focalLength: '13 mm',
      dateTime: '2026:10:29 19:54:02',
      software: 'Kroma Pro Studio',
      width: 1344,
      height: 756,
      mimeType: 'image/jpeg',
      hasGps: false,
    },
  },
];

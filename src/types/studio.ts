export interface PixelBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface CurvePoint {
  x: number;
  y: number;
}

export type CurveChannel = 'rgb' | 'r' | 'g' | 'b';

export interface CurvesSettings {
  rgb: CurvePoint[];
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
}

export type HSLChannelKey =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'aqua'
  | 'blue'
  | 'purple'
  | 'magenta';

export interface HSLAdjustment {
  h: number; // -100..100
  s: number; // -100..100
  l: number; // -100..100
}

export type HSLSettings = Record<HSLChannelKey, HSLAdjustment>;

export interface DevelopSettings {
  exposure: number; // -2.0..2.0 EV
  contrast: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  whites: number; // -100..100
  blacks: number; // -100..100
  vibrance: number; // -100..100
  saturation: number; // -100..100
  clarity: number; // -100..100
  sharpen: number; // 0..100
  dehaze: number; // -100..100
  denoise: number; // 0..100
  vignette: number; // -100..100 (positive darkens corners, negative lightens)
  bloom: number; // 0..100
}

export interface FilterSettings {
  id: string;
  intensity: number; // 0..100
}

export type RelightPreset =
  | 'none'
  | 'golden-rim'
  | 'studio-key'
  | 'neon-duotone'
  | 'window-beam'
  | 'spotlight';

export type LightLeakPreset =
  | 'none'
  | 'prism-amber'
  | 'crimson-edge'
  | 'sunburst'
  | 'rainbow-flare'
  | 'anamorphic-streak';

export interface LightRoomSettings {
  kelvin: number; // 2000..10000, default 5500
  tint: number; // -100..100 (green..magenta)
  relightPreset: RelightPreset;
  relightIntensity: number; // 0..100
  relightWarmth: number; // -100..100
  relightX: number; // 0..1
  relightY: number; // 0..1
  splitHighlightsHue: number; // 0..360
  splitHighlightsSat: number; // 0..100
  splitMidtonesHue: number; // 0..360
  splitMidtonesSat: number; // 0..100
  splitShadowsHue: number; // 0..360
  splitShadowsSat: number; // 0..100
  splitBalance: number; // -100..100
  lightLeakPreset: LightLeakPreset;
  lightLeakIntensity: number; // 0..100
}

export type SurfaceTexturePreset =
  | 'none'
  | 'cotton-paper'
  | 'canvas'
  | 'newsprint'
  | 'bokeh'
  | 'frost';

export type TextureBlendMode = 'overlay' | 'soft-light' | 'screen' | 'multiply';

export interface TextureSettings {
  grainAmount: number; // 0..100
  grainSize: number; // 1..3
  dustAmount: number; // 0..100
  surfacePreset: SurfaceTexturePreset;
  surfaceOpacity: number; // 0..100
  surfaceBlend: TextureBlendMode;
}

export type ArtMode =
  | 'none'
  | 'pencil'
  | 'charcoal'
  | 'color-pencil'
  | 'anime'
  | 'manga'
  | 'comic'
  | 'watercolor';

export interface ArtSettings {
  mode: ArtMode;
  intensity: number; // 0..100
  strokeDetail: number; // 1..100
  inkOutline: number; // 0..100
  colorWash: number; // 0..100
  colorLevels: number; // 2..12
  paperGrain: number; // 0..100
}

export type AspectPreset =
  | 'original'
  | 'free'
  | '1:1'
  | '4:5'
  | '3:4'
  | '9:16'
  | '16:9'
  | '3:2'
  | '2.39:1';

export type FrameStyle =
  | 'none'
  | 'gallery-white'
  | 'obsidian'
  | 'archival-cream'
  | 'polaroid'
  | 'exif-strip';

export interface CropSettings {
  aspect: AspectPreset;
  straighten: number; // -45..45 degrees
  rotate90: number; // 0 | 1 | 2 | 3
  flipH: boolean;
  flipV: boolean;
  frameStyle: FrameStyle;
  frameWidth: number; // 0..100
}

export type WatermarkPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'top-right';

export interface WatermarkSettings {
  enabled: boolean;
  text: string;
  position: WatermarkPosition;
  opacity: number; // 10..100
  size: number; // 10..48
}

export interface EditRecipe {
  develop: DevelopSettings;
  curves: CurvesSettings;
  hsl: HSLSettings;
  filter: FilterSettings;
  lightRoom: LightRoomSettings;
  textures: TextureSettings;
  art: ArtSettings;
  crop: CropSettings;
  watermark: WatermarkSettings;
}

export type PartialRecipe = {
  develop?: Partial<DevelopSettings>;
  curves?: Partial<CurvesSettings>;
  hsl?: Partial<HSLSettings>;
  lightRoom?: Partial<LightRoomSettings>;
  textures?: Partial<TextureSettings>;
  art?: Partial<ArtSettings>;
};

export type FilterCategory = 'Film' | 'Cinema' | 'Editorial' | 'B&W';

export interface FilterPreset {
  id: string;
  name: string;
  category: FilterCategory;
  description: string;
  recipe: PartialRecipe;
}

export interface UserPreset {
  id: string;
  name: string;
  createdAt: number;
  recipe: EditRecipe;
}

export interface ExifMetadata {
  make?: string;
  model?: string;
  lensModel?: string;
  exposureTime?: string;
  fNumber?: string;
  iso?: string;
  focalLength?: string;
  dateTime?: string;
  software?: string;
  width: number;
  height: number;
  fileSize?: number;
  mimeType?: string;
  hasGps?: boolean;
}

export interface PhotoAsset {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  exif: ExifMetadata;
  isSample?: boolean;
}

export interface HistogramData {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
  highlightClipPct: number;
  shadowClipPct: number;
}

export type GifMode = 'fx' | 'sequence';

export type GifMotionPreset =
  | 'ken-burns'
  | 'pencil-reveal'
  | 'anime-morph'
  | 'sketch-boil'
  | 'cinematic-pan'
  | 'film-flicker'
  | 'neon-pulse';

export interface GifSettings {
  mode: GifMode;
  motionPreset: GifMotionPreset;
  fps: number; // 2..20
  frameCount: number; // 6..20
  boomerang: boolean;
  width: number; // 240..640
  maxColors: number; // 32 | 64 | 128 | 256
  sequenceIds: string[];
}

export interface GifResult {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  frameCount: number;
  byteSize: number;
}

export interface EmailDraft {
  to: string;
  cc: string;
  subject: string;
  body: string;
  includeSpecs: boolean;
  attachmentType: 'image' | 'gif';
}

export type StudioTab = 'develop' | 'filters' | 'lightroom' | 'art' | 'gif';

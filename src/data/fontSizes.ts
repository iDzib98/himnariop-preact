import type { FontSize } from '../types/himno';

/**
 * Escala completa para el texto de contenido (himnos, Biblia y cantos).
 * Cada paso suma 2px sobre el anterior y el paso 4 (20px) es el predeterminado.
 */
export const CONTENT_FONT_SIZES = [
  12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36
] as const;

export const DEFAULT_FONT_SIZE_INDEX = 4;
export const MAX_FONT_SIZE_INDEX = CONTENT_FONT_SIZES.length - 1;

export const FONT_SIZE_SLIDER_LABELS = CONTENT_FONT_SIZES.map((_, index) => {
  if (index === 0) return 'Chico';
  if (index === MAX_FONT_SIZE_INDEX) return 'Grande';
  return '';
});

/** A partir de este índice la interfaz usa el modo de fuente grande. */
export const LARGE_FONT_INDEX_THRESHOLD = 8;

const UI_BASE_FONT_SIZE = 18;
const UI_STEP_FONT_SIZE = 0.25;

const LEGACY_FONT_SIZE_BY_NAME: Record<FontSize, number> = {
  'small': 0,
  'medium': 2,
  'large': DEFAULT_FONT_SIZE_INDEX,
  'x-large': MAX_FONT_SIZE_INDEX,
  'xx-large': MAX_FONT_SIZE_INDEX
};

const LEGACY_FONT_SIZE_BY_INDEX = [0, 2, DEFAULT_FONT_SIZE_INDEX, MAX_FONT_SIZE_INDEX, MAX_FONT_SIZE_INDEX];

const LEGACY_FONT_SIZE_NAMES = Object.keys(LEGACY_FONT_SIZE_BY_NAME) as FontSize[];

export function clampFontSizeIndex(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FONT_SIZE_INDEX;
  return Math.min(MAX_FONT_SIZE_INDEX, Math.max(0, Math.round(value)));
}

export function getContentFontSize(index: number): number {
  return CONTENT_FONT_SIZES[clampFontSizeIndex(index)];
}

/**
 * La interfaz escala mucho más despacio que el contenido: de 17px a 20px,
 * manteniendo 18px en el valor predeterminado.
 */
export function getUiFontSize(index: number): number {
  const clamped = clampFontSizeIndex(index);
  return Number((UI_BASE_FONT_SIZE + (clamped - DEFAULT_FONT_SIZE_INDEX) * UI_STEP_FONT_SIZE).toFixed(2));
}

export function getFontSizePercent(index: number): number {
  return Math.round((getContentFontSize(index) / getContentFontSize(DEFAULT_FONT_SIZE_INDEX)) * 100);
}

export function isLargeFontSize(index: number): boolean {
  return clampFontSizeIndex(index) >= LARGE_FONT_INDEX_THRESHOLD;
}

export function migrateLegacyFontSize(
  legacyName: string | null,
  legacyValue: number | null
): number {
  if (legacyName && LEGACY_FONT_SIZE_NAMES.includes(legacyName as FontSize)) {
    return LEGACY_FONT_SIZE_BY_NAME[legacyName as FontSize];
  }

  if (
    legacyValue !== null &&
    Number.isInteger(legacyValue) &&
    legacyValue >= 0 &&
    legacyValue < LEGACY_FONT_SIZE_BY_INDEX.length
  ) {
    return LEGACY_FONT_SIZE_BY_INDEX[legacyValue];
  }

  return DEFAULT_FONT_SIZE_INDEX;
}

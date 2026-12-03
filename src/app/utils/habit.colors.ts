import { THEME_FALLBACKS } from 'src/app/constants/constants';
import { getAppTheme } from 'src/app/utils/app.theme';

const SECONDARY_HABIT_COLORS = [
  '#38b6db', // Azul cielo
  '#2dd4bf', // Turquesa vivo
  '#34d399', // Esmeralda suave
  '#e062a8', // Frambuesa vivo
  '#649ef2', // Azul cobalto suave
] as const;

const PALETTE_LENGTH = SECONDARY_HABIT_COLORS.length + 1;
const DEFAULT_MIX_WEIGHT = 0.65;
const HEX_COLOR_REGEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const chartColorCache = new Map<string, string>();

export function getHabitColor(habitId: number): string {
  const index = Math.abs(habitId) % PALETTE_LENGTH;
  return index === 0 ? getAppTheme().accent : SECONDARY_HABIT_COLORS[index - 1];
}

export function getChartHabitColor(
  habitId: number,
  weight = DEFAULT_MIX_WEIGHT,
  bgHex = getAppTheme().surfaceMatrix
): string {
  const clampedWeight = Math.min(1, Math.max(0, weight));
  const safeFgHex = normalizeHex(getHabitColor(habitId), THEME_FALLBACKS.ACCENT);
  const safeBgHex = normalizeHex(bgHex, THEME_FALLBACKS.SURFACE_MATRIX);
  const cacheKey = `${safeFgHex}:${safeBgHex}:${clampedWeight}`;

  const cached = chartColorCache.get(cacheKey);
  if (cached) return cached;

  const fg = parseHex(safeFgHex);
  const bg = parseHex(safeBgHex);

  const mixedHex = `#${mixChannel(fg.r, bg.r, clampedWeight)}${mixChannel(
    fg.g,
    bg.g,
    clampedWeight
  )}${mixChannel(fg.b, bg.b, clampedWeight)}`;

  chartColorCache.set(cacheKey, mixedHex);
  return mixedHex;
}

function normalizeHex(hex: string, fallback: string): string {
  const trimmed = hex.trim().toLowerCase();
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
}

function parseHex(hex: string): RgbColor {
  const clean = hex.slice(1);

  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }

  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function mixChannel(fg: number, bg: number, weight: number): string {
  const blended = Math.round(fg * weight + bg * (1 - weight));
  return blended.toString(16).padStart(2, '0');
}
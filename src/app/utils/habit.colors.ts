export const HABIT_COLOR_PALETTE = [
  '#f43f5e', // Coral (ancla principal)
  '#38b6db', // Azul cielo
  '#2dd4bf', // Turquesa vivo
  '#34d399', // Esmeralda suave
  '#e062a8', // Frambuesa vivo
  '#649ef2', // Azul cobalto suave
] as const;

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const DEFAULT_BG_HEX = '#2e2e36';
const chartColorCache = new Map<string, string>();

export function getHabitColor(habitId: number): string {
  const index = Math.abs(habitId) % HABIT_COLOR_PALETTE.length;
  return HABIT_COLOR_PALETTE[index];
}

export function getChartHabitColor(
  habitId: number,
  weight = 0.65,
  bgHex = DEFAULT_BG_HEX
): string {
  const clampedWeight = Math.min(1, Math.max(0, weight));
  const cacheKey = `${habitId}:${clampedWeight}:${bgHex.toLowerCase()}`;

  const cached = chartColorCache.get(cacheKey);
  if (cached) return cached;

  const fg = parseHex(getHabitColor(habitId));
  const bg = parseHex(bgHex);
  const invWeight = 1 - clampedWeight;

  const mixedHex = `#${toHex(fg.r * clampedWeight + bg.r * invWeight)}${toHex(
    fg.g * clampedWeight + bg.g * invWeight
  )}${toHex(fg.b * clampedWeight + bg.b * invWeight)}`;

  chartColorCache.set(cacheKey, mixedHex);
  return mixedHex;
}

function parseHex(hex: string): RgbColor {
  const clean = hex.trim().replace(/^#/, '');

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

function toHex(value: number): string {
  return Math.round(value).toString(16).padStart(2, '0');
}
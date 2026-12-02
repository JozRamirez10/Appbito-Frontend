import { CSS_VARIABLES, THEME_FALLBACKS } from 'src/app/constants/constants';

export interface AppTheme {
  readonly accent: string;
  readonly surfaceHeader: string;
  readonly surfaceMatrix: string;
  readonly textPrimary: string;
  readonly textMuted: string;
  readonly textDim: string;
}

let cachedTheme: AppTheme | null = null;

function readCssVar(styles: CSSStyleDeclaration, token: string, fallback: string): string {
  return styles.getPropertyValue(token).trim() || fallback;
}

export function getAppTheme(): AppTheme {
  if (cachedTheme) return cachedTheme;

  const styles = getComputedStyle(document.documentElement);

  cachedTheme = {
    accent: readCssVar(styles, CSS_VARIABLES.APP_ACCENT, THEME_FALLBACKS.ACCENT),
    surfaceHeader: readCssVar(styles, CSS_VARIABLES.APP_SURFACE_HEADER, THEME_FALLBACKS.SURFACE_HEADER),
    surfaceMatrix: readCssVar(styles, CSS_VARIABLES.APP_SURFACE_MATRIX, THEME_FALLBACKS.SURFACE_MATRIX),
    textPrimary: readCssVar(styles, CSS_VARIABLES.APP_TEXT_PRIMARY, THEME_FALLBACKS.TEXT_PRIMARY),
    textMuted: readCssVar(styles, CSS_VARIABLES.APP_TEXT_MUTED, THEME_FALLBACKS.TEXT_MUTED),
    textDim: readCssVar(styles, CSS_VARIABLES.APP_TEXT_DIM, THEME_FALLBACKS.TEXT_DIM),
  };

  return cachedTheme;
}
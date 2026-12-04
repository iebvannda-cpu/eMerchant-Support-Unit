export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'emerchant_workspace_theme_v1';
export const DEFAULT_THEME: ThemeMode = 'dark';

export function normalizeThemeMode(value: unknown): ThemeMode {
  return value === 'light' ? 'light' : 'dark';
}

export function resolveInitialTheme(storageValue: unknown): ThemeMode {
  return normalizeThemeMode(storageValue);
}

export function toggleThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function toReadableAccentText(hex: string, theme: ThemeMode): string {
  if (theme === 'dark') return hex;
  const normalized = hex.trim().toLowerCase();
  if (normalized === '#9be92b' || normalized === '#a3e635') return '#3f7d06';
  if (normalized === '#29c7f5' || normalized === '#38bdf8') return '#0284c7';
  if (normalized === '#e83e91') return '#be185d';
  if (normalized === '#f59e0b') return '#b45309';
  return hex;
}

export interface ThemeChartPalette {
  track: string;
  barTrack: string;
  dialTick: string;
  surfaceBg: string;
  surfaceBorder: string;
  primaryText: string;
  mutedText: string;
  limeInk: string;
  cyanInk: string;
  pinkInk: string;
  amberInk: string;
  limeRing: string;
  cyanRing: string;
  pinkRing: string;
  amberRing: string;
}

export function getThemeChartPalette(theme: ThemeMode): ThemeChartPalette {
  if (theme === 'light') {
    return {
      track: '#e2e8f0',
      barTrack: '#e2e8f0',
      dialTick: '#cbd5e1',
      surfaceBg: '#ffffff',
      surfaceBorder: '#e2e8f0',
      primaryText: '#0f172a',
      mutedText: '#64748b',
      limeInk: '#3f7d06',
      cyanInk: '#0284c7',
      pinkInk: '#be185d',
      amberInk: '#b45309',
      limeRing: '#65a30d',
      cyanRing: '#0284c7',
      pinkRing: '#db2777',
      amberRing: '#d97706',
    };
  }

  return {
    track: '#22252b',
    barTrack: '#24272d',
    dialTick: '#2b2e35',
    surfaceBg: '#141518',
    surfaceBorder: '#23252a',
    primaryText: '#ffffff',
    mutedText: '#8b8f98',
    limeInk: '#9be92b',
    cyanInk: '#29c7f5',
    pinkInk: '#e83e91',
    amberInk: '#f59e0b',
    limeRing: '#9be92b',
    cyanRing: '#29c7f5',
    pinkRing: '#e83e91',
    amberRing: '#f59e0b',
  };
}

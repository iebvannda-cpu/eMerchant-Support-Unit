import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  getThemeChartPalette,
  normalizeThemeMode,
  resolveInitialTheme,
  toReadableAccentText,
  toggleThemeMode,
} from './themeLogic.ts';

test('defaults to dark when stored value is missing or invalid', () => {
  assert.equal(DEFAULT_THEME, 'dark');
  assert.equal(THEME_STORAGE_KEY, 'emerchant_workspace_theme_v1');
  assert.equal(resolveInitialTheme(null), 'dark');
  assert.equal(resolveInitialTheme(undefined), 'dark');
  assert.equal(resolveInitialTheme('sepia'), 'dark');
  assert.equal(normalizeThemeMode('dark'), 'dark');
});

test('resolves light when stored preference is light', () => {
  assert.equal(resolveInitialTheme('light'), 'light');
  assert.equal(normalizeThemeMode('light'), 'light');
});

test('toggleThemeMode flips cleanly between dark and light', () => {
  assert.equal(toggleThemeMode('dark'), 'light');
  assert.equal(toggleThemeMode('light'), 'dark');
});

test('getThemeChartPalette provides distinct contrast-safe tokens per theme', () => {
  const light = getThemeChartPalette('light');
  const dark = getThemeChartPalette('dark');

  assert.notEqual(light.surfaceBg, dark.surfaceBg);
  assert.notEqual(light.primaryText, dark.primaryText);
  assert.notEqual(light.track, dark.track);
  assert.equal(light.limeInk, '#3f7d06');
  assert.equal(dark.limeInk, '#9be92b');
});

test('toReadableAccentText adapts bright neon colors for light backgrounds', () => {
  assert.equal(toReadableAccentText('#9BE92B', 'light'), '#3f7d06');
  assert.equal(toReadableAccentText('#29C7F5', 'light'), '#0284c7');
  assert.equal(toReadableAccentText('#F59E0B', 'light'), '#b45309');
  assert.equal(toReadableAccentText('#E83E91', 'light'), '#be185d');
  assert.equal(toReadableAccentText('#9BE92B', 'dark'), '#9BE92B');
});

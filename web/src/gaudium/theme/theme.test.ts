import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Read from disk: vitest serves CSS imports as empty modules, `?raw` included.
const upstreamCss = readFileSync(path.resolve(import.meta.dirname, '../../style.css'), 'utf8');
const themeCss = readFileSync(path.resolve(import.meta.dirname, 'theme.css'), 'utf8');

type Theme = 'light' | 'dark';
const THEMES: Theme[] = ['light', 'dark'];

function themeVars(css: string, theme: Theme): Record<string, string> {
  const block = new RegExp(`:root\\[data-theme='${theme}'\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function luminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) {
    throw new Error(`not an opaque hex color: ${hex}`);
  }
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = Number.parseInt(match[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Text on the background it is drawn on in the upstream components (WCAG AA, 4.5:1).
const TEXT_PAIRS: [string, string][] = [
  ['--wp-text-100', '--wp-background-100'],
  ['--wp-text-100', '--wp-background-200'],
  ['--wp-text-100', '--wp-background-300'],
  ['--wp-text-200', '--wp-background-100'],
  ['--wp-text-200', '--wp-background-200'],
  ['--wp-text-alt-100', '--wp-background-100'],
  ['--wp-text-alt-100', '--wp-background-200'],
  ['--wp-text-alt-100', '--wp-background-300'],
  ['--wp-text-100', '--wp-control-neutral-100'],
  ['--wp-text-100', '--wp-control-neutral-200'],
  ['--wp-primary-text-100', '--wp-primary-200'],
  ['--wp-primary-text-100', '--wp-primary-300'],
  ['#ffffff', '--wp-control-ok-100'],
  ['#ffffff', '--wp-control-ok-200'],
  ['#ffffff', '--wp-control-info-100'],
  ['#ffffff', '--wp-control-info-200'],
  ['#ffffff', '--wp-error-200'],
  ['#ffffff', '--wp-error-300'],
  ['#ffffff', '--wp-state-neutral-100'],
  ['--wp-error-100', '--wp-background-100'],
  ['--wp-error-100', '--wp-background-200'],
  ['--wp-state-warn-100', '--wp-background-100'],
  ['--wp-link-100', '--wp-background-100'],
  ['--wp-link-100', '--wp-background-200'],
  ['--wp-link-200', '--wp-background-100'],
  ['--wp-text-100', '--wp-hint-warn-100'],
  ['--wp-code-text-100', '--wp-code-100'],
  ['--wp-code-text-alt-100', '--wp-code-100'],
  ['--wp-code-text-100', '--wp-code-300'],
  ['--wp-code-text-alt-100', '--wp-code-300'],
  ['--wp-code-inline-text-100', '--wp-code-inline-100'],
  ['--g-text', '--g-surface'],
  ['--g-text', '--g-bg'],
  ['--g-text', '--g-surface-2'],
  ['--g-text-2', '--g-surface'],
  ['--g-text-2', '--g-surface-2'],
  ['--g-text-3', '--g-surface'],
  ['--g-text-3', '--g-bg'],
  ['--g-text-3', '--g-surface-2'],
  ['--g-accent-text', '--g-surface'],
  ['--g-ok-text', '--g-surface'],
  ['--g-bad-text', '--g-surface'],
  ['--g-warn-text', '--g-surface'],
  ['--g-on-primary', '--g-primary'],
  ['--g-on-primary', '--g-primary-hover'],
  ['--g-on-danger', '--g-danger'],
  ['--g-on-danger', '--g-danger-hover'],
  ['--g-surface', '--g-text'],
  ['--g-accent-text', '--g-surface-2'],
  ['--g-bad-text', '--g-surface-2'],
  // The marked line of a code block.
  ['--g-warn-text', '--g-surface-2'],
];

// Status icons and the focus ring against the surfaces they sit on (WCAG 1.4.11, 3:1).
const NON_TEXT_PAIRS: [string, string][] = [
  ...[
    '--wp-state-ok-100',
    '--wp-state-info-100',
    '--wp-state-warn-100',
    '--wp-state-neutral-100',
    '--wp-error-100',
  ].flatMap((icon): [string, string][] => [
    [icon, '--wp-background-100'],
    [icon, '--wp-background-200'],
    [icon, '--wp-background-300'],
  ]),
  ['--g-focus', '--wp-background-100'],
  ['--g-focus', '--wp-background-200'],
  ['--g-focus', '--g-surface'],
  ['--g-focus', '--g-surface-2'],
  ['--g-focus', '--g-bg'],
  ['--g-bad', '--g-surface'],
  ['--g-accent', '--g-surface-2'],
];

function failures(theme: Theme, pairs: [string, string][], min: number): string[] {
  const vars = themeVars(themeCss, theme);
  const color = (name: string) => (name.startsWith('#') ? name : (vars[name] ?? `missing ${name}`));
  return pairs
    .map(([fg, bg]) => ({ fg, bg, ratio: contrast(color(fg), color(bg)) }))
    .filter(({ ratio }) => ratio < min)
    .map(({ fg, bg, ratio }) => `${fg} on ${bg}: ${ratio.toFixed(2)}`);
}

describe('gaudium theme', () => {
  it.each(THEMES)('redefines every --wp-* variable of the upstream %s theme', (theme) => {
    const upstream = Object.keys(themeVars(upstreamCss, theme)).filter((name) => name.startsWith('--wp-'));
    const ours = Object.keys(themeVars(themeCss, theme));

    expect(upstream.length).toBeGreaterThan(40);
    expect(upstream.filter((name) => !ours.includes(name))).toEqual([]);
  });

  it.each(THEMES)('keeps every text pair at 4.5:1 or more in the %s theme', (theme) => {
    expect(failures(theme, TEXT_PAIRS, 4.5)).toEqual([]);
  });

  it.each(THEMES)('keeps status icons and the focus ring at 3:1 or more in the %s theme', (theme) => {
    expect(failures(theme, NON_TEXT_PAIRS, 3)).toEqual([]);
  });

  it('uses the upstream selectors, so it wins by load order without !important', () => {
    expect(themeCss).toContain(":root,\n:root[data-theme='light'] {");
    expect(themeCss).toContain(":root[data-theme='dark'] {");
    expect(themeCss).not.toContain('!important');
  });

  it('sets Geist and Geist Mono, served from the local font files', () => {
    const root = /:root\s*\{([^}]*)\}/.exec(themeCss)?.[1] ?? '';

    expect(root).toMatch(/--font-sans:\s*'Geist',/);
    expect(root).toMatch(/--font-mono:\s*'Geist Mono',/);
    expect(themeCss).toContain("url('../assets/fonts/Geist-Variable.woff2') format('woff2')");
    expect(themeCss).toContain("url('../assets/fonts/GeistMono-Variable.woff2') format('woff2')");
    expect(themeCss).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
  });
});

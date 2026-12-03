import { readFileSync } from 'node:fs';

/**
 * The colour tokens in src/styles/tokens.css. The dark theme is written twice
 * (the reader's toggle, and the system setting while the reader has not
 * picked), so the two copies must agree and leave no light colour behind.
 */

const css = readFileSync('src/styles/tokens.css', 'utf8');

/** The custom properties set inside the first rule whose selector is `selector`, in order. */
function block(selector: string): Map<string, string> {
  const at = css.indexOf(`${selector} {`);
  if (at === -1) throw new Error(`no rule for ${selector}`);
  const body = css.slice(at + selector.length + 2, css.indexOf('}', at));
  const out = new Map<string, string>();
  for (const m of body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) out.set(m[1], m[2].trim());
  return out;
}

function colours(tokens: Map<string, string>): Map<string, string> {
  return new Map([...tokens].filter(([, v]) => /^#[0-9a-f]{6}$/i.test(v)));
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const light = colours(block(':root'));
const toggled = colours(block(":root[data-theme='dark']"));
const system = colours(block(":root:not([data-theme='light'])"));

describe('colour tokens', () => {
  it('sets every light colour again in the dark theme, so nothing light is left on the chalkboard', () => {
    for (const name of light.keys()) {
      expect(toggled.has(name), `${name} in the toggled dark theme`).toBe(true);
      expect(system.has(name), `${name} in the system dark theme`).toBe(true);
    }
  });

  it('writes the same dark theme for the toggle and for the system setting', () => {
    expect(Object.fromEntries(toggled)).toEqual(Object.fromEntries(system));
  });

  it('keeps the dark theme to the screen, so printing from it uses the light colours', () => {
    expect(css).toMatch(/@media screen \{\s*:root\[data-theme='dark'\]/);
    expect(css).toMatch(/@media screen and \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme='light'\]\)/);
  });

  it('gives the edge of a text field at least 3:1 on paper and panel in both themes (WCAG 1.4.11)', () => {
    for (const theme of [light, toggled]) {
      const field = theme.get('--field-line') as string;
      expect(contrast(field, theme.get('--paper') as string)).toBeGreaterThanOrEqual(3);
      expect(contrast(field, theme.get('--panel') as string)).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives links and body text at least 4.5:1 on paper and panel in both themes', () => {
    for (const theme of [light, toggled]) {
      for (const fg of ['--accent', '--ink', '--muted']) {
        for (const bg of ['--paper', '--panel']) {
          const ratio = contrast(theme.get(fg) as string, theme.get(bg) as string);
          expect(ratio, `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('colours placeholder text with --muted, not the browser grey that is 3.5:1 on a dark field', () => {
    const base = readFileSync('src/styles/base.css', 'utf8');
    expect(base).toMatch(/::placeholder \{\s*color: var\(--muted\);\s*opacity: 1;\s*\}/);
    // Placeholders sit on --panel (text fields); --muted passes there in both themes, as tested above.
    for (const theme of [light, toggled]) {
      expect(contrast(theme.get('--muted') as string, theme.get('--panel') as string)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

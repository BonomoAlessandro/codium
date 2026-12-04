// Scrollbalken der App (Ticket 28 für die Monaco-Editoren, Ticket 34 für alle): die Werte an einer Stelle (SCROLLBAR in
// theme.ts) und ihr Weg zu Monaco (Optionen, Farben), zum Terminal (Optionen, Farben) und zu app.css (Variablen), dazu
// die Regel, dass app.css die Scrollbalken nur in einem Abschnitt gestaltet. Wie es in der App aussieht, prüfen
// test/ui/scrollbars.test.ts und test/ui/scrollbarsEverywhere.test.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCROLLING_ATTRIBUTE } from '../../src/renderer/editor/scrollbars';
import { EDITOR_COLORS, EDITOR_SCROLLBAR_WIDTH, SCROLLBAR, editorScrollbarOptions, scrollbarCssVariables } from '../../src/renderer/editor/theme';
import { terminalScrollbarOptions } from '../../src/renderer/terminal/terminalScrollbar';
import { terminalTheme } from '../../src/renderer/terminal/terminalTheme';

const STYLES = path.resolve(__dirname, '..', '..', 'src', 'renderer', 'styles');
const app = fs.readFileSync(path.join(STYLES, 'app.css'), 'utf8');
const SECTION_TITLE = '/* ---------- Scrollbalken (Ticket 28 und 34)';

/** Ohne Kommentare, Zeilen bleiben erhalten. */
function withoutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
}

/** Der Abschnitt „Scrollbalken“ in app.css und alles übrige, beides ohne Kommentare. */
function split(): { section: string; rest: string } {
  const start = app.indexOf(SECTION_TITLE);
  expect(start).toBeGreaterThan(0);
  const end = app.indexOf('/* ---------- ', start + 1);
  expect(end).toBeGreaterThan(start);
  return { section: withoutComments(app.slice(start, end)), rest: withoutComments(app.slice(0, start) + app.slice(end)) };
}

/** Die Regeln eines CSS-Texts als Selektor und Block. */
function rules(css: string): Array<{ selector: string; body: string }> {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]!.trim() }));
}

/** Farbe `#rrggbbaa` als Grau und Deckkraft. */
function rgba(color: string): { rgb: string; alpha: number } {
  return { rgb: color.slice(1, 7), alpha: parseInt(color.slice(7, 9), 16) };
}

describe('Scrollbalken der App', () => {
  it('hat die Masse aus Ticket 34: Kapsel 9 px in einer Greiffläche von 11 px, Rand der Editoren 16 px', () => {
    expect(SCROLLBAR).toMatchObject({ thumb: 9, grip: 11, inset: 2, stripe: 5, revealMs: 800, fadeInMs: 100, fadeOutMs: 300 });
    // Die Kapsel liegt mit gleichem Rand auf beiden Seiten auf ganzen Pixeln.
    expect((SCROLLBAR.grip - SCROLLBAR.thumb) / 2).toBe(1);
    expect(EDITOR_SCROLLBAR_WIDTH).toBe(16);
    // Keine Breite für das Darüberfahren mehr: Die Kapsel wird nur heller.
    expect(Object.keys(SCROLLBAR)).not.toContain('thumbHover');
  });

  it('hat die Farben von IntelliJ „Dark“, beim Ziehen eine Stufe heller', () => {
    expect(SCROLLBAR.color).toBe('#a6a6a647');
    expect(SCROLLBAR.hoverColor).toBe('#a6a6a659');
    const [rest, hover, active] = [SCROLLBAR.color, SCROLLBAR.hoverColor, SCROLLBAR.activeColor].map(rgba);
    expect(active!.rgb).toBe(rest!.rgb);
    expect(active!.alpha - hover!.alpha).toBe(hover!.alpha - rest!.alpha);
  });

  it('gibt Monaco dieselben Farben, ohne Schatten', () => {
    expect(EDITOR_COLORS['scrollbarSlider.background']).toBe(SCROLLBAR.color);
    expect(EDITOR_COLORS['scrollbarSlider.hoverBackground']).toBe(SCROLLBAR.hoverColor);
    expect(EDITOR_COLORS['scrollbarSlider.activeBackground']).toBe(SCROLLBAR.activeColor);
    expect(EDITOR_COLORS['scrollbar.shadow']).toBe('#00000000');
  });

  it('Optionen der Editoren: Rand 16 px, Schieber in der Greiffläche von 11 px, eine Spur, immer bedienbar', () => {
    expect(editorScrollbarOptions()).toEqual({
      overviewRulerLanes: 1,
      scrollbar: {
        vertical: 'visible',
        horizontal: 'visible',
        useShadows: false,
        verticalHasArrows: false,
        horizontalHasArrows: false,
        verticalScrollbarSize: 16,
        verticalSliderSize: 11,
        horizontalScrollbarSize: 11,
        horizontalSliderSize: 11,
      },
    });
  });

  it('Terminal: Balken so breit wie die Greiffläche, Schieber durchsichtig (die Kapsel kommt aus app.css)', () => {
    expect(terminalScrollbarOptions()).toEqual({ overviewRuler: { width: SCROLLBAR.grip } });
    expect(terminalTheme.scrollbarSliderBackground).toBe('#00000000');
    expect(terminalTheme.scrollbarSliderHoverBackground).toBe('#00000000');
    expect(terminalTheme.scrollbarSliderActiveBackground).toBe('#00000000');
    // Die Übersichtsleiste unter dem Balken zeichnet links eine Linie in dieser Farbe.
    expect(terminalTheme.overviewRulerBorder).toBe('#00000000');
  });

  it('app.css nutzt im Abschnitt „Scrollbalken“ die Variablen von dort, keine eigenen Werte', () => {
    expect(scrollbarCssVariables()).toEqual({
      '--scrollbar-thumb': '9px',
      '--scrollbar-grip': '11px',
      '--scrollbar-inset': '2px',
      '--scrollbar-stripe': '5px',
      '--scrollbar-fade-in': '100ms',
      '--scrollbar-fade-out': '300ms',
      '--scrollbar-color': '#a6a6a647',
      '--scrollbar-color-hover': '#a6a6a659',
      '--scrollbar-color-active': '#a6a6a66b',
    });
    const { section } = split();
    for (const name of Object.keys(scrollbarCssVariables())) expect(section).toContain(`var(${name})`);
    // Nur diese Variablen und die Rundung der Kapsel, keine von Monaco.
    const used = new Set([...section.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]));
    expect([...used].filter((name) => !(name! in scrollbarCssVariables()) && name !== '--radius-pill')).toEqual([]);
    expect(section).toContain(`.monaco-editor[${SCROLLING_ATTRIBUTE}]`);
    // Keine festen Längen, Zeiten oder Farben im Abschnitt (0, 100 % und die Variablen ausgenommen).
    expect(section.match(/(?<![\w-])\d+(\.\d+)?(px|ms|s)\b|#[0-9a-f]{3,8}\b|rgba?\(/gi) ?? []).toEqual([]);
    // Die Kapseln sind ganz gerundet: die von Chromium und die von Monaco und dem Terminal.
    expect(section).toMatch(/::-webkit-scrollbar-thumb \{[^}]*border-radius: var\(--radius-pill\)/);
    expect(section).toMatch(/\.slider::before \{[^}]*border-radius: var\(--radius-pill\)/);
    // Keine Spur, keine Pfeile.
    expect(section).toMatch(/::-webkit-scrollbar-track,\s*::-webkit-scrollbar-corner \{\s*background: transparent;/);
    expect(section).toMatch(/::-webkit-scrollbar-button \{\s*display: none;/);
  });

  it('ausserhalb des Abschnitts gestaltet app.css keine Scrollbalken, sondern verbirgt sie höchstens', () => {
    const { rest } = split();
    const problems: string[] = [];
    for (const { selector, body } of rules(rest)) {
      const declarations = body
        .split(';')
        .map((d) => d.trim())
        .filter(Boolean);
      if (/::-webkit-scrollbar/.test(selector) && !declarations.every((d) => /^display:\s*none$/.test(d))) problems.push(`${selector} { ${body} }`);
      if (/\.(scrollbar|slider)\b|scrollable-element|decorationsOverviewRuler/.test(selector)) problems.push(`${selector} { ${body} }`);
      for (const d of declarations) {
        if (/^scrollbar-color\s*:/.test(d)) problems.push(`${selector}: ${d}`);
        if (/^scrollbar-width\s*:/.test(d) && !/:\s*none$/.test(d)) problems.push(`${selector}: ${d}`);
        if (/scrollbarSlider|--scrollbar-/.test(d)) problems.push(`${selector}: ${d}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('auch die Komponenten setzen keine eigenen Scrollbalken (Inline-Stile schalten die Kapsel von Chromium ab)', () => {
    const root = path.resolve(__dirname, '..', '..', 'src', 'renderer');
    const files = fs.readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith('app.css'));
    expect(files.length).toBeGreaterThan(20);
    const problems = files.flatMap((file) =>
      fs
        .readFileSync(path.join(root, file), 'utf8')
        .split(/\r?\n/)
        .flatMap((line, i) => (/(?<![\w-])scrollbar-(width|color)\s*:|scrollbar(Width|Color)\s*:|::-webkit-scrollbar/.test(line) ? [`${file}:${i + 1}`] : [])),
    );
    expect(problems).toEqual([]);
  });
});

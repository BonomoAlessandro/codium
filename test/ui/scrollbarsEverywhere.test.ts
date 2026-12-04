// Teststelle 2: Scrollbalken ausserhalb der Monaco-Editoren wie im Code-Bereich (Ticket 34): Kapsel 9 px, ganz gerundet,
// ohne Spur, Farben wie in SCROLLBAR (theme.ts), sichtbar, solange es etwas zu scrollen gibt.
// - Die Scrollbalken von Chromium (::-webkit-scrollbar) liefern über getComputedStyle nichts; geprüft wird am Bild aus
//   dem verborgenen Testfenster (test/support/pixels.ts): Breite der Kapsel, Farbe, Rundung, keine Spur.
// - Das Terminal (xterm.js) zeichnet seinen Balken wie Monaco im DOM; dort genügt der berechnete Stil der Kapsel.
// Der Code-Bereich steht in scrollbars.test.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { SCROLLBAR } from '../../src/renderer/editor/theme';
import { createRepoWithRemote } from '../support/git';
import { launchCodium, prepareAppState, type LaunchedApp } from '../support/launchApp';
import { blend, hexColor, near, rgbOf, shoot, type Box } from '../support/pixels';
import { useTempDirs } from '../support/tempDir';

const PROJECT = 'Shelves';
const FILES = 60;

function fileName(i: number): string {
  return `shelf-${String(i).padStart(2, '0')}.txt`;
}

function treeItem(page: Page, name: string): Locator {
  return page.getByRole('tree', { name: 'Project Files' }).getByRole('treeitem', { name, exact: true });
}

/** Lage eines Scrollbalkens von Chromium: das scrollende Element (`el` selbst oder ein Vorfahr) und sein Balken. */
interface NativeBar {
  /** Senkrechter Balken rechts im Element (CSS-Pixel der Seite). */
  bar: Box;
  scrollTop: number;
  /** Hintergrund hinter dem Balken, `#rrggbb`. */
  background: string;
}

/** Das nächste scrollende Element ab `locator` (es selbst oder ein Vorfahr) und sein senkrechter Balken. */
async function nativeBar(locator: Locator): Promise<NativeBar> {
  return locator.evaluate((start) => {
    let el: Element | null = start;
    while (el) {
      const style = getComputedStyle(el);
      if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) break;
      el = el.parentElement;
    }
    if (!el) throw new Error('Kein scrollendes Element');
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const right = parseFloat(style.borderRightWidth);
    // Der erste deckende Hintergrund ab dem Element (durchsichtige und halb durchsichtige überspringen).
    let rgb = [0, 0, 0];
    for (let e: Element | null = el; e; e = e.parentElement) {
      const parts = (/rgba?\(([^)]+)\)/.exec(getComputedStyle(e).backgroundColor)?.[1] ?? '').split(',').map((v) => parseFloat(v));
      if (parts.length >= 3 && (parts[3] ?? 1) === 1) {
        rgb = parts.slice(0, 3);
        break;
      }
    }
    const x = r.left + el.clientLeft + el.clientWidth;
    return {
      bar: { x, y: r.top + el.clientTop, width: r.right - right - x, height: el.clientHeight },
      scrollTop: el.scrollTop,
      background: `#${rgb
        .slice(0, 3)
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')}`,
    };
  });
}

/** Was am Bild des Balkens zu sehen ist (Gerätepixel in CSS-Pixel umgerechnet). */
interface Capsule {
  /** Breite der Kapsel in ihrer Mitte (CSS-Pixel), nach Deckung gewichtet: angeschnittene Pixel zählen anteilig. */
  width: number;
  /**
   * Radius ihrer Ecken oben (CSS-Pixel), aus der Fläche, die oben an einem Rechteck gleicher Breite fehlt: Zwei Ecken
   * mit Radius r lassen (2 - π/2) · r² frei, bei einer Kapsel ist r die halbe Breite. Ein elliptisches Ende ergibt das
   * geometrische Mittel seiner beiden Radien.
   */
  radius: number;
  /** Abstand ihres oberen Endes zum oberen Ende des Balkens (CSS-Pixel). */
  topGap: number;
  /** Gerätepixel je CSS-Pixel. */
  scale: number;
  /** Farbe in der Mitte der Kapsel. */
  color: [number, number, number];
  /** Bildpunkte des Balkens ausserhalb der Kapsel, die nicht wie der Hintergrund aussehen (Spur). */
  trackPixels: number;
  /** Mitte der Kapsel (CSS-Pixel der Seite). */
  center: { x: number; y: number };
}

/** Wertet das Bild eines senkrechten Balkens aus. `null`, wenn keine Kapsel zu sehen ist. */
async function capsule(page: Page, bar: NativeBar): Promise<Capsule | null> {
  const shot = await shoot(page, bar.bar);
  const bg = rgbOf(bar.background);
  const differs = (x: number, y: number) => !near(shot.at(x, y), bg, 6);
  // Spalten und Zeilen des Balkens im Bild (ohne angeschnittene Pixel am Rand).
  const left = Math.ceil((bar.bar.x - shot.origin.x) * shot.scale);
  const right = Math.floor((bar.bar.x + bar.bar.width - shot.origin.x) * shot.scale) - 1;
  const firstRow = Math.ceil((bar.bar.y - shot.origin.y) * shot.scale);
  const lastRow = Math.floor((bar.bar.y + bar.bar.height - shot.origin.y) * shot.scale) - 1;
  const middle = Math.round((left + right) / 2);
  // Die Kapsel ist der längste zusammenhängende Abschnitt in der Mitte des Balkens (unten kann die gerundete Ecke des
  // Werkzeugfensters ins Bild ragen).
  let [top, bottom] = [-1, -2];
  for (let y = firstRow, start = -1; y <= lastRow + 1; y++) {
    const inside = y <= lastRow && differs(middle, y);
    if (inside && start < 0) start = y;
    if (!inside && start >= 0) {
      if (y - 1 - start > bottom - top) [top, bottom] = [start, y - 1];
      start = -1;
    }
  }
  if (top < 0) return null;
  const centerRow = Math.round((top + bottom) / 2);
  const color = shot.at(middle, centerRow);
  // Deckung eines Bildpunkts: 0 wie der Hintergrund, 1 wie die Mitte der Kapsel.
  const sum = (c: readonly number[]) => c[0]! + c[1]! + c[2]!;
  const coverage = (x: number, y: number) => Math.min(1, Math.max(0, (sum(shot.at(x, y)) - sum(bg)) / (sum(color) - sum(bg))));
  const covered = (y: number) => {
    let n = 0;
    for (let x = left; x <= right; x++) n += coverage(x, y);
    return n;
  };
  // Obere Hälfte: Länge in der Mitte und Fläche, beides nach Deckung (auch die angeschnittenen Zeilen am Ende).
  const width = covered(centerRow);
  let length = 0;
  let area = 0;
  for (let y = Math.max(firstRow, top - 3); y < centerRow; y++) {
    length += coverage(middle, y);
    area += covered(y);
  }
  const missing = Math.max(0, width * length - area);
  // Spur: alle Zeilen ausserhalb der Kapsel, ohne die Enden des Balkens, wo die Ecken der Inseln liegen.
  const corner = Math.ceil(12 * shot.scale);
  let trackPixels = 0;
  for (let y = firstRow + corner; y <= lastRow - corner; y++) {
    if (y >= top - 1 && y <= bottom + 1) continue;
    for (let x = left; x <= right; x++) if (differs(x, y)) trackPixels++;
  }
  return {
    width: width / shot.scale,
    radius: Math.sqrt(missing / (2 - Math.PI / 2)) / shot.scale,
    topGap: shot.origin.y + (centerRow - length) / shot.scale - bar.bar.y,
    scale: shot.scale,
    color,
    trackPixels,
    center: { x: shot.origin.x + (middle + 0.5) / shot.scale, y: shot.origin.y + (centerRow + 0.5) / shot.scale },
  };
}

/**
 * Ein Mass in CSS-Pixeln, auf weniger als ein Gerätepixel genau: bei 100 % genau, bei 150 % sind 9 px 13,5 Gerätepixel,
 * und Chromium zeichnet ganze.
 */
function expectPixels(actual: number, wanted: number, scale: number, what: string): void {
  expect(Math.abs(actual - wanted), `${what}: ${actual.toFixed(2)} px, erwartet ${wanted} px`).toBeLessThan(1 / scale);
}

/** Breite der Kapsel: 9 px. */
function expectThumbWidth(c: Capsule, where: string): void {
  expectPixels(c.width, SCROLLBAR.thumb, c.scale, `${where}: Breite der Kapsel`);
}

function expectColor(c: Capsule, color: string, background: string, where: string): void {
  const wanted = blend(color, background);
  expect(near(c.color, wanted), `${where}: Farbe ${hexColor(c.color)}, erwartet ${hexColor(wanted)} (${color} auf ${background})`).toBe(true);
}

/** Wartet, bis eine Kapsel im Balken zu sehen ist, und gibt sie zurück. */
async function visibleCapsule(page: Page, locator: Locator): Promise<{ bar: NativeBar; capsule: Capsule }> {
  let found: { bar: NativeBar; capsule: Capsule } | null = null;
  await expect
    .poll(
      async () => {
        const bar = await nativeBar(locator);
        const c = await capsule(page, bar);
        found = c ? { bar, capsule: c } : null;
        return found !== null;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return found!;
}

/** Prüft einen Balken von Chromium in Ruhe: Breite, Greiffläche, Farbe. */
async function expectRestingBar(page: Page, locator: Locator, where: string): Promise<{ bar: NativeBar; capsule: Capsule }> {
  // Maus aus dem Weg, damit nichts als „darüber“ gilt.
  await page.mouse.move(1, 1);
  const found = await visibleCapsule(page, locator);
  // Greiffläche 11 px; Chromium legt den Balken auf ganze Gerätepixel, bei einem Element mit gebrochener Lage also bis
  // zu einem Gerätepixel schmaler oder breiter.
  expectPixels(found.bar.bar.width, SCROLLBAR.grip, found.capsule.scale, `${where}: Greiffläche`);
  expectThumbWidth(found.capsule, where);
  expectColor(found.capsule, SCROLLBAR.color, found.bar.background, where);
  return found;
}

/** Zustand des senkrechten Scrollbalkens im sichtbaren Terminal (DOM von xterm.js). */
async function terminalBar(page: Page) {
  return page.evaluate(() => {
    const bar = document.querySelector('.terminal-view:not([hidden]) .xterm-scrollable-element > .scrollbar.vertical');
    const slider = bar?.querySelector(':scope > .slider');
    if (!bar || !slider) return null;
    const before = getComputedStyle(slider, '::before');
    const r = bar.getBoundingClientRect();
    const s = slider.getBoundingClientRect();
    return {
      visible: bar.classList.contains('visible'),
      opacity: parseFloat(getComputedStyle(bar).opacity),
      bar: { x: r.x, y: r.y, width: r.width, height: r.height },
      slider: { x: s.x, y: s.y, width: s.width, height: s.height },
      sliderBackground: getComputedStyle(slider).backgroundColor,
      width: parseFloat(before.width),
      margins: [parseFloat(before.left), parseFloat(before.right)],
      radius: parseFloat(before.borderTopLeftRadius),
      color: before.backgroundColor,
    };
  });
}

/** `#rrggbbaa` als `rgba(…)`, wie getComputedStyle es liefert. */
function cssColor(color: string): string {
  const hex = (i: number) => parseInt(color.slice(i, i + 2), 16);
  const alpha = Math.round((hex(7) / 255) * 100) / 100;
  return `rgba(${hex(1)}, ${hex(3)}, ${hex(5)}, ${alpha})`;
}

describe('Scrollbalken ausserhalb von Monaco (Ticket 34)', () => {
  const tempDir = useTempDirs();

  /** Ein Git-Projekt mit vielen Dateien, alle seit dem Commit geändert, und einer langen Markdown-Datei. */
  async function launch(): Promise<{ codium: LaunchedApp; page: Page }> {
    const repo = createRepoWithRemote(tempDir(), PROJECT);
    for (let i = 1; i <= FILES; i++) fs.writeFileSync(path.join(repo.repo, fileName(i)), `shelf ${i}\n`);
    const chapters = Array.from({ length: 40 }, (_, i) => `## Aisle ${i + 1}\n\nPallets and crates for aisle ${i + 1}.\n`).join('\n');
    fs.writeFileSync(path.join(repo.repo, 'README.md'), `# Shelves\n\n${chapters}`);
    repo.run('add', '.');
    repo.run('commit', '-m', 'Regale');
    for (let i = 1; i <= FILES; i++) fs.appendFileSync(path.join(repo.repo, fileName(i)), 'restocked\n');
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: [repo.repo], recentProjects: [repo.repo] });
    const codium = await launchCodium({ dataRoot });
    const page = await codium.page(`${PROJECT} – Codium`);
    await treeItem(page, fileName(1)).waitFor({ timeout: 15_000 });
    return { codium, page };
  }

  it('Projektbaum: Kapsel 9 px, rund, ohne Spur, Farben in Ruhe und beim Darüberfahren, ohne Scrollen sichtbar, Ziehen scrollt', async () => {
    const { codium, page } = await launch();
    try {
      const tree = page.getByRole('tree', { name: 'Project Files' });
      // Ohne Scrollen sichtbar, auch nach einer Weile (nichts blendet aus).
      await page.mouse.move(1, 1);
      await page.waitForTimeout(1_500);
      const { bar, capsule: rest } = await expectRestingBar(page, tree, 'Projektbaum');
      expect(bar.scrollTop).toBe(0);
      // Ganz gerundet: Der Radius oben ist die halbe Breite, das Ende also halbrund. Nicht gescrollt liegt die Kapsel
      // mit dem Abstand zu den Enden unter dem oberen Ende des Balkens.
      expectPixels(rest.radius, SCROLLBAR.thumb / 2, rest.scale, 'Projektbaum: Radius oben');
      expectPixels(rest.topGap, SCROLLBAR.inset, rest.scale, 'Projektbaum: Abstand zum oberen Ende');
      // Keine sichtbare Spur: Ausserhalb der Kapsel sieht der Balken aus wie der Hintergrund.
      expect(rest.trackPixels, 'Projektbaum: Spur').toBe(0);

      // Darüberfahren: heller, gleich breit.
      await page.mouse.move(rest.center.x, rest.center.y, { steps: 4 });
      let hover: Capsule | null = null;
      await expect
        .poll(
          async () => {
            hover = await capsule(page, await nativeBar(tree));
            return hover !== null && near(hover.color, blend(SCROLLBAR.hoverColor, bar.background));
          },
          { timeout: 10_000 },
        )
        .toBe(true);
      expectThumbWidth(hover!, 'Projektbaum beim Darüberfahren');
      expectColor(hover!, SCROLLBAR.hoverColor, bar.background, 'Projektbaum beim Darüberfahren');

      // Ziehen: Der Baum scrollt mit.
      await page.mouse.down();
      await page.mouse.move(rest.center.x, rest.center.y + 150, { steps: 8 });
      await page.mouse.up();
      await expect.poll(async () => (await nativeBar(tree)).scrollTop, { timeout: 10_000 }).toBeGreaterThan(100);
    } finally {
      await codium.close();
    }
  });

  it('Änderungsansicht, Markdown-Vorschau, „Go to File“ und Terminal: Kapsel 9 px in der Farbe in Ruhe', async () => {
    const { codium, page } = await launch();
    try {
      // Änderungsansicht (Alt + 0) mit allen geänderten Dateien.
      await page.keyboard.press('Alt+0');
      const changes = page.getByRole('tree', { name: 'Changes' });
      await changes.getByRole('treeitem', { name: fileName(1), exact: true }).waitFor({ timeout: 15_000 });
      await expectRestingBar(page, changes.getByRole('treeitem', { name: fileName(1), exact: true }), 'Änderungsansicht');
      // Zurück zum Projektbaum (die Änderungsansicht teilt sich seinen Platz).
      await page.keyboard.press('Alt+1');

      // Markdown-Vorschau (öffnet geteilt neben dem Editor).
      await treeItem(page, 'README.md').dblclick();
      const preview = page.getByRole('document', { name: 'Markdown Preview' });
      await preview.getByRole('heading', { name: 'Aisle 40' }).waitFor({ timeout: 15_000 });
      await expectRestingBar(page, preview.getByRole('heading', { name: 'Shelves' }), 'Markdown-Vorschau');

      // „Go to File“ mit allen Regalen.
      await page.keyboard.press('Control+Shift+N');
      const popup = page.getByRole('dialog', { name: 'Go to File' });
      await popup.waitFor();
      await page.keyboard.type('shelf-');
      const results = popup.getByRole('listbox', { name: 'Go to File' });
      await expect.poll(() => results.getByRole('option').count(), { timeout: 10_000 }).toBeGreaterThan(20);
      await expectRestingBar(page, results.getByRole('option').first(), '„Go to File“');
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'detached' });

      // Terminal: Solange es nichts zu scrollen gibt, ist kein Balken zu sehen.
      await page.keyboard.press('Alt+F12');
      const rows = page.locator('.terminal-view:not([hidden]) .xterm-rows');
      await expect.poll(async () => (await rows.innerText()).replace(/\u00a0/g, ' '), { timeout: 15_000 }).toMatch(/>\s*$/m);
      let term = await terminalBar(page);
      expect(term).not.toBeNull();
      expect(term!.visible).toBe(false);
      // Viel Ausgabe: Der Balken erscheint und bleibt, auch ohne weiteres Scrollen.
      await page.keyboard.type('for /L %i in (1,1,80) do @echo crate %i');
      await page.keyboard.press('Enter');
      await expect.poll(async () => (await rows.innerText()).replace(/\u00a0/g, ' '), { timeout: 15_000 }).toContain('crate 80');
      await page.mouse.move(1, 1);
      await page.waitForTimeout(1_500);
      term = await terminalBar(page);
      expect(term!.visible).toBe(true);
      expect(term!.opacity).toBe(1);
      expect(term!.bar.width).toBeCloseTo(SCROLLBAR.grip, 1);
      expect(term!.slider.width).toBeCloseTo(SCROLLBAR.grip, 1);
      expect(term!.sliderBackground).toBe('rgba(0, 0, 0, 0)');
      expect(term!.width).toBe(SCROLLBAR.thumb);
      expect(term!.margins).toEqual([1, 1]);
      expect(term!.radius).toBeGreaterThanOrEqual(SCROLLBAR.thumb / 2);
      expect(term!.color).toBe(cssColor(SCROLLBAR.color));
      // Darüberfahren: heller.
      await page.mouse.move(term!.slider.x + term!.slider.width / 2, term!.slider.y + term!.slider.height / 2, { steps: 4 });
      await expect.poll(async () => (await terminalBar(page))!.color, { timeout: 10_000 }).toBe(cssColor(SCROLLBAR.hoverColor));
    } finally {
      await codium.close();
    }
  });
});

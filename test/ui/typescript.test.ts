// Teststelle 2: Sprachfunktionen für TypeScript in der echten App (Ticket 12), mit dem mitgelieferten nativen Server
// von TypeScript 7 (das Beispielprojekt hat kein eigenes TypeScript). Dazu der Hover-Text mit Markdown und die
// Bereinigung durch Monaco (Ticket 39).

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { EDITOR_SCROLLBAR_WIDTH } from '../../src/renderer/editor/theme';
import { launchCodium, prepareAppState } from '../support/launchApp';
import { useTempDirs } from '../support/tempDir';

const SHAPES = 'Shapes – Codium';
const SHAPE = 'export interface Shape {\n  area(): number;\n}\n\n/** Doubles a number. */\nexport function double(x: number): number {\n  return x * 2;\n}\n';
const MAIN = "import { double } from './shape.js';\n\nexport const four = double(2);\nexport const six = double(3);\n";
/**
 * Für den Hover-Text (Ticket 39): Markdown, das formatiert erscheinen soll, dazu HTML mit einem Ereignis-Attribut, ein
 * `javascript:`-Link und ein Link mit fremdem Schema, die Monaco entfernen muss. Leerzeilen trennen die Absätze, sonst
 * gälte der Rest als Teil des HTML-Blocks.
 */
const DOCUMENTED = [
  '/**',
  ' * Doubles **a number** with `x * 2`.',
  ' *',
  ' * <img src="missing.png" onerror="window.codiumXss = 1">',
  ' *',
  ' * Links: [Docs](https://example.invalid/docs), [Run](javascript:alert(1)), [Open](foo://bar).',
  ' */',
  'export function double(x: number): number {',
  '  return x * 2;',
  '}',
  '',
  'export const four = double(2);',
  '',
].join('\n');

function item(page: Page, name: string): Locator {
  return page.getByRole('tree', { name: 'Project Files' }).getByRole('treeitem', { name, exact: true });
}

async function activeTab(page: Page): Promise<string | null> {
  return page.locator('.editor-tab.active .editor-tab-name').first().textContent();
}

/** Mitte eines Wortes in der ersten Editorzeile, deren Text auf das Muster passt. */
async function wordAt(page: Page, text: string, lineText: RegExp): Promise<{ x: number; y: number }> {
  const box = await page.evaluate(
    ([w, source]) => {
      const pattern = new RegExp(source as string);
      const line = [...document.querySelectorAll<HTMLElement>('.editor-host .view-line')].find((l) => pattern.test(l.innerText.replace(/ /g, ' ')));
      if (!line) return null;
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const index = (node.textContent ?? '').indexOf(w as string);
        if (index < 0) continue;
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + (w as string).length);
        const r = range.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      return null;
    },
    [text, lineText.source] as const,
  );
  if (!box) throw new Error(`Wort nicht gefunden: ${text}`);
  return box;
}

async function ctrlClick(page: Page, text: string, lineText: RegExp): Promise<void> {
  const { x, y } = await wordAt(page, text, lineText);
  // Wie von Hand: Ctrl halten, über das Wort fahren (Monaco unterstreicht es, sobald es ein Ziel gibt), klicken.
  await page.mouse.move(x - 3, y);
  await page.keyboard.down('Control');
  await page.mouse.move(x, y, { steps: 3 });
  await page.waitForTimeout(400);
  await page.mouse.click(x, y);
  await page.keyboard.up('Control');
}

describe('TypeScript im Editor', () => {
  const tempDir = useTempDirs();

  it('springt mit Ctrl + Linksklick zur Definition, zeigt auf der Deklaration die Verwendungen, Alt + F7 füllt „Find“', async () => {
    const project = path.join(tempDir(), 'Shapes');
    fs.mkdirSync(project);
    fs.writeFileSync(path.join(project, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, target: 'es2022', module: 'nodenext' } }));
    fs.writeFileSync(path.join(project, 'shape.ts'), SHAPE);
    fs.writeFileSync(path.join(project, 'main.ts'), MAIN);
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: [project], recentProjects: [project] });
    const codium = await launchCodium({ dataRoot });
    try {
      const page = await codium.page(SHAPES);
      await item(page, 'main.ts').dblclick({ timeout: 15_000 });
      await page.locator('.editor-host .view-lines').waitFor();

      // Ctrl + Linksklick auf den Aufruf: shape.ts öffnet an der Definition. Der Server braucht beim ersten Mal etwas.
      await expect
        .poll(
          async () => {
            // Klickt nur, solange noch main.ts aktiv ist; der Sprung selbst kann einen Augenblick dauern.
            if ((await activeTab(page)) === 'main.ts') await ctrlClick(page, 'double', /four/).catch(() => {});
            await page.waitForTimeout(500);
            return activeTab(page);
          },
          { timeout: 30_000, interval: 500 },
        )
        .toBe('shape.ts');
      // Der Cursor steht auf dem Namen der Funktion (Zeile 6, Spalte 17).
      await expect.poll(() => page.getByLabel('Line and column').innerText()).toBe('6:17');

      // Ctrl + Linksklick auf die Deklaration selbst: die Verwendungen als Auswahl.
      const peek = page.locator('.editor-host .zone-widget .ref-tree');
      // Unter Last kann der erste Klick vor der Antwort des Servers kommen: wiederholen, bis die Auswahl da ist.
      await expect
        .poll(
          async () => {
            if ((await peek.count()) === 0) {
              await ctrlClick(page, 'double', /export function/).catch(() => {});
              // Nicht sofort wieder klicken: Ein zweiter Klick schlösse eine Auswahl, die gerade aufgeht.
              await peek.waitFor({ timeout: 3000 }).catch(() => {});
            }
            return peek.count();
          },
          { timeout: 30_000, interval: 500 },
        )
        .toBeGreaterThan(0);
      await expect.poll(() => peek.innerText()).toContain('main.ts');
      // Die Vorschau im Peek ist ein eingebetteter Editor mit eigenen Vorgaben (Rand 14 px); sie hat trotzdem dieselben
      // Scrollbalken wie der Code-Bereich (Ticket 28), auch nachdem sich der Editor darüber ändert (Schriftgrösse mit
      // Ctrl + Mausrad über dem Code).
      const previewBar = () =>
        page.evaluate(() => document.querySelector('.editor-host .zone-widget .preview .editor-scrollable > .scrollbar.vertical')?.getBoundingClientRect().width ?? null);
      await expect.poll(previewBar).toBe(EDITOR_SCROLLBAR_WIDTH);
      const code = (await page.locator('.editor-host').boundingBox())!;
      await page.mouse.move(code.x + 200, code.y + 20);
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -120);
      await page.keyboard.up('Control');
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.editor-host .view-line')!).fontSize)).toBe('14px');
      expect(await previewBar()).toBe(EDITOR_SCROLLBAR_WIDTH);
      await page.keyboard.press('Escape');

      // Alt + F7 auf der Deklaration: ein Reiter im Werkzeugfenster „Find“ mit den Verwendungen.
      const decl = await wordAt(page, 'double', /export function/);
      await page.mouse.click(decl.x, decl.y);
      await page.keyboard.press('Alt+F7');
      const find = page.getByRole('tablist', { name: 'Find Results' }).getByRole('tab', { name: 'Usages of double' });
      await find.waitFor({ timeout: 15_000 });
      const results = page.locator('section[aria-label="Find"]');
      await expect.poll(() => results.innerText()).toContain('main.ts');
      await expect.poll(() => results.innerText()).toContain('export const six = double(3);');
    } finally {
      await codium.close();
    }
  });

  it('zeigt beim Überfahren die Dokumentation formatiert; Monaco entfernt gefährliches HTML und fremde Links daraus', async () => {
    // Ticket 39: Monaco bereinigt Hover-Texte mit dem DOMPurify von Codium (umgelenkt in build.mjs) und seinen eigenen
    // Hooks daran. Codium gibt Hover-Texte ohne HTML weiter (`supportHtml: false`); Monaco lässt rohes HTML dann weg.
    const project = path.join(tempDir(), 'Shapes');
    fs.mkdirSync(project);
    fs.writeFileSync(path.join(project, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, target: 'es2022', module: 'nodenext' } }));
    fs.writeFileSync(path.join(project, 'main.ts'), DOCUMENTED);
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: [project], recentProjects: [project] });
    const codium = await launchCodium({ dataRoot });
    try {
      const page = await codium.page(SHAPES);
      await item(page, 'main.ts').dblclick({ timeout: 15_000 });
      await page.locator('.editor-host .view-lines').waitFor();

      // Mit der Maus über den Aufruf fahren. Der Server braucht beim ersten Mal etwas: wiederholen, bis der Text da ist.
      const hover = page.locator('.monaco-hover .markdown-hover').filter({ hasText: 'Doubles' });
      await expect
        .poll(
          async () => {
            if ((await hover.count()) === 0) {
              const { x, y } = await wordAt(page, 'double', /four/);
              await page.mouse.move(x, y + 60);
              await page.mouse.move(x, y, { steps: 3 });
              await hover.first().waitFor({ timeout: 3000 }).catch(() => {});
            }
            return hover.count();
          },
          { timeout: 30_000, interval: 500 },
        )
        .toBeGreaterThan(0);

      const shown = await hover.first().evaluate((root) => {
        const elements = [...root.querySelectorAll('*')];
        const attributes = elements.flatMap((e) => [...e.attributes].map((a) => ({ where: `${e.tagName.toLowerCase()} ${a.name}`, name: a.name, value: a.value })));
        return {
          text: root.textContent ?? '',
          strong: [...root.querySelectorAll('strong')].map((e) => e.textContent),
          code: [...root.querySelectorAll('code')].map((e) => e.textContent),
          links: [...root.querySelectorAll('a')].map((a) => ({ text: a.textContent, dataHref: a.getAttribute('data-href') })),
          images: root.querySelectorAll('img').length,
          handlers: attributes.filter((a) => /^on/i.test(a.name)).map((a) => a.where),
          scriptUrls: attributes.filter((a) => /javascript:|foo:/i.test(a.value)).map((a) => a.where),
        };
      });
      // Markdown erscheint formatiert, ein Web-Link bleibt ein Link (Monaco öffnet ihn über data-href).
      expect(shown.strong).toContain('a number');
      expect(shown.code).toContain('x * 2');
      expect(shown.links).toEqual([{ text: 'Docs', dataHref: 'https://example.invalid/docs' }]);
      // Der `javascript:`-Link und der mit fremdem Schema sind nur noch Text. Das fremde Schema lässt DOMPurify mit
      // Monacos Einstellungen durch; es entfernt Monacos Hook `afterSanitizeAttributes`, der also weiter greift.
      expect(shown.text).toContain('Run');
      expect(shown.text).toContain('Open');
      expect(shown.scriptUrls).toEqual([]);
      // Kein Bild, kein Ereignis-Attribut, und nichts davon lief.
      expect(shown.images).toBe(0);
      expect(shown.handlers).toEqual([]);
      expect(await page.evaluate(() => (window as unknown as { codiumXss?: number }).codiumXss)).toBeUndefined();
    } finally {
      await codium.close();
    }
  });
});

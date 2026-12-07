// Teststelle 2: viele Tabs im Terminal und viele Trefferlisten in „Find“ (Ticket 41). Die Leiste scrollt, Titel bleiben
// einzeilig, und Titel des Werkzeugfensters, „+“ und „Hide“ bleiben sichtbar. Shell ist cmd (stellt das Testgerüst ein).

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { launchCodium, prepareAppState, type LaunchedApp } from '../support/launchApp';
import { useTempDirs } from '../support/tempDir';

const ALPHA = 'Alpha – Codium';

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const tabList = (page: Page, name: string) => page.getByRole('tablist', { name, exact: true });
const tab = (page: Page, list: string, name: string) => tabList(page, list).getByRole('tab', { name, exact: true });
const activeTab = (page: Page, list: string) => tabList(page, list).locator('[role="tab"][aria-selected="true"]').getAttribute('aria-label');
const scrollLeft = (page: Page, list: string) => tabList(page, list).evaluate((el) => el.scrollLeft);

/** Ob ein Tab ganz in seiner Leiste zu sehen ist (auf einen Bildpunkt genau). */
function inView(target: Locator): Promise<boolean> {
  return target.evaluate((el) => {
    const list = el.parentElement!.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return box.left >= list.left - 1 && box.right <= list.right + 1;
  });
}

/** Der Kopf eines Werkzeugfensters ist so hoch wie immer und liegt ganz im Fenster, ebenso alles, was immer sichtbar ist. */
async function expectHeader(page: Page, name: string, list: string, buttons: string[]): Promise<void> {
  const header = region(page, name).locator('.tool-window-header');
  const box = (await header.boundingBox())!;
  const width = await page.evaluate(() => window.innerWidth);
  expect(box.height).toBeCloseTo(32, 0);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
  const visible: Array<[string, Locator]> = [
    ['Titel', header.locator('.tool-window-title')],
    ['Leiste', tabList(page, list)],
    ...buttons.map((b): [string, Locator] => [b, header.getByRole('button', { name: b, exact: true })]),
  ];
  const boxes: Array<{ what: string; left: number; right: number }> = [];
  for (const [what, target] of visible) {
    const b = (await target.boundingBox())!;
    expect(b.x, what).toBeGreaterThanOrEqual(box.x);
    expect(b.x + b.width, what).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(b.y, what).toBeGreaterThanOrEqual(box.y - 0.5);
    expect(b.y + b.height, what).toBeLessThanOrEqual(box.y + box.height + 0.5);
    boxes.push({ what, left: b.x, right: b.x + b.width });
  }
  // In dieser Reihenfolge nebeneinander, ohne Überdeckung.
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].left, `${boxes[i].what} nach ${boxes[i - 1].what}`).toBeGreaterThanOrEqual(boxes[i - 1].right - 0.5);
  // Jeder Titel steht auf einer Zeile: Alle Tabs sind gleich hoch, so hoch wie eine Zeile mit ihrem Rand.
  const heights = await tabList(page, list).getByRole('tab').evaluateAll((tabs) => tabs.map((t) => t.getBoundingClientRect().height));
  expect(Math.max(...heights)).toBeLessThan(28);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.5);
}

/** Dreht das Mausrad über der Leiste. */
async function wheel(page: Page, list: string, deltaY: number): Promise<void> {
  const box = (await tabList(page, list).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, deltaY);
}

describe('Viele Tabs in Werkzeugfenstern', () => {
  const tempDir = useTempDirs();

  async function launch(files: Record<string, string>): Promise<{ codium: LaunchedApp; page: Page }> {
    const alpha = path.join(tempDir(), 'Alpha');
    fs.mkdirSync(alpha);
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(alpha, name), content);
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: [alpha], recentProjects: [alpha] });
    const codium = await launchCodium({ dataRoot });
    try {
      const page = await codium.page(ALPHA);
      await page.getByRole('tree', { name: 'Project Files' }).getByRole('treeitem', { name: 'Alpha', exact: true }).waitFor({ timeout: 15_000 });
      return { codium, page };
    } catch (err) {
      await codium.close();
      throw err;
    }
  }

  async function withApp(codium: LaunchedApp, body: () => Promise<void>): Promise<void> {
    try {
      await body();
    } finally {
      await codium.close();
    }
  }

  it('Terminal: 30 Tabs scrollen, „+“ und „Hide“ bleiben, der neue Tab ist zu sehen, der Pfeil führt zu jedem', async () => {
    const { codium, page } = await launch({ 'notes.txt': 'hello\n' });
    await withApp(codium, async () => {
      const list = 'Terminals';
      const all = page.getByRole('menu', { name: 'All Tabs' });
      const arrow = region(page, 'Terminal').getByRole('button', { name: 'Show All Tabs' });
      await page.getByRole('navigation').getByRole('button', { name: 'Terminal', exact: true }).click();
      await tab(page, list, 'Local').waitFor();
      // Ein Tab: kein Pfeil, und „+“ steht gleich rechts davon.
      await expectHeader(page, 'Terminal', list, ['New Terminal', 'Hide']);
      expect(await arrow.count()).toBe(0);

      const plus = page.getByRole('button', { name: 'New Terminal' });
      for (let n = 2; n <= 30; n++) {
        await plus.click();
        await tab(page, list, `Local (${n})`).waitFor();
        // Nach jedem „+“ ist der neue Tab ganz zu sehen, auch bei dem, mit dem der Pfeil dazukommt und die Leiste schmaler wird.
        await expect.poll(() => inView(tab(page, list, `Local (${n})`)), { message: `Local (${n})` }).toBe(true);
      }
      expect(await tabList(page, list).evaluate((el) => el.scrollWidth > el.clientWidth + 500)).toBe(true);
      await expectHeader(page, 'Terminal', list, ['New Terminal', 'Show All Tabs', 'Hide']);
      expect(await activeTab(page, list)).toBe('Local (30)');
      expect(await inView(tab(page, list, 'Local'))).toBe(false);

      // Das Mausrad scrollt waagrecht, in beide Richtungen; die Auswahl bleibt.
      const end = await scrollLeft(page, list);
      await wheel(page, list, -400);
      await expect.poll(() => scrollLeft(page, list)).toBeLessThan(end - 300);
      await wheel(page, list, -5000);
      await expect.poll(() => scrollLeft(page, list)).toBe(0);
      expect(await inView(tab(page, list, 'Local'))).toBe(true);
      expect(await activeTab(page, list)).toBe('Local (30)');

      // Der Pfeil listet alle; ein Klick wählt einen verdeckten Tab, zeigt ihn und gibt dem Terminal den Fokus.
      await arrow.click();
      await all.waitFor();
      expect(await all.getByRole('menuitem').count()).toBe(30);
      await all.getByRole('menuitem', { name: 'Local (17)', exact: true }).click();
      await expect.poll(() => activeTab(page, list)).toBe('Local (17)');
      await expect.poll(() => inView(tab(page, list, 'Local (17)'))).toBe(true);
      await expect.poll(() => page.evaluate(() => document.activeElement?.closest('.terminal-view') != null)).toBe(true);

      // Schliesst der aktive Tab, ist der nächste aktiv und zu sehen; das Kreuz eines anderen Tabs wählt ihn nicht aus.
      await page.getByRole('button', { name: 'Close Local (17)', exact: true }).click();
      await expect.poll(() => activeTab(page, list)).toBe('Local (18)');
      expect(await inView(tab(page, list, 'Local (18)'))).toBe(true);
      await page.getByRole('button', { name: 'Close Local (20)', exact: true }).click();
      await expect.poll(() => tab(page, list, 'Local (20)').count()).toBe(0);
      expect(await activeTab(page, list)).toBe('Local (18)');

      // Links verdeckt bis auf das Kreuz: Es trifft trotzdem. Würde der Druck den Tab auswählen, rutschte es unter der Maus weg.
      const cut = tab(page, list, 'Local (5)');
      await cut.evaluate((el) => {
        const listBox = el.parentElement!.getBoundingClientRect();
        el.parentElement!.scrollLeft += el.querySelector('button')!.getBoundingClientRect().left - listBox.left - 1;
      });
      expect(await inView(cut)).toBe(false);
      const close = (await cut.getByRole('button').boundingBox())!;
      await page.mouse.click(close.x + close.width / 2, close.y + close.height / 2);
      await expect.poll(() => cut.count()).toBe(0);
      expect(await activeTab(page, list)).toBe('Local (18)');
      await tab(page, list, 'Local (28)').evaluate((el) => el.scrollIntoView({ inline: 'nearest' }));
      const middle = (await tab(page, list, 'Local (28)').boundingBox())!;
      await page.mouse.click(middle.x + 12, middle.y + middle.height / 2, { button: 'middle' });
      await expect.poll(() => tab(page, list, 'Local (28)').count()).toBe(0);

      // Verborgen und wieder gezeigt: Verborgen vergisst die Leiste, wie weit sie gescrollt war; der aktive Tab ist trotzdem
      // zu sehen, ebenso einer, der mit „Open in Terminal“ dazukommt.
      await region(page, 'Terminal').getByRole('button', { name: 'Hide' }).click();
      await page.getByRole('navigation').getByRole('button', { name: 'Terminal', exact: true }).click();
      await tabList(page, list).waitFor();
      expect(await activeTab(page, list)).toBe('Local (18)');
      await expect.poll(() => inView(tab(page, list, 'Local (18)'))).toBe(true);
      await region(page, 'Terminal').getByRole('button', { name: 'Hide' }).click();
      await page.getByRole('treeitem', { name: 'Alpha', exact: true }).click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Open in Terminal' }).click();
      await expect.poll(() => activeTab(page, list)).not.toBe('Local (18)');
      await expect.poll(() => inView(tabList(page, list).locator('[aria-selected="true"]'))).toBe(true);
      await expectHeader(page, 'Terminal', list, ['New Terminal', 'Show All Tabs', 'Hide']);
    });
  });

  it('Terminal: ein langer Name wird mit „…“ gekürzt, der Tooltip zeigt ihn ganz; wenige Tabs brauchen keinen Pfeil', async () => {
    const { codium, page } = await launch({ 'notes.txt': 'hello\n' });
    await withApp(codium, async () => {
      const list = 'Terminals';
      const long = 'Entwicklungsserver der Bestellverwaltung mit Debug-Port und Zeitmessung';
      await page.getByRole('navigation').getByRole('button', { name: 'Terminal', exact: true }).click();
      await tab(page, list, 'Local').dblclick();
      await page.getByRole('textbox', { name: 'Rename Terminal' }).fill(long);
      await page.keyboard.press('Enter');
      const renamed = tab(page, list, long);
      await renamed.waitFor();
      expect(await renamed.getAttribute('title')).toBe(long);
      const title = renamed.locator('.find-tab-title');
      expect(await title.evaluate((el) => [el.scrollWidth > el.clientWidth, getComputedStyle(el).textOverflow])).toEqual([true, 'ellipsis']);
      expect((await renamed.boundingBox())!.width).toBeLessThanOrEqual(240.5);
      expect(await region(page, 'Terminal').getByRole('button', { name: 'Show All Tabs' }).count()).toBe(0);
      await expectHeader(page, 'Terminal', list, ['New Terminal', 'Hide']);
    });
  });

  it('„Find“: viele Trefferlisten scrollen, der Kopf bleibt im Fenster, der Pfeil führt zu jeder', async () => {
    const queries = Array.from({ length: 16 }, (_, i) => `suchbegriff nummer ${String(i + 1).padStart(2, '0')}`);
    const { codium, page } = await launch({ 'notes.txt': `${queries.join('\n')}\n` });
    await withApp(codium, async () => {
      const list = 'Find Results';
      await page.getByRole('treeitem', { name: 'Alpha', exact: true }).click();
      for (const query of queries) {
        await page.keyboard.press('Control+Shift+F');
        const popup = page.getByRole('dialog', { name: 'Find in Files' });
        await popup.waitFor();
        await popup.getByRole('textbox', { name: 'Search text' }).fill(query);
        await expect.poll(() => popup.getByRole('listbox', { name: 'Search Results' }).getByRole('option').allInnerTexts(), { timeout: 10_000 }).toEqual([expect.stringContaining(query)]);
        await popup.getByRole('button', { name: 'Open in Find Window' }).click();
        await tab(page, list, query).waitFor();
        await expect.poll(() => inView(tab(page, list, query)), { message: query }).toBe(true);
      }
      await expectHeader(page, 'Find', list, ['Show All Tabs', 'Hide']);
      await wheel(page, list, -5000);
      await expect.poll(() => scrollLeft(page, list)).toBe(0);
      await region(page, 'Find').getByRole('button', { name: 'Show All Tabs' }).click();
      await page.getByRole('menu', { name: 'All Tabs' }).getByRole('menuitem', { name: queries[9] }).click();
      await expect.poll(() => activeTab(page, list)).toBe(queries[9]);
      await expect.poll(() => inView(tab(page, list, queries[9]))).toBe(true);
      expect(await region(page, 'Find').locator('.find-match-row').innerText()).toContain(queries[9]);
    });
  });
});

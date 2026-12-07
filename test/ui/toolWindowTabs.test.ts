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

  /** Öffnet das Terminal mit `count` Tabs; der letzte ist aktiv. */
  async function openTerminals(page: Page, count: number): Promise<void> {
    await page.getByRole('navigation').getByRole('button', { name: 'Terminal', exact: true }).click();
    await tab(page, 'Terminals', 'Local').waitFor();
    for (let n = 2; n <= count; n++) {
      await page.getByRole('button', { name: 'New Terminal' }).click();
      await tab(page, 'Terminals', `Local (${n})`).waitFor();
    }
    await expect.poll(() => inView(tab(page, 'Terminals', `Local (${count})`))).toBe(true);
  }

  const inTerminal = (page: Page) => page.evaluate(() => document.activeElement?.closest('.terminal-view:not([hidden])') != null);

  it('Terminal: Nach dem Kreuz, einem Klick auf einen Tab und dem Pfeil liegt der Fokus im aktiven Terminal (Review)', async () => {
    const { codium, page } = await launch({ 'notes.txt': 'hello\n' });
    await withApp(codium, async () => {
      const list = 'Terminals';
      await openTerminals(page, 16);
      await expect.poll(() => inTerminal(page)).toBe(true);
      // Das Kreuz eines anderen Tabs: Man tippt im aktiven Terminal einfach weiter.
      await page.getByRole('button', { name: 'Close Local (14)', exact: true }).click();
      await expect.poll(() => tab(page, list, 'Local (14)').count()).toBe(0);
      await page.waitForTimeout(200);
      expect(await inTerminal(page)).toBe(true);
      // Der Mittelklick auf das Kreuz schliesst ebenfalls, ohne das eigene Scrollen von Chromium zu beginnen.
      await page.getByRole('button', { name: 'Close Local (13)', exact: true }).click({ button: 'middle' });
      await expect.poll(() => tab(page, list, 'Local (13)').count()).toBe(0);
      expect(await inTerminal(page)).toBe(true);
      // Ein Klick auf einen Tab, auch auf den schon aktiven.
      await tab(page, list, 'Local (15)').click();
      await expect.poll(() => activeTab(page, list)).toBe('Local (15)');
      await page.waitForTimeout(200);
      expect(await inTerminal(page)).toBe(true);
      await tab(page, list, 'Local (15)').click();
      await page.waitForTimeout(200);
      expect(await inTerminal(page)).toBe(true);

      // Auch wenn er vorher woanders lag, hier im Dateibaum.
      await page.keyboard.press('Alt+1');
      await expect.poll(() => inTerminal(page)).toBe(false);
      await tab(page, list, 'Local (15)').click();
      await expect.poll(() => inTerminal(page)).toBe(true);

      const arrow = region(page, 'Terminal').getByRole('button', { name: 'Show All Tabs' });
      const all = page.getByRole('menu', { name: 'All Tabs' });
      // Escape und die Wahl des schon aktiven Tabs.
      await arrow.click();
      await all.waitFor();
      expect(await arrow.getAttribute('aria-expanded')).toBe('true');
      await page.keyboard.press('Escape');
      await all.waitFor({ state: 'detached' });
      await expect.poll(() => inTerminal(page)).toBe(true);
      await arrow.click();
      await all.getByRole('menuitem', { name: 'Local (15)', exact: true }).click();
      await expect.poll(() => inTerminal(page)).toBe(true);
      // Ein zweiter Klick auf den Pfeil schliesst die Liste wieder; sie liegt nicht über ihm.
      await arrow.click();
      await all.waitFor();
      const [arrowBox, menuBox] = [(await arrow.boundingBox())!, (await all.boundingBox())!];
      expect(menuBox.y + menuBox.height <= arrowBox.y || menuBox.y >= arrowBox.y + arrowBox.height).toBe(true);
      await page.mouse.click(arrowBox.x + arrowBox.width / 2, arrowBox.y + arrowBox.height / 2);
      await all.waitFor({ state: 'detached' });
      expect(await arrow.getAttribute('aria-expanded')).toBe('false');
      // Ein Kürzel bei offener Liste: Der Fokus geht dorthin, wo das Kürzel ihn will.
      await arrow.click();
      await all.waitFor();
      await page.keyboard.press('Alt+1');
      await all.waitFor({ state: 'detached' });
      await page.waitForTimeout(200);
      expect(await page.evaluate(() => document.activeElement?.closest('.file-tree, [aria-label="Project"]') != null)).toBe(true);
    });
  });

  it('Terminal: Ein Doppelklick auf einen angeschnittenen Tab benennt um und trifft nie das Kreuz; Aufräumen springt nicht (Review)', async () => {
    const { codium, page } = await launch({ 'notes.txt': 'hello\n' });
    await withApp(codium, async () => {
      const list = 'Terminals';
      await openTerminals(page, 20);
      // „Local (16)“ rechts bis auf 25 px anschneiden. Der erste Klick wählt ihn und scrollt ihn ins Bild; unter der Maus liegt
      // danach sein Kreuz.
      const cut = tab(page, list, 'Local (16)');
      await cut.evaluate((el) => {
        const listEl = el.parentElement!;
        listEl.scrollLeft += el.getBoundingClientRect().left - (listEl.getBoundingClientRect().right - 25);
      });
      const strip = (await tabList(page, list).boundingBox())!;
      expect(strip.x + strip.width - (await cut.boundingBox())!.x).toBeCloseTo(25, 0);
      const count = await tabList(page, list).getByRole('tab').count();
      const [x, y] = [strip.x + strip.width - 12, strip.y + strip.height / 2];
      await page.mouse.dblclick(x, y);
      const rename = page.getByRole('textbox', { name: 'Rename Terminal' });
      await rename.waitFor();
      expect(await rename.inputValue()).toBe('Local (16)');
      expect(await tabList(page, list).getByRole('tab').count()).toBe(count);
      await page.keyboard.press('Escape');
      await rename.waitFor({ state: 'detached' });

      // Schnell hintereinander an derselben Stelle auf das Kreuz: Das schliesst zwei Tabs, wie gewollt.
      const close = (await page.getByRole('button', { name: 'Close Local (12)', exact: true }).boundingBox())!;
      await page.mouse.dblclick(close.x + close.width / 2, close.y + close.height / 2);
      await expect.poll(() => tabList(page, list).getByRole('tab').count()).toBe(count - 2);

      // Aktiv ist der letzte Tab, aufgeräumt wird am Anfang: Die Leiste bleibt, wo der Nutzer sie hingescrollt hat.
      await tab(page, list, 'Local (20)').evaluate((el) => el.scrollIntoView());
      await tab(page, list, 'Local (20)').click();
      await wheel(page, list, -5000);
      await expect.poll(() => scrollLeft(page, list)).toBe(0);
      for (const name of ['Local (2)', 'Local (3)']) {
        await page.getByRole('button', { name: `Close ${name}`, exact: true }).click();
        await expect.poll(() => tab(page, list, name).count()).toBe(0);
        await page.waitForTimeout(150);
        expect(await scrollLeft(page, list), name).toBe(0);
      }
      // Ein neuer Tab ist trotzdem gleich zu sehen.
      await page.getByRole('button', { name: 'New Terminal' }).click();
      await expect.poll(() => inView(tabList(page, list).locator('[aria-selected="true"]'))).toBe(true);
      expect(await scrollLeft(page, list)).toBeGreaterThan(0);

      // Wird das Fenster schmaler, bleibt der aktive Tab zu sehen, wenn er es vorher war.
      await codium.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(900, 780));
      await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThan(950);
      await expect.poll(() => inView(tabList(page, list).locator('[aria-selected="true"]'))).toBe(true);
      await expectHeader(page, 'Terminal', list, ['New Terminal', 'Show All Tabs', 'Hide']);
    });
  });

  it('Terminal: Die Liste aller Tabs lässt sich mit der Tastatur bedienen und hält lange Namen aus (Review)', async () => {
    const { codium, page } = await launch({ 'notes.txt': 'hello\n' });
    await withApp(codium, async () => {
      const list = 'Terminals';
      await openTerminals(page, 30);
      const long = 'org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration';
      await tab(page, list, 'Local (30)').dblclick();
      await page.getByRole('textbox', { name: 'Rename Terminal' }).fill(long);
      await page.keyboard.press('Enter');
      await tab(page, list, long).waitFor();
      const arrow = region(page, 'Terminal').getByRole('button', { name: 'Show All Tabs' });
      const all = page.getByRole('menu', { name: 'All Tabs' });
      await arrow.focus();
      await page.keyboard.press('Enter');
      await all.waitFor();
      expect(await all.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      // Mit der Tastatur geöffnet, ist der erste Eintrag hervorgehoben; nach oben geht es zum letzten, und er kommt ins Bild.
      const highlighted = all.locator('.menu-item.highlighted');
      expect(await highlighted.innerText()).toBe('Local');
      await page.keyboard.press('ArrowUp');
      await expect.poll(() => highlighted.innerText()).toBe(long);
      expect(
        await highlighted.evaluate((el) => {
          const menu = el.closest('[role="menu"]')!.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return box.top >= menu.top - 1 && box.bottom <= menu.bottom + 1;
        }),
      ).toBe(true);
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      await expect.poll(() => activeTab(page, list)).toBe('Local (27)');
      await expect.poll(() => inTerminal(page)).toBe(true);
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
      // Die Fläche ist höchstens 240 px breit; der Abstand zum nächsten Tab (Ticket 42) kommt dazu.
      const face = await renamed.evaluate((el) => Number.parseFloat(getComputedStyle(el, '::before').width));
      expect(face).toBeCloseTo(240, 0);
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
      // Der Fokus liegt in der neuen Trefferliste: Enter öffnet die Fundstelle (Review).
      const inResults = () => page.evaluate(() => document.activeElement?.className === 'find-results');
      await expect.poll(inResults).toBe(true);
      // Ebenso nach einem Klick auf einen Reiter, wenn der Fokus vorher woanders lag.
      await page.keyboard.press('Alt+1');
      await expect.poll(inResults).toBe(false);
      await tab(page, list, queries[8]).click();
      await expect.poll(() => activeTab(page, list)).toBe(queries[8]);
      await expect.poll(inResults).toBe(true);
    });
  });
});

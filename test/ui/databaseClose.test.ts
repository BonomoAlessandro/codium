// Teststelle 2: Rückfrage beim Schliessen des Fensters und bei „Exit“ mit offenen Änderungen in einer Tabelle (Ticket 38),
// gegen ein PostgreSQL aus embedded-postgres auf einem Zufallsport. Dazu eine Oberfläche, die hängt oder abgestürzt ist.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { launchCodium, prepareAppState, readAppState, type LaunchedApp } from '../support/launchApp';
import { PG_DATABASE, PG_PASSWORD, PG_USER, startPostgres, type TestPostgres } from '../support/postgres';
import { useTempDirs } from '../support/tempDir';

const SHOP = 'Shop – Codium';
const OTHER = 'Other – Codium';
const THIRD = 'Third – Codium';
const FOURTH = 'Fourth – Codium';

function node(page: Page, name: string): Locator {
  return page.getByRole('tree', { name: 'Database' }).getByRole('treeitem', { name, exact: true });
}

function cell(page: Page, column: string, row: number): Locator {
  return page.getByRole('grid', { name: 'store.items' }).getByRole('gridcell', { name: `${column} ${row}`, exact: true });
}

describe('Schliessen mit offenen Tabellen-Änderungen', () => {
  const tempDir = useTempDirs();
  let server: TestPostgres;

  beforeAll(async () => {
    server = await startPostgres();
  });

  afterAll(async () => {
    await server?.stop();
    if (server) expect(server.processes()).toBe(0);
  });

  beforeEach(async () => {
    await server.sql(`
      DROP SCHEMA IF EXISTS store CASCADE;
      CREATE SCHEMA store;
      CREATE TABLE store.items (id int PRIMARY KEY, name text, note text);
      INSERT INTO store.items (id, name) SELECT g, 'item ' || g FROM generate_series(1, 5) g;
      UPDATE store.items SET note = repeat('lang ', 1000) WHERE id = 2;
    `);
  });

  /** Legt in einem Projektfenster eine Verbindung an (über den Dialog) und öffnet die Tabelle store.items. */
  async function openTable(page: Page): Promise<void> {
    await page.getByRole('navigation').getByRole('button', { name: 'Database', exact: true }).click({ timeout: 15_000 });
    await page.getByRole('button', { name: 'New Connection' }).click();
    const dialog = page.getByRole('dialog', { name: 'New Connection' });
    await dialog.getByLabel('Name', { exact: true }).fill('Shop DB');
    await dialog.getByLabel('Host', { exact: true }).fill('127.0.0.1');
    await dialog.getByLabel('Port', { exact: true }).fill(String(server.port));
    await dialog.getByLabel('Database', { exact: true }).fill(PG_DATABASE);
    await dialog.getByLabel('User', { exact: true }).fill(PG_USER);
    await dialog.getByLabel('Password', { exact: true }).fill(PG_PASSWORD);
    await dialog.getByRole('button', { name: 'OK' }).click();
    await dialog.waitFor({ state: 'detached' });
    await node(page, 'Shop DB').dblclick();
    await node(page, PG_DATABASE).dblclick();
    await node(page, 'store').dblclick({ timeout: 20_000 });
    await node(page, 'items').dblclick({ timeout: 20_000 });
    await expect.poll(() => cell(page, 'name', 1).innerText(), { timeout: 20_000 }).toBe('item 1');
  }

  /** Startet Codium mit „Shop“ und den anderen Projekten und öffnet in „Shop“ die Tabelle store.items. */
  async function openItems(others = ['Other']): Promise<{ codium: LaunchedApp; page: Page; dataRoot: string; projects: string[] }> {
    const root = tempDir();
    const projects = [...others, 'Shop'].map((name) => path.join(root, name));
    for (const project of projects) fs.mkdirSync(project);
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: projects, recentProjects: projects });
    const codium = await launchCodium({ dataRoot });
    try {
      const page = await codium.page(SHOP);
      await openTable(page);
      return { codium, page, dataRoot, projects };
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

  /** Schliesst ein Fenster so, wie das Kreuz, Alt + F4 und die Taskleiste es tun (Ereignis `close`). */
  const closeWindow = (codium: LaunchedApp, title: string) =>
    codium.app.evaluate(({ BrowserWindow }, wanted) => {
      BrowserWindow.getAllWindows()
        .find((w) => !w.isDestroyed() && w.getTitle() === wanted)
        ?.close();
    }, title);

  async function editName(page: Page, row: number, value: string): Promise<void> {
    await cell(page, 'name', row).dblclick();
    await cell(page, 'name', row).locator('input').fill(value);
    await cell(page, 'name', row).locator('input').press('Enter');
    await expect.poll(() => cell(page, 'name', row).getAttribute('class')).toContain('changed');
  }

  async function exitFrom(page: Page, project: string): Promise<void> {
    await page.getByRole('button', { name: project, exact: true }).click();
    await page.getByRole('menuitem', { name: 'Exit' }).click();
  }

  const nameOf = async (id: number) => (await server.sql('SELECT name FROM store.items WHERE id = $1', [id])).rows[0].name as string;

  it('das Kreuz fragt mit dem Namen der Tabelle; „Cancel“ behält Fenster und Änderung, „Discard and Close“ schliesst', async () => {
    const { codium, page } = await openItems();
    await withApp(codium, async () => {
      // Das andere Fenster hat nichts offen: Es schliesst ohne Frage und ohne spürbare Verzögerung.
      const started = Date.now();
      await closeWindow(codium, OTHER);
      await expect.poll(() => codium.windowTitles(), { timeout: 10_000 }).toEqual([SHOP]);
      expect(Date.now() - started).toBeLessThan(2000);

      await editName(page, 1, 'geändert');
      await closeWindow(codium, SHOP);
      const question = page.getByRole('dialog', { name: 'Close Window' });
      await question.waitFor();
      expect(await question.getByRole('listitem').allInnerTexts()).toEqual(['store.items']);
      expect(await question.getByRole('button', { name: 'Cancel' }).evaluate((el) => el === document.activeElement)).toBe(true);
      const shop = await codium.windowId(SHOP);
      expect((await codium.recorded()).filter((e) => e.kind === 'window-focused').at(-1)).toMatchObject({ detail: { windowId: shop } });
      // Noch einmal das Kreuz: keine zweite Frage, und auf die Antwort wartet Codium länger als die Frist von 3 s.
      await closeWindow(codium, SHOP);
      await page.waitForTimeout(4000);
      expect(await page.getByRole('dialog').count()).toBe(1);
      await page.keyboard.press('Enter');
      await question.waitFor({ state: 'detached' });
      expect(await codium.windowTitles()).toEqual([SHOP]);
      expect(await cell(page, 'name', 1).innerText()).toBe('geändert');
      expect(await cell(page, 'name', 1).getAttribute('class')).toContain('changed');

      // Das letzte Fenster: Mit „Discard and Close“ endet Codium, und in der Datenbank steht der alte Wert.
      await closeWindow(codium, SHOP);
      await question.getByRole('button', { name: 'Discard and Close' }).click();
      await codium.exited();
      expect(await nameOf(1)).toBe('item 1');
    });
  });

  it('„Exit“ aus einem anderen Fenster fragt im Fenster mit der Änderung; Abbrechen schliesst keines', async () => {
    const { codium, page } = await openItems();
    await withApp(codium, async () => {
      await editName(page, 2, 'offen');
      const other = await codium.page(OTHER);
      await exitFrom(other, 'Other');
      const question = page.getByRole('dialog', { name: 'Exit' });
      await question.waitFor();
      expect(await question.getByRole('listitem').allInnerTexts()).toEqual(['store.items']);
      expect(await other.getByRole('dialog').count()).toBe(0);
      const shop = await codium.windowId(SHOP);
      expect((await codium.recorded()).filter((e) => e.kind === 'window-focused').at(-1)).toMatchObject({ detail: { windowId: shop } });
      await question.getByRole('button', { name: 'Cancel' }).click();
      await question.waitFor({ state: 'detached' });
      await page.waitForTimeout(500);
      expect(await codium.windowTitles()).toEqual([OTHER, SHOP]);
      expect(await cell(page, 'name', 2).innerText()).toBe('offen');

      // Erst das Kreuz, dann „Exit“ aus dem anderen Fenster: Dieselbe Frage gilt jetzt dem Beenden und sagt das auch.
      await closeWindow(codium, SHOP);
      await page.getByRole('dialog', { name: 'Close Window' }).waitFor();
      await exitFrom(other, 'Other');
      await question.waitFor();
      expect(await page.getByRole('dialog').count()).toBe(1);
      await question.getByRole('button', { name: 'Discard and Exit' }).click();
      await codium.exited();
      expect(await nameOf(2)).toBe('item 2');
    });
  });

  it('eine Zustimmung bei „Exit“ gilt nur für vorher: Was danach im selben Fenster entsteht, wird noch einmal gefragt', async () => {
    const { codium, page } = await openItems();
    await withApp(codium, async () => {
      const other = await codium.page(OTHER);
      await openTable(other);
      await editName(page, 1, 'eins');
      await editName(other, 2, 'zwei');
      await exitFrom(page, 'Shop');
      const inShop = page.getByRole('dialog', { name: 'Exit' });
      const inOther = other.getByRole('dialog', { name: 'Exit' });
      await inShop.getByRole('button', { name: 'Discard and Exit' }).click();
      await inOther.waitFor();
      expect(await inShop.count()).toBe(0);
      await editName(page, 3, 'drei');
      await inOther.getByRole('button', { name: 'Discard and Exit' }).click();
      await inShop.waitFor();
      await inShop.getByRole('button', { name: 'Cancel' }).click();
      await page.waitForTimeout(500);
      expect(await codium.windowTitles()).toEqual([OTHER, SHOP]);
      // Nichts ist verworfen, auch nicht das, dem der Nutzer schon zugestimmt hatte.
      expect([await cell(page, 'name', 1).innerText(), await cell(page, 'name', 3).innerText(), await cell(other, 'name', 2).innerText()]).toEqual(['eins', 'drei', 'zwei']);

      // Ohne neue Änderungen dazwischen fragt jedes Fenster genau einmal.
      await exitFrom(page, 'Shop');
      await inShop.getByRole('button', { name: 'Discard and Exit' }).click();
      await inOther.getByRole('button', { name: 'Discard and Exit' }).click();
      await codium.exited();
    });
  });

  it('fragt auch bei einer begonnenen Eingabe in der Zelle und im grossen Feld; Escape bricht nur die Frage ab', async () => {
    const { codium, page } = await openItems();
    await withApp(codium, async () => {
      // In der Zelle getippt, nicht übernommen: Das Kreuz nimmt ihr den Fokus nicht.
      await cell(page, 'name', 3).dblclick();
      await cell(page, 'name', 3).locator('input').pressSequentially('!');
      await closeWindow(codium, SHOP);
      const question = page.getByRole('dialog', { name: 'Close Window' });
      await question.waitFor();
      await expect.poll(() => question.getByRole('button', { name: 'Cancel' }).evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Escape');
      await question.waitFor({ state: 'detached' });
      // Die Zelle steht noch in der Eingabe, mit dem Fokus: weitertippen und übernehmen.
      const input = cell(page, 'name', 3).locator('input');
      expect(await input.evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.type('?');
      await page.keyboard.press('Enter');
      expect(await cell(page, 'name', 3).innerText()).toMatch(/!\?/);
      await page.getByRole('button', { name: 'Revert' }).click();

      // Im grossen Feld getippt, ohne „OK“.
      await cell(page, 'note', 4).click();
      await page.keyboard.press('Shift+Enter');
      const editor = page.getByRole('dialog', { name: 'note (text)' });
      await editor.locator('.monaco-editor').waitFor({ timeout: 15_000 });
      await expect.poll(() => editor.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.type('langer Text');
      await closeWindow(codium, SHOP);
      await question.waitFor();
      await page.keyboard.press('Escape');
      await question.waitFor({ state: 'detached' });
      expect((await editor.locator('.view-lines').innerText()).replace(/ /g, ' ')).toContain('langer Text');

      // Verworfen ist nichts mehr offen: Das Fenster schliesst ohne Frage.
      await editor.getByRole('button', { name: 'Cancel' }).click();
      await editor.waitFor({ state: 'detached' });
      await closeWindow(codium, SHOP);
      await expect.poll(() => codium.windowTitles(), { timeout: 10_000 }).toEqual([OTHER]);
    });
  });

  it('die Frage steht über allem: über einer offenen Rückfrage, den Einstellungen und einem Suchfenster', async () => {
    const { codium, page } = await openItems();
    await withApp(codium, async () => {
      await editName(page, 1, 'offen');
      const question = page.getByRole('dialog', { name: 'Close Window' });
      const ask = async () => {
        await closeWindow(codium, SHOP);
        await question.waitFor();
        await expect.poll(() => question.getByRole('button', { name: 'Cancel' }).evaluate((el) => el === document.activeElement)).toBe(true);
        // Zuoberst gezeichnet, nicht nur im Dokument: Der Punkt auf dem Knopf gehört der Frage.
        const box = (await question.getByRole('button', { name: 'Cancel' }).boundingBox())!;
        expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.textContent, [box.x + box.width / 2, box.y + box.height / 2])).toBe('Cancel');
        await page.keyboard.press('Escape');
        await question.waitFor({ state: 'detached' });
      };

      // Eine andere Rückfrage ist offen: Die Frage wartet nicht dahinter, und Escape gilt nur ihr.
      await page.getByRole('grid', { name: 'store.items' }).getByRole('button', { name: 'name' }).click();
      const unsaved = page.getByRole('dialog', { name: 'Unsaved Changes' });
      await unsaved.waitFor();
      await ask();
      expect(await unsaved.isVisible()).toBe(true);
      expect(await unsaved.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await unsaved.waitFor({ state: 'detached' });

      await page.keyboard.press('Control+Alt+s');
      const settings = page.getByRole('dialog', { name: 'Settings' });
      await settings.waitFor();
      await ask();
      expect(await settings.isVisible()).toBe(true);
      expect(await settings.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await settings.waitFor({ state: 'detached' });

      await page.keyboard.press('Control+Shift+N');
      const goTo = page.getByRole('dialog', { name: 'Go to File' });
      await goTo.waitFor();
      await ask();
      expect(await goTo.isVisible()).toBe(true);
      await page.keyboard.press('Escape');
      await goTo.waitFor({ state: 'detached' });
      expect(await cell(page, 'name', 1).getAttribute('class')).toContain('changed');
    });
  });

  it('wird unter der Frage ein langer Wert fertig geladen, bleibt sie zuoberst und behält den Fokus', async () => {
    const { codium, page } = await openItems();
    await withApp(codium, async () => {
      await editName(page, 1, 'offen');
      // Solange die Tabelle gesperrt ist, lädt das grosse Feld; darüber erscheint die Frage.
      await server.sql('BEGIN; LOCK TABLE store.items IN ACCESS EXCLUSIVE MODE;');
      const value = page.getByRole('dialog', { name: 'note (text)' });
      const question = page.getByRole('dialog', { name: 'Close Window' });
      const cancel = question.getByRole('button', { name: 'Cancel' });
      try {
        await cell(page, 'note', 2).dblclick();
        await value.getByText('Loading the full value…').waitFor();
        await closeWindow(codium, SHOP);
        await question.waitFor();
      } finally {
        await server.sql('COMMIT');
      }
      await value.locator('.monaco-editor').waitFor({ timeout: 15_000 });
      await page.waitForTimeout(300);
      expect(await cancel.evaluate((el) => el === document.activeElement)).toBe(true);
      const box = (await cancel.boundingBox())!;
      expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.textContent, [box.x + box.width / 2, box.y + box.height / 2])).toBe('Cancel');
      // Escape gilt nur der Frage; das grosse Feld darunter bleibt.
      await page.keyboard.press('Escape');
      await question.waitFor({ state: 'detached' });
      expect(await value.locator('.monaco-editor').isVisible()).toBe(true);
      await page.keyboard.press('Escape');
    });
  });

  it('meldet sich der Nutzer ab, während das Fenster fragt, endet Codium ohne Antwort; beide Projekte gelten als offen', async () => {
    const { codium, page, dataRoot, projects } = await openItems();
    await withApp(codium, async () => {
      await editName(page, 1, 'offen');
      await closeWindow(codium, SHOP);
      await page.getByRole('dialog', { name: 'Close Window' }).waitFor();
      // Das Ereignis, das Electron beim Abmelden von Windows auslöst.
      await codium.app.evaluate(({ BrowserWindow }) => void BrowserWindow.getAllWindows()[0].emit('session-end', { reasons: ['logoff'] }));
      await codium.exited();
    });
    expect(readAppState(dataRoot).openProjects).toEqual(projects);
  });

  it('hängt die Oberfläche oder ist sie abgestürzt, schliesst das Fenster nach der Frist trotzdem, auch mitten in der Frage', async () => {
    // Ein weiteres Fenster hält Codium offen: Gemessen wird, wann das Fenster zu ist, nicht wann der Prozess endet (am Ende
    // wartet Node manchmal viele Sekunden, bis sich der Debugger von Playwright trennt).
    const { codium, page } = await openItems(['Fourth', 'Other', 'Third']);
    await withApp(codium, async () => {
      const closedAfter = async (title: string, left: string[]) => {
        const started = Date.now();
        await closeWindow(codium, title);
        await expect.poll(() => codium.windowTitles(), { timeout: 15_000 }).toEqual(left);
        const took = Date.now() - started;
        expect(took, title).toBeGreaterThan(2500);
        expect(took, title).toBeLessThan(8000);
      };
      /** Die Seite rechnet 30 s lang, ohne etwas anderes zu tun; weiter geht es erst, wenn sie damit begonnen hat. */
      const hang = async (target: Page) => {
        await target.evaluate(() => {
          setTimeout(() => {
            const end = Date.now() + 30_000;
            while (Date.now() < end);
          }, 0);
        });
        await new Promise((resolve) => setTimeout(resolve, 200));
      };

      await codium.app.evaluate(({ BrowserWindow }, wanted) => {
        BrowserWindow.getAllWindows()
          .find((w) => w.getTitle() === wanted)
          ?.webContents.forcefullyCrashRenderer();
      }, OTHER);
      await closedAfter(OTHER, [FOURTH, SHOP, THIRD]);

      await hang(await codium.page(THIRD));
      await closedAfter(THIRD, [FOURTH, SHOP]);

      // Das Fenster fragt und bleibt dann hängen. Auf die Antwort wartet Codium ohne Frist; erst das zweite Kreuz verlangt
      // ein Lebenszeichen.
      await editName(page, 5, 'verloren');
      await closeWindow(codium, SHOP);
      await page.getByRole('dialog', { name: 'Close Window' }).waitFor();
      await hang(page);
      await new Promise((resolve) => setTimeout(resolve, 4000));
      expect(await codium.windowTitles()).toEqual([FOURTH, SHOP]);
      await closedAfter(SHOP, [FOURTH]);
    });
  });
});

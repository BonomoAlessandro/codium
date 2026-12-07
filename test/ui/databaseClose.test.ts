// Teststelle 2: Rückfrage beim Schliessen des Fensters und bei „Exit“ mit offenen Änderungen in einer Tabelle (Ticket 38),
// gegen ein PostgreSQL aus embedded-postgres auf einem Zufallsport. Dazu eine Oberfläche, die hängt oder abgestürzt ist.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { launchCodium, prepareAppState, type LaunchedApp } from '../support/launchApp';
import { PG_DATABASE, PG_PASSWORD, PG_USER, startPostgres, type TestPostgres } from '../support/postgres';
import { useTempDirs } from '../support/tempDir';

const SHOP = 'Shop – Codium';
const OTHER = 'Other – Codium';
const THIRD = 'Third – Codium';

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
    `);
  });

  /** Startet Codium mit „Shop“ und den anderen Projekten und öffnet in „Shop“ die Tabelle store.items. */
  async function openItems(others = ['Other']): Promise<{ codium: LaunchedApp; page: Page }> {
    const root = tempDir();
    const projects = [...others, 'Shop'].map((name) => path.join(root, name));
    for (const project of projects) fs.mkdirSync(project);
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: projects, recentProjects: projects });
    const codium = await launchCodium({ dataRoot });
    try {
      const page = await codium.page(SHOP);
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

      await exitFrom(other, 'Other');
      await question.getByRole('button', { name: 'Discard and Exit' }).click();
      await codium.exited();
      expect(await nameOf(2)).toBe('item 2');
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
      // Die Frage behält den Fokus, obwohl die Zelle ihre Eingabe dabei übernimmt.
      await expect.poll(() => question.getByRole('button', { name: 'Cancel' }).evaluate((el) => el === document.activeElement)).toBe(true);
      await page.keyboard.press('Escape');
      await question.waitFor({ state: 'detached' });
      expect(await cell(page, 'name', 3).innerText()).toMatch(/!$|^!/);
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

  it('hängt die Oberfläche oder ist sie abgestürzt, schliesst das Fenster nach der Frist trotzdem', async () => {
    // Ein drittes Fenster hält Codium offen: Gemessen wird, wann das Fenster zu ist, nicht wann der Prozess endet (am Ende
    // wartet Node manchmal viele Sekunden, bis sich der Debugger von Playwright trennt).
    const { codium, page } = await openItems(['Other', 'Third']);
    await withApp(codium, async () => {
      const closedAfter = async (title: string, left: string[]) => {
        const started = Date.now();
        await closeWindow(codium, title);
        await expect.poll(() => codium.windowTitles(), { timeout: 15_000 }).toEqual(left);
        return Date.now() - started;
      };
      await codium.app.evaluate(({ BrowserWindow }, wanted) => {
        BrowserWindow.getAllWindows()
          .find((w) => w.getTitle() === wanted)
          ?.webContents.forcefullyCrashRenderer();
      }, OTHER);
      const crashed = await closedAfter(OTHER, [SHOP, THIRD]);
      expect(crashed).toBeGreaterThan(2500);
      expect(crashed).toBeLessThan(8000);

      await editName(page, 5, 'verloren');
      // Die Seite rechnet 20 s lang, ohne etwas anderes zu tun; geschlossen wird erst, wenn sie damit begonnen hat.
      await page.evaluate(() => {
        setTimeout(() => {
          const end = Date.now() + 20_000;
          while (Date.now() < end);
        }, 0);
      });
      await new Promise((resolve) => setTimeout(resolve, 200));
      const hung = await closedAfter(SHOP, [THIRD]);
      expect(hung).toBeGreaterThan(2500);
      expect(hung).toBeLessThan(8000);
    });
  });
});

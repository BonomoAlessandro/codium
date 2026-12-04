// Teststelle: lange Werte im Tabelleninhalt (Ticket 37) gegen ein PostgreSQL aus embedded-postgres auf einem
// Zufallsport. Gekürzte Zellen mit Marke, das grosse Feld mit dem vollständigen Wert über Doppelklick und Shift + Enter,
// keine Bearbeitung in der Zeile, Speichern eines langen Werts und eine fremde Änderung daran.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { launchCodium, prepareAppState, type LaunchedApp } from '../support/launchApp';
import { PG_DATABASE, PG_PASSWORD, PG_USER, startPostgres, type TestPostgres } from '../support/postgres';
import { useTempDirs } from '../support/tempDir';

/** Der lange Text in Zeile 1: Anfang, 200'000 Zeichen, eine Marke am Ende, die nur im vollständigen Wert steht. */
const BODY = `Anfang ${'x'.repeat(200_000)} ENDE-MARKE`;

function node(page: Page, name: string): Locator {
  return page.getByRole('tree', { name: 'Database' }).getByRole('treeitem', { name, exact: true });
}

function cell(page: Page, table: string, column: string, row: number): Locator {
  return page.getByRole('grid', { name: `store.${table}` }).getByRole('gridcell', { name: `${column} ${row}`, exact: true });
}

/** Das grosse Feld; sein Name ist Spalte und Typ. */
function valueEditor(page: Page, title: string): Locator {
  return page.getByRole('dialog', { name: title });
}

/** Springt im grossen Feld an das Ende (Ctrl + End) und wartet, bis dort `expected` zu sehen ist. */
async function expectAtEnd(page: Page, dialog: Locator, expected: string): Promise<void> {
  await dialog.locator('.monaco-editor').waitFor({ timeout: 15_000 });
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Control+End');
  // Monaco zeigt Leerzeichen als geschützte Leerzeichen, und der Zeilenumbruch fügt Zeilenwechsel ein; der Wert selbst
  // hat keine (Review).
  const visible = async () => (await dialog.locator('.view-lines').innerText()).replace(/\u00a0/g, ' ').replace(/\n/g, '');
  await expect.poll(visible, { timeout: 10_000 }).toContain(expected);
}

/** Wartet, bis die Tabelle nicht mehr lädt oder speichert. */
async function idle(page: Page, table: string): Promise<void> {
  await expect.poll(() => page.getByRole('grid', { name: `store.${table}` }).getAttribute('aria-busy'), { timeout: 15_000 }).toBe('false');
}

describe('Lange Werte im Tabelleninhalt', () => {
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
      CREATE TABLE store.docs (id int PRIMARY KEY, title text, body text, doc jsonb);
      INSERT INTO store.docs VALUES
        (1, 'lang', '${BODY}', (SELECT jsonb_agg(jsonb_build_object('n', g)) FROM generate_series(1, 5000) g)),
        (2, 'kurz', 'ein kurzer Text', '{"a": 1}');
      CREATE VIEW store.docs_view AS SELECT title, body FROM store.docs;
    `);
  });

  /** Startet Codium mit einer Verbindung (über den Dialog) und öffnet eine Tabelle oder View im Schema store. */
  async function open(table: string): Promise<{ codium: LaunchedApp; page: Page }> {
    const project = path.join(tempDir(), 'Shop');
    fs.mkdirSync(project);
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: [project], recentProjects: [project] });
    const codium = await launchCodium({ dataRoot });
    try {
      const page = await codium.page('Shop – Codium');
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
      await node(page, table).dblclick({ timeout: 20_000 });
      await expect.poll(() => cell(page, table, 'title', 1).innerText(), { timeout: 20_000 }).toBe('lang');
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

  it('zeigt lange Werte gekürzt mit Marke; Doppelklick und Shift + Enter öffnen den vollständigen Wert, nie das Feld in der Zeile', async () => {
    const { codium, page } = await open('docs');
    await withApp(codium, async () => {
      // Gekürzt: Anfang und Marke, die volle Länge im Tooltip; kurze Werte ohne Marke.
      const body = cell(page, 'docs', 'body', 1);
      expect(await body.locator('.db-truncated').isVisible()).toBe(true);
      // Die Marke steht ganz in der Zelle, obwohl der Anfang breiter ist als die Spalte (Review).
      const [box, mark] = [await body.boundingBox(), await body.locator('.db-truncated').boundingBox()];
      expect(mark!.width).toBeGreaterThan(4);
      expect(mark!.x).toBeGreaterThanOrEqual(box!.x);
      expect(mark!.x + mark!.width).toBeLessThanOrEqual(box!.x + box!.width);
      expect(await body.getAttribute('title')).toMatch(/^200,018 characters, shortened here\./);
      expect((await body.locator('.db-long-text').innerText()).startsWith('Anfang xxx')).toBe(true);
      expect(await body.innerText()).not.toContain('ENDE-MARKE');
      expect(await cell(page, 'docs', 'body', 2).locator('.db-truncated').count()).toBe(0);
      expect(await cell(page, 'docs', 'body', 2).innerText()).toBe('ein kurzer Text');
      // Die Zeile bleibt einzeilig.
      const heights = await page.getByRole('grid', { name: 'store.docs' }).locator('tbody tr').evaluateAll((rows) => rows.map((r) => r.getBoundingClientRect().height));
      expect(heights[0]).toBe(heights[1]);

      // Doppelklick: das grosse Feld mit dem vollständigen Wert, kein Feld in der Zeile.
      await body.dblclick();
      const bodyEditor = valueEditor(page, 'body (text)');
      await bodyEditor.waitFor();
      expect(await body.locator('input').count()).toBe(0);
      await expectAtEnd(page, bodyEditor, 'ENDE-MARKE');
      await page.keyboard.press('Escape');
      await bodyEditor.waitFor({ state: 'detached' });

      // Shift + Enter auf der ausgewählten Zelle: dasselbe für jsonb.
      await cell(page, 'docs', 'doc', 1).click();
      await page.keyboard.press('Shift+Enter');
      const docEditor = valueEditor(page, 'doc (jsonb)');
      await docEditor.waitFor();
      await expectAtEnd(page, docEditor, '{"n": 5000}]');
      await page.keyboard.press('Escape');
      await docEditor.waitFor({ state: 'detached' });

      // Eine kurze Zelle bearbeitet der Doppelklick weiter in der Zeile.
      await cell(page, 'docs', 'title', 2).dblclick();
      await cell(page, 'docs', 'title', 2).locator('input').waitFor();
      await page.keyboard.press('Escape');
    });
  });

  it('zeigt den vollständigen Wert auch in einer View (schreibgeschützt)', async () => {
    const { codium, page } = await open('docs_view');
    await withApp(codium, async () => {
      await cell(page, 'docs_view', 'body', 1).dblclick();
      const editor = valueEditor(page, 'body (text)');
      await editor.waitFor();
      await expectAtEnd(page, editor, 'ENDE-MARKE');
      expect(await editor.getByRole('button', { name: 'OK' }).count()).toBe(0);
      await editor.getByRole('button', { name: 'Close' }).click();
      await editor.waitFor({ state: 'detached' });
    });
  });

  it('speichert einen im grossen Feld geänderten langen Wert vollständig; eine fremde Änderung bricht ab', async () => {
    const { codium, page } = await open('docs');
    await withApp(codium, async () => {
      const body = cell(page, 'docs', 'body', 1);
      await body.dblclick();
      const editor = valueEditor(page, 'body (text)');
      await expectAtEnd(page, editor, 'ENDE-MARKE');
      await page.keyboard.type(' NEU');
      await editor.getByRole('button', { name: 'OK' }).click();
      await editor.waitFor({ state: 'detached' });
      // Geändert und weiter lang: markiert, mit Marke.
      expect(await body.getAttribute('class')).toContain('changed');
      expect(await body.locator('.db-truncated').isVisible()).toBe(true);
      await cell(page, 'docs', 'title', 2).click();
      await page.keyboard.press('Control+Enter');
      await expect
        .poll(async () => (await server.sql('SELECT char_length(body) AS n, right(body, 14) AS tail FROM store.docs WHERE id = 1')).rows[0], { timeout: 15_000 })
        .toEqual({ n: BODY.length + 4, tail: 'ENDE-MARKE NEU' });
      // Nach dem Speichern lädt die Seite neu: wieder gekürzt, nicht mehr geändert.
      await expect.poll(() => body.getAttribute('class'), { timeout: 15_000 }).not.toContain('changed');
      await idle(page, 'docs');

      // Geöffnet, dann von aussen hinter der Grenze geändert: Submit bricht mit klarer Meldung ab.
      await body.dblclick();
      await expectAtEnd(page, editor, 'ENDE-MARKE NEU');
      await page.keyboard.type('!');
      await editor.getByRole('button', { name: 'OK' }).click();
      await server.sql("UPDATE store.docs SET body = body || ' fremd' WHERE id = 1");
      await cell(page, 'docs', 'title', 2).click();
      await page.keyboard.press('Control+Enter');
      const alert = page.locator('.notice[role="alert"]').filter({ hasText: 'changed or deleted in the meantime' });
      await alert.waitFor({ timeout: 15_000 });
      expect((await server.sql('SELECT right(body, 6) AS tail FROM store.docs WHERE id = 1')).rows[0].tail).toBe(' fremd');
      // Der Änderungssatz bleibt offen.
      expect(await body.getAttribute('class')).toContain('changed');
    });
  });

  it('zeigt im grossen Feld das Laden und einen Fehler; „Set NULL“ auf einer gekürzten Zelle speichert NULL', async () => {
    const { codium, page } = await open('docs');
    await withApp(codium, async () => {
      // Solange die Zeile gesperrt ist, lädt das Feld und sagt das.
      await server.sql('BEGIN; LOCK TABLE store.docs IN ACCESS EXCLUSIVE MODE;');
      const body = cell(page, 'docs', 'body', 1);
      await body.dblclick();
      const editor = valueEditor(page, 'body (text)');
      try {
        await editor.getByText('Loading the full value…').waitFor({ timeout: 15_000 });
        expect(await editor.getAttribute('aria-busy')).toBe('true');
      } finally {
        await server.sql('COMMIT');
      }
      await expectAtEnd(page, editor, 'ENDE-MARKE');
      await page.keyboard.press('Escape');
      await editor.waitFor({ state: 'detached' });

      // Von aussen geändert, dann ein anderer langer Wert derselben Zeile: Die Meldung steht im Feld, kein fremder Wert.
      await server.sql("UPDATE store.docs SET doc = doc || '[1]'::jsonb WHERE id = 1");
      await cell(page, 'docs', 'doc', 1).dblclick();
      const docEditor = valueEditor(page, 'doc (jsonb)');
      await docEditor.getByRole('alert').filter({ hasText: 'changed or deleted in the meantime' }).waitFor({ timeout: 15_000 });
      expect(await docEditor.locator('.monaco-editor').count()).toBe(0);
      await docEditor.getByRole('button', { name: 'Close' }).click();
      await docEditor.waitFor({ state: 'detached' });

      // „Set NULL“ auf der gekürzten Zelle: erst der Hash des vollständigen Werts, dann NULL, mit Submit gespeichert.
      await body.click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Set NULL' }).click();
      await expect.poll(() => body.innerText(), { timeout: 15_000 }).toBe('null');
      expect(await body.getAttribute('class')).toContain('changed');
      await cell(page, 'docs', 'title', 2).click();
      await page.keyboard.press('Control+Enter');
      await expect.poll(async () => (await server.sql('SELECT body IS NULL AS gone FROM store.docs WHERE id = 1')).rows[0].gone, { timeout: 15_000 }).toBe(true);
    });
  });

  it('Shift + Enter auf einer Auswahl, deren Zeile es nicht mehr gibt, öffnet nichts und lässt das Fenster ganz (Review)', async () => {
    const { codium, page } = await open('docs');
    await withApp(codium, async () => {
      // „Add Row“ wählt die neue Zeile aus, „Revert“ nimmt sie wieder weg.
      await page.getByRole('button', { name: 'Add Row' }).click();
      await page.getByRole('button', { name: 'Revert' }).click();
      await page.getByRole('grid', { name: 'store.docs' }).focus();
      await page.keyboard.press('Shift+Enter');
      await page.waitForTimeout(300);
      expect(await page.getByRole('dialog').count()).toBe(0);
      expect(await cell(page, 'docs', 'title', 1).innerText()).toBe('lang');
      // Und das Fenster lebt: Shift + Enter auf einer echten Zelle öffnet das Feld, und danach bleibt der Fokus in der
      // Tabelle, sodass ein zweites Shift + Enter gleich wieder geht.
      await cell(page, 'docs', 'body', 2).click();
      await page.keyboard.press('Shift+Enter');
      const editor = valueEditor(page, 'body (text)');
      await editor.waitFor();
      await page.keyboard.press('Escape');
      await editor.waitFor({ state: 'detached' });
      await page.keyboard.press('Shift+Enter');
      await editor.waitFor();
      await page.keyboard.press('Escape');
    });
  });
});

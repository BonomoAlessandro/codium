// Langsamer Testlauf (Ticket 37): lange Werte im Tabelleninhalt gegen ein PostgreSQL aus embedded-postgres auf einem
// Zufallsport. Gekürzt laden, den vollständigen Wert nachladen (mit Primärschlüssel, in einer View und einer Tabelle
// ohne Schlüssel), lange Werte speichern und fremde Änderungen daran erkennen.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DB_CELL_PREFIX, type CommandArgs, type CommandName, type CommandResult, type DbChangeSet } from '../../src/shared/types';
import { createTestCore, type TestCore } from '../support/core';
import { PG_DATABASE, PG_PASSWORD, PG_USER, startPostgres, type TestPostgres } from '../support/postgres';
import { useTempDirs } from '../support/tempDir';

const WELCOME = 'Welcome to Codium';

describe('Datenbank: lange Werte', () => {
  const tempDir = useTempDirs();
  let server: TestPostgres;
  let test: TestCore;
  let windowId: number;
  let id: string;

  beforeAll(async () => {
    server = await startPostgres();
  });

  afterAll(async () => {
    await server?.stop();
    if (server) expect(server.processes()).toBe(0);
  });

  beforeEach(async () => {
    // Je einige MB Text, jsonb und json in Zeile 2; Zeile 1 genau an der Grenze.
    await server.sql(`
      DROP SCHEMA IF EXISTS shop CASCADE;
      CREATE SCHEMA shop;
      CREATE TYPE shop.pair AS (a int, b text);
      CREATE TABLE shop.docs (id int PRIMARY KEY, title text, body text, doc jsonb, raw json, flag boolean, ip inet, code char(3), data bytea, x xml, p shop.pair);
      INSERT INTO shop.docs (id, title, body) VALUES (1, 'grenze', repeat('a', ${DB_CELL_PREFIX - 1}) || 'é');
      INSERT INTO shop.docs (id, title, body, doc, raw) VALUES (
        2, 'gross',
        'Anfang ' || repeat('x', 3000000) || ' Ende',
        (SELECT jsonb_agg(jsonb_build_object('n', g, 'text', 'Eintrag ' || g)) FROM generate_series(1, 120000) g),
        (SELECT json_agg(json_build_object('n', g)) FROM generate_series(1, 300000) g)
      );
      INSERT INTO shop.docs (id, title, body, data) VALUES (3, '', NULL, '\\x0102'::bytea);
      INSERT INTO shop.docs (id, title, flag, ip, code, x, p) VALUES (4, 'typen', true, '10.0.0.1', 'ab', '<?xml version="1.0"?><a>1</a>', ROW(NULL, NULL));
      CREATE TABLE shop.keys (k text PRIMARY KEY, v text);
      INSERT INTO shop.keys VALUES (repeat('k', 1500), 'kurz');
      CREATE VIEW shop.docs_view AS SELECT id, title, body FROM shop.docs;
      CREATE TABLE shop.notes (label text, body text);
      INSERT INTO shop.notes VALUES
        ('einzeln', 'einzig ' || repeat('e', 2000)),
        ('doppelt', 'gleich ' || repeat('d', 2000)),
        ('doppelt', 'gleich ' || repeat('d', 2000)),
        ('zwilling', repeat('z', 1500) || 'A'),
        ('zwilling', repeat('z', 1500) || 'B');
    `);
    const project = path.join(tempDir(), 'alpha');
    fs.mkdirSync(project);
    test = createTestCore(path.join(tempDir(), 'data'), { dbConnectTimeoutMs: 5000 });
    await test.core.start();
    await call(test.ports.windows.windowTitled(WELCOME), 'app.openProject', { path: project });
    windowId = test.ports.windows.windowTitled('alpha – Codium');
    id = (
      await call(windowId, 'db.saveConnection', {
        connection: { name: 'Shop', host: '127.0.0.1', port: server.port, database: PG_DATABASE, user: PG_USER, ssl: false, askPassword: false },
        password: PG_PASSWORD,
      })
    ).id;
  });

  function call<K extends CommandName>(window: number, name: K, ...args: CommandArgs<K>): Promise<CommandResult<K>> {
    return test.core.router.call({ windowId: window }, name, ...args);
  }

  const rows = (table: string, filter?: string) => call(windowId, 'db.tableRows', { id, schema: 'shop', table, offset: 0, ...(filter ? { filter } : {}) });
  const submit = (changes: Partial<DbChangeSet>) =>
    call(windowId, 'db.submitChanges', { id, schema: 'shop', table: 'docs', changes: { updates: [], inserts: [], deletes: [], ...changes } });
  const one = async (sql: string) => (await server.sql(sql)).rows[0];

  /** Eine geladene Zeile als Werte je Spalte und die gekürzten Spalten mit ihrer Länge, wie die Oberfläche sie schickt. */
  async function loadedRow(table: string, filter: string) {
    const info = await call(windowId, 'db.tableInfo', { id, schema: 'shop', table });
    const page = await rows(table, filter);
    expect(page.rows).toHaveLength(1);
    const row = Object.fromEntries(info.columns.map((c, i) => [c.name, page.rows[0][i]]));
    const truncated = Object.fromEntries(page.truncated.filter((t) => t.row === 0).map((t) => [info.columns[t.column].name, t.length]));
    return { row, truncated };
  }

  const cellValue = async (table: string, filter: string, column: string) => {
    const { row, truncated } = await loadedRow(table, filter);
    return call(windowId, 'db.cellValue', { id, schema: 'shop', table, column, row, truncated });
  };

  it('kürzt lange Werte schon in der Abfrage und markiert sie mit ihrer Länge; kurze, NULL, leere und binäre bleiben', async () => {
    const info = await call(windowId, 'db.tableInfo', { id, schema: 'shop', table: 'docs' });
    const col = (name: string) => info.columns.findIndex((c) => c.name === name);
    const page = await rows('docs');
    expect(page.rows.map((r) => r[0])).toEqual(['1', '2', '3', '4']);

    // Über der Grenze: Text, jsonb und json gekürzt, mit voller Länge in Zeichen.
    const lengths = await one('SELECT char_length(body) AS body, char_length(doc::text) AS doc, char_length(raw::text) AS raw FROM shop.docs WHERE id = 2');
    expect(lengths.body).toBeGreaterThan(3_000_000);
    expect(lengths.doc).toBeGreaterThan(2_000_000);
    expect(page.truncated).toEqual([
      { row: 1, column: col('body'), length: lengths.body },
      { row: 1, column: col('doc'), length: lengths.doc },
      { row: 1, column: col('raw'), length: lengths.raw },
    ]);
    const big = page.rows[1];
    expect(big[col('body')]).toBe('Anfang ' + 'x'.repeat(DB_CELL_PREFIX - 7));
    expect(big[col('doc')]).toBe((await one(`SELECT left(doc::text, ${DB_CELL_PREFIX}) AS v FROM shop.docs WHERE id = 2`)).v);
    expect(big[col('doc')]!.startsWith('[{"n": 1, "text": "Eintrag 1"}')).toBe(true);
    expect(big[col('raw')]).toHaveLength(DB_CELL_PREFIX);
    // Die grossen Werte kommen gar nicht erst über die Leitung.
    expect(JSON.stringify(page).length).toBeLessThan(20_000);

    // Genau an der Grenze: vollständig (1'000 Zeichen, das letzte ausserhalb von ASCII; die Test-Datenbank hat die Kodierung WIN1252).
    expect(page.rows[0][col('body')]).toBe('a'.repeat(DB_CELL_PREFIX - 1) + 'é');
    // NULL, leerer Text und binär wie bisher.
    expect(page.rows[2][col('body')]).toBeNull();
    expect(page.rows[2][col('title')]).toBe('');
    expect(page.rows[2][col('data')]).toBe('2');
    // Wahrheitswerte, Adressen und char(n) in ihrer Textdarstellung, wie PostgreSQL sie schickt.
    expect([page.rows[3][col('flag')], page.rows[3][col('ip')], page.rows[3][col('code')]]).toEqual(['t', '10.0.0.1', 'ab ']);

    // Der Primärschlüssel wird nie gekürzt: Mit ihm findet das Speichern die Zeile.
    const keys = await rows('keys');
    expect(keys.rows[0][0]).toBe('k'.repeat(1500));
    expect(keys.truncated).toEqual([]);
    // Sortieren und Filtern wirken wie bisher auf die ganzen Werte.
    expect((await rows('docs', "body LIKE '% Ende'")).rows.map((r) => r[0])).toEqual(['2']);
  });

  it('lädt den vollständigen Wert über den Primärschlüssel nach, mit Hash; eine inzwischen geänderte Zeile meldet sich', async () => {
    const body = await cellValue('docs', 'id = 2', 'body');
    const expected = await one('SELECT body, md5(body) AS hash FROM shop.docs WHERE id = 2');
    expect(body.value.length).toBe(expected.body.length);
    expect(body.value === expected.body).toBe(true);
    expect(body.hash).toBe(expected.hash);
    const doc = await cellValue('docs', 'id = 2', 'doc');
    expect(doc.value === (await one('SELECT doc::text AS v FROM shop.docs WHERE id = 2')).v).toBe(true);
    expect(JSON.parse(doc.value)).toHaveLength(120_000);

    // Geladen, dann von aussen geändert: Die Abfrage findet die Zeile im geladenen Zustand nicht mehr.
    const { row, truncated } = await loadedRow('docs', 'id = 2');
    await server.sql("UPDATE shop.docs SET body = body || '!' WHERE id = 2");
    await expect(call(windowId, 'db.cellValue', { id, schema: 'shop', table: 'docs', column: 'body', row, truncated })).rejects.toMatchObject({
      code: 'DB_FAILED',
      message: expect.stringMatching(/changed or deleted in the meantime/),
    });
    await server.sql('DELETE FROM shop.docs WHERE id = 2');
    await expect(call(windowId, 'db.cellValue', { id, schema: 'shop', table: 'docs', column: 'body', row, truncated })).rejects.toMatchObject({
      code: 'DB_FAILED',
    });
    // Binäre Werte zeigt Codium nicht.
    await expect(cellValue('docs', 'id = 3', 'data')).rejects.toMatchObject({ code: 'INVALID_PARAMS' });
  });

  it('ohne Primärschlüssel über alle geladenen Werte; nicht eindeutig gibt eine Meldung statt eines fremden Werts', async () => {
    // View: die Zeile über alle ihre Werte.
    const view = await cellValue('docs_view', 'id = 2', 'body');
    expect(view.value === (await one('SELECT body FROM shop.docs WHERE id = 2')).body).toBe(true);
    // Tabelle ohne Schlüssel, eine passende Zeile.
    expect((await cellValue('notes', "label = 'einzeln'", 'body')).value).toBe('einzig ' + 'e'.repeat(2000));

    // Zwei gleiche Zeilen: Der Wert ist derselbe, also eindeutig.
    const info = await call(windowId, 'db.tableInfo', { id, schema: 'shop', table: 'notes' });
    const doubled = await rows('notes', "label = 'doppelt'");
    expect(doubled.rows).toHaveLength(2);
    const request = (page: typeof doubled, index: number) => ({
      id,
      schema: 'shop',
      table: 'notes',
      column: 'body',
      row: Object.fromEntries(info.columns.map((c, i) => [c.name, page.rows[index][i]])),
      truncated: Object.fromEntries(page.truncated.filter((t) => t.row === index).map((t) => [info.columns[t.column].name, t.length])),
    });
    expect((await call(windowId, 'db.cellValue', request(doubled, 1))).value).toBe('gleich ' + 'd'.repeat(2000));

    // Zwei Zeilen, gleich bis über die Grenze und gleich lang, verschieden erst danach: nicht zu bestimmen.
    const twins = await rows('notes', "label = 'zwilling'");
    expect(twins.rows[0]).toEqual(twins.rows[1]);
    await expect(call(windowId, 'db.cellValue', request(twins, 0))).rejects.toMatchObject({
      code: 'DB_FAILED',
      message: expect.stringMatching(/cannot tell which one/),
    });

    // Die Zeile ist inzwischen weg: Meldung.
    const single = await rows('notes', "label = 'einzeln'");
    await server.sql("DELETE FROM shop.notes WHERE label = 'einzeln'");
    await expect(call(windowId, 'db.cellValue', request(single, 0))).rejects.toMatchObject({ code: 'DB_FAILED', message: expect.stringMatching(/in the meantime/) });
  });

  it('speichert einen langen Wert vollständig; eine andere Spalte lässt ihn unangetastet; fremd geändert bricht ab', async () => {
    const { hash } = await cellValue('docs', 'id = 2', 'body');
    const changed = 'Neu ' + 'n'.repeat(2_000_000) + ' Schluss';
    await submit({ updates: [{ key: { id: '2' }, original: {}, originalHashes: { body: hash }, values: { body: changed } }] });
    const after = await one('SELECT char_length(body) AS length, md5(body) AS hash FROM shop.docs WHERE id = 2');
    expect(after).toEqual({ length: changed.length, hash: createHash('md5').update(changed, 'utf8').digest('hex') });

    // Eine andere Spalte derselben Zeile: der lange Wert und das JSON bleiben, wie sie sind.
    const before = await one('SELECT md5(body) AS body, md5(doc::text) AS doc FROM shop.docs WHERE id = 2');
    await submit({ updates: [{ key: { id: '2' }, original: { title: 'gross' }, values: { title: 'umbenannt' } }] });
    expect(await one('SELECT title, md5(body) AS body, md5(doc::text) AS doc FROM shop.docs WHERE id = 2')).toEqual({ title: 'umbenannt', ...before });

    // Nach dem Öffnen von aussen geändert, auch nur hinter der Grenze: nichts gespeichert, klare Meldung.
    const opened = await cellValue('docs', 'id = 2', 'body');
    await server.sql("UPDATE shop.docs SET body = left(body, -1) || 'X' WHERE id = 2");
    const now = await one('SELECT md5(body) AS hash FROM shop.docs WHERE id = 2');
    await expect(
      submit({
        updates: [
          { key: { id: '1' }, original: { title: 'grenze' }, values: { title: 'mit' } },
          { key: { id: '2' }, original: {}, originalHashes: { body: opened.hash }, values: { body: 'meins' } },
        ],
      }),
    ).rejects.toMatchObject({ code: 'DB_FAILED', message: expect.stringMatching(/changed or deleted in the meantime/) });
    expect(await one('SELECT md5(body) AS hash FROM shop.docs WHERE id = 2')).toEqual(now);
    expect(await one('SELECT title FROM shop.docs WHERE id = 1')).toEqual({ title: 'grenze' });

    // Ungültige Hashes und unbekannte Spalten lehnt der Dienst ab.
    await expect(submit({ updates: [{ key: { id: '2' }, original: {}, originalHashes: { body: 'kein hash' }, values: { body: 'x' } }] })).rejects.toMatchObject({
      code: 'INVALID_PARAMS',
    });
    await expect(submit({ updates: [{ key: { id: '2' }, original: {}, originalHashes: { gibt_es_nicht: now.hash }, values: { body: 'x' } }] })).rejects.toMatchObject({
      code: 'INVALID_PARAMS',
    });
  });

  it('boolean, inet, char(n), xml und Composite-Werte treffen beim Speichern ihre Zeile (Vergleich der Textdarstellung)', async () => {
    // Die ursprünglichen Werte so, wie PostgreSQL sie schickt und die Seite sie zeigt. `::text` ergäbe `true`,
    // `10.0.0.1/32`, `ab` und die xml-Deklaration, und das Update träfe nie; ein Composite-Wert mit lauter NULL-Feldern
    // ist `IS NULL`, aber kein NULL.
    const { row } = await loadedRow('docs', 'id = 4');
    expect([row.flag, row.ip, row.code, row.x, row.p]).toEqual(['t', '10.0.0.1', 'ab ', '<a>1</a>', '(,)']);
    await submit({
      updates: [
        {
          key: { id: '4' },
          original: { flag: 't', ip: '10.0.0.1', code: 'ab ', x: '<a>1</a>', p: '(,)' },
          values: { flag: 'false', ip: '10.0.0.2', code: 'xy', x: '<b/>', p: '(1,eins)' },
        },
      ],
    });
    expect(await one('SELECT flag, ip::text AS ip, code, x::text AS x, p::text AS p FROM shop.docs WHERE id = 4')).toEqual({
      flag: false,
      ip: '10.0.0.2/32',
      code: 'xy ',
      x: '<b/>',
      p: '(1,eins)',
    });
    // Und eine inzwischen fremd geänderte Adresse bricht weiter ab.
    await server.sql("UPDATE shop.docs SET ip = '10.0.0.9' WHERE id = 4");
    await expect(submit({ updates: [{ key: { id: '4' }, original: { ip: '10.0.0.2' }, values: { ip: '10.0.0.3' } }] })).rejects.toMatchObject({
      code: 'DB_FAILED',
    });
  });

  it('kürzt in einer UTF8-Datenbank nach Zeichen, auch mit einem Emoji genau an der Grenze', async () => {
    // Die Test-Datenbank hat WIN1252; für Zeichen aus mehreren Bytes eine eigene in UTF8.
    await server.sql('DROP DATABASE IF EXISTS utf8');
    await server.sql("CREATE DATABASE utf8 ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'");
    const admin = new pg.Client({ host: '127.0.0.1', port: server.port, user: PG_USER, password: PG_PASSWORD, database: 'utf8' });
    await admin.connect();
    try {
      // 999 Umlaute, dann ein Emoji als 1'000. Zeichen (in JavaScript zwei Einheiten), dann der Rest.
      await admin.query(`CREATE TABLE notes (id int PRIMARY KEY, body text);
        INSERT INTO notes VALUES (1, repeat('ä', 999) || '😀' || 'Ende'), (2, repeat('ü', 999) || '😀');`);
      const utf8 = (
        await call(windowId, 'db.saveConnection', {
          connection: { name: 'UTF8', host: '127.0.0.1', port: server.port, database: 'utf8', user: PG_USER, ssl: false, askPassword: false },
          password: PG_PASSWORD,
        })
      ).id;
      const page = await call(windowId, 'db.tableRows', { id: utf8, schema: 'public', table: 'notes', offset: 0 });
      expect(page.truncated).toEqual([{ row: 0, column: 1, length: 1004 }]);
      expect(page.rows[0][1]).toBe('ä'.repeat(999) + '😀');
      // Genau 1'000 Zeichen: vollständig, obwohl in JavaScript 1'001 Einheiten lang.
      expect(page.rows[1][1]).toBe('ü'.repeat(999) + '😀');
      const full = await call(windowId, 'db.cellValue', { id: utf8, schema: 'public', table: 'notes', column: 'body', row: { id: '1', body: page.rows[0][1] }, truncated: { body: 1004 } });
      expect(full.value).toBe('ä'.repeat(999) + '😀Ende');
      expect(full.hash).toBe(createHash('md5').update(full.value, 'utf8').digest('hex'));
      await call(windowId, 'db.submitChanges', {
        id: utf8,
        schema: 'public',
        table: 'notes',
        changes: { updates: [{ key: { id: '1' }, original: {}, originalHashes: { body: full.hash }, values: { body: '🙂 neu' } }], inserts: [], deletes: [] },
      });
      expect((await admin.query('SELECT body FROM notes WHERE id = 1')).rows[0].body).toBe('🙂 neu');
    } finally {
      await admin.end();
      await server.sql('DROP DATABASE IF EXISTS utf8 WITH (FORCE)');
    }
  });
});

// Symbole weiterer Dateitypen (Ticket 35): Zuordnung von Name zu Typ, die Symbole und ihre Farben in tokens.css. Wie es
// in Baum, Tabs, „Recent Files“ und „Go to File“ aussieht, prüft test/ui/fileTypeSymbols.test.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FileTypeSymbol } from '../../src/renderer/icons';
import { NonJavaFileIcon } from '../../src/renderer/project/FileTypeIcon';
import { FILE_TYPES, fileTypeOf, type FileType } from '../../src/renderer/project/fileTypes';

const tokens = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'renderer', 'styles', 'tokens.css'), 'utf8');

describe('Dateityp nach dem Namen', () => {
  it('ordnet die verlangten und die freigegebenen Endungen zu', () => {
    const expected: Record<string, FileType> = {
      'package.json': 'json',
      'app.js': 'javascript',
      'server.mjs': 'javascript',
      'config.cjs': 'javascript',
      'App.jsx': 'jsx',
      'README.md': 'markdown',
      'GUIDE.markdown': 'markdown',
      'main.ts': 'typescript',
      'module.mts': 'typescript',
      'common.cts': 'typescript',
      'types.d.ts': 'typescript',
      'Button.tsx': 'tsx',
      'styles.css': 'css',
      'index.html': 'html',
      'old.htm': 'html',
      'config.xml': 'xml',
      'pom.xml': 'maven',
      'application.properties': 'properties',
      'application.yml': 'yaml',
      'docker-compose.yaml': 'yaml',
      '.gitignore': 'gitignore',
    };
    for (const [name, type] of Object.entries(expected)) expect(fileTypeOf(name), name).toBe(type);
    // Jeder Typ kommt vor, und keiner fehlt in der Liste der Typen.
    expect(new Set(Object.values(expected))).toEqual(new Set(FILE_TYPES));
  });

  it('achtet nicht auf Gross- und Kleinschreibung', () => {
    expect(fileTypeOf('README.MD')).toBe('markdown');
    expect(fileTypeOf('Data.Json')).toBe('json');
    expect(fileTypeOf('APP.JSX')).toBe('jsx');
    expect(fileTypeOf('POM.XML')).toBe('maven');
    expect(fileTypeOf('.GitIgnore')).toBe('gitignore');
  });

  it('nimmt den Namen aus einem Pfad, mit beiden Trennzeichen', () => {
    expect(fileTypeOf('C:\\shop\\web\\App.jsx')).toBe('jsx');
    expect(fileTypeOf('C:/shop/docs/README.md')).toBe('markdown');
    expect(fileTypeOf('C:\\shop\\backend\\pom.xml')).toBe('maven');
    // Ein Punkt im Ordner zählt nicht.
    expect(fileTypeOf('C:\\shop\\data.json\\LICENSE')).toBeUndefined();
    expect(fileTypeOf('C:/shop/my.md/notes')).toBeUndefined();
  });

  it('Dateien ohne Endung und mit anderer Endung behalten das allgemeine Symbol', () => {
    for (const name of ['LICENSE', 'Makefile', 'Dockerfile', 'README', 'README.', '.env', '.eslintrc', 'notes.txt', 'data.json.bak', 'pom.xml.orig', '.gitignore.bak', 'App.jsxx', 'x.js~']) {
      expect(fileTypeOf(name), name).toBeUndefined();
    }
    // Andere Ignore-Dateien und Namen, die nur ähnlich heissen, gehören nicht dazu.
    expect(fileTypeOf('.dockerignore')).toBeUndefined();
    expect(fileTypeOf('my-pom.xml')).toBe('xml');
    expect(fileTypeOf('.eslintrc.json')).toBe('json');
  });

  it('nimmt die Endung nach dem letzten Punkt, auch am Anfang, wie IntelliJ und der Editor', () => {
    expect(fileTypeOf('.md')).toBe('markdown');
    expect(fileTypeOf('.json')).toBe('json');
    expect(fileTypeOf('C:\\shop\\.MARKDOWN')).toBe('markdown');
  });

  it('kennt keine Namen aus dem Prototyp von Object', () => {
    for (const name of ['a.constructor', 'a.toString', 'a.__proto__', 'a.hasOwnProperty', 'constructor', '__proto__']) {
      expect(fileTypeOf(name), name).toBeUndefined();
    }
  });

  it('Java bleibt bei den Symbolen aus Ticket 32', () => {
    expect(fileTypeOf('OrderService.java')).toBeUndefined();
    expect(fileTypeOf('OrderService.JAVA')).toBeUndefined();
    // Ausserhalb von Java: das Symbol des Typs oder das allgemeine Dateisymbol. (Das Java-Symbol in den Listen setzt
    // FileTypeIcon mit dem Zwischenspeicher der Arten; das prüfen test/ui/javaSymbols.test.ts und fileTypeSymbols.test.ts.)
    const plain = renderToStaticMarkup(createElement(NonJavaFileIcon, { name: 'notes.txt' }));
    expect(plain).not.toContain('data-file-type');
    expect(plain).not.toContain('data-java-kind');
    expect(renderToStaticMarkup(createElement(NonJavaFileIcon, { name: 'README.md' }))).toContain('data-file-type="markdown"');
    expect(renderToStaticMarkup(createElement(NonJavaFileIcon, { name: 'LICENSE' }))).toBe(plain);
  });
});

describe('Symbole der Dateitypen', () => {
  it('jeder Typ hat sein eigenes Symbol, 16 px, nur mit seinen Design-Variablen gefärbt', () => {
    const markups = new Set<string>();
    for (const type of FILE_TYPES) {
      const svg = renderToStaticMarkup(createElement(FileTypeSymbol, { type }));
      expect(svg, type).toContain(`data-file-type="${type}"`);
      expect(svg, type).toContain('class="icon file-type-icon"');
      expect(svg, type).toContain('width="16"');
      expect(svg, type).toContain('viewBox="0 0 16 16"');
      // Keine festen Farben und nicht die Textfarbe: Eine Git-Farbe färbt nur den Namen.
      expect(svg, type).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|currentColor/i);
      const colors = [...svg.matchAll(/var\((--[a-z-]+)\)/g)].map((m) => m[1]!);
      expect(colors.length, type).toBeGreaterThan(0);
      for (const color of colors) {
        expect(color, type).toMatch(new RegExp(`^--filetype-${type}(-(text|fill))?$`));
        expect(tokens, color).toMatch(new RegExp(`${color}:\\s*#[0-9a-f]{6};`, 'i'));
      }
      markups.add(svg.replace(/data-file-type="[^"]+"/, ''));
    }
    // Keine zwei Typen sehen gleich aus.
    expect(markups.size).toBe(FILE_TYPES.length);
  });

  it('JS, TS und CSS: Buchstaben mit geraden Enden, Stämme auf ganzen Pixeln', () => {
    for (const type of ['javascript', 'typescript', 'css'] as const) {
      const svg = renderToStaticMarkup(createElement(FileTypeSymbol, { type }));
      expect(svg, type).toMatch(/<path d="M[^"]*"[^>]*stroke="var\(--filetype-[a-z]+-text\)"[^>]*stroke-linecap="butt"/);
    }
    // Der Stamm des „J“ und der Balken des „T“ liegen bei 100 % genau auf einer Pixelreihe.
    expect(renderToStaticMarkup(createElement(FileTypeSymbol, { type: 'javascript' }))).toContain('M6.5 6V10.3');
    expect(renderToStaticMarkup(createElement(FileTypeSymbol, { type: 'typescript' }))).toContain('M3.13 6.5H7.87M5.5 6.5V12');
  });

  it('tokens.css hat die freigegebenen Farben wie IntelliJ „Dark“', () => {
    const approved: Record<string, string> = {
      '--filetype-json': '#b589ec',
      '--filetype-javascript': '#f2c55c',
      '--filetype-javascript-text': '#1e1f22',
      '--filetype-jsx': '#d6ae58',
      '--filetype-markdown': '#548af7',
      '--filetype-typescript': '#548af7',
      '--filetype-typescript-text': '#ffffff',
      '--filetype-tsx': '#548af7',
      '--filetype-css': '#663399',
      '--filetype-css-text': '#ffffff',
      '--filetype-html': '#57965c',
      '--filetype-xml': '#c77d55',
      '--filetype-maven': '#548af7',
      '--filetype-properties': '#ced0d6',
      '--filetype-yaml': '#db5c5c',
      '--filetype-yaml-fill': '#402929',
      '--filetype-yaml-text': '#ced0d6',
      '--filetype-gitignore': '#ced0d6',
      '--filetype-gitignore-fill': '#43454a',
    };
    for (const [name, value] of Object.entries(approved)) expect(tokens, name).toMatch(new RegExp(`${name}:\\s*${value};`, 'i'));
    // Keine weiteren Variablen für Dateitypen.
    expect([...tokens.matchAll(/(--filetype-[a-z-]+):/g)].map((m) => m[1]).sort()).toEqual(Object.keys(approved).sort());
  });
});

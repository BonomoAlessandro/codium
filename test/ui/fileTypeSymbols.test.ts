// Teststelle: Symbole für JSON, JavaScript, JSX, Markdown und die weiteren freigegebenen Dateitypen (Ticket 35) in der
// echten App, gesteuert mit Playwright im Testmodus. Dateibaum (Symbol, voller Name samt Endung, Git-Farbe nur am Namen),
// Datei-Tabs, „Recent Files“ und „Go to File“.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { git, shieldedGitEnv, TEST_GIT_USER } from '../support/git';
import { launchCodium, prepareAppState, prepareProjectState, type LaunchedApp } from '../support/launchApp';
import { useTempDirs } from '../support/tempDir';

const TITLE = 'Shop – Codium';
const FILES: Record<string, string> = {
  '.gitignore': 'node_modules/\n',
  'LICENSE': 'MIT\n',
  'README.md': '# Shop\n',
  'package.json': '{ "name": "shop" }\n',
  'pom.xml': '<project/>\n',
  'notes.txt': 'Notizen\n',
  'docs/GUIDE.markdown': '# Guide\n',
  'docs/config.xml': '<config/>\n',
  'src/shop/OrderService.java': 'package shop;\n\npublic class OrderService {\n}\n',
  'src/application.properties': 'server.port=8080\n',
  'src/application.yml': 'server:\n  port: 8080\n',
  'web/App.jsx': 'export function App() { return <div />; }\n',
  'web/Button.tsx': 'export function Button() { return <button />; }\n',
  'web/app.js': 'console.log(1);\n',
  'web/index.html': '<!doctype html>\n',
  'web/main.ts': 'export {};\n',
  'web/server.mjs': 'export {};\n',
  'web/styles.css': 'body {}\n',
};
const EXPANDED = ['', 'docs', 'src', 'src/shop', 'web'];

/** Jede Datei mit eigenem Symbol und ihr Typ. */
const TYPED: Record<string, string> = {
  '.gitignore': 'gitignore',
  'README.md': 'markdown',
  'package.json': 'json',
  'pom.xml': 'maven',
  'GUIDE.markdown': 'markdown',
  'config.xml': 'xml',
  'application.properties': 'properties',
  'application.yml': 'yaml',
  'App.jsx': 'jsx',
  'Button.tsx': 'tsx',
  'app.js': 'javascript',
  'index.html': 'html',
  'main.ts': 'typescript',
  'server.mjs': 'javascript',
  'styles.css': 'css',
};

function tree(page: Page): Locator {
  return page.getByRole('tree', { name: 'Project Files' });
}

/** Eine Zeile des Baums; ihr zugänglicher Name ist der volle Dateiname. */
function item(page: Page, name: string): Locator {
  return tree(page).getByRole('treeitem', { name, exact: true });
}

/** Der Typ am Symbol eines Eintrags (Zeile, Tab, Treffer); `null` ohne Symbol eines Dateityps. */
async function typeOf(entry: Locator): Promise<string | null> {
  const icon = entry.locator('svg.file-type-icon');
  return (await icon.count()) === 0 ? null : icon.getAttribute('data-file-type');
}

/** Die Farbe der ersten Fläche bzw. Linie im Symbol eines Dateityps. */
function iconColor(entry: Locator, property: 'fill' | 'stroke'): Promise<string> {
  return entry
    .locator('svg.file-type-icon')
    .evaluate((svg, prop) => getComputedStyle(svg.querySelector(`[${prop}]:not([${prop}="none"])`)!)[prop], property);
}

function tab(page: Page, name: string): Locator {
  return page.getByRole('tablist', { name: 'Editor Tabs' }).getByRole('tab', { name, exact: true });
}

describe('Symbole der Dateitypen', () => {
  const tempDir = useTempDirs();

  /** Ein Projekt „Shop“ mit je einer Datei jedes Typs, als Git-Repository; offen beim Start, die Ordner aufgeklappt. */
  function setup(state: Parameters<typeof prepareProjectState>[2] = {}) {
    const shop = path.join(tempDir(), 'Shop');
    for (const [relative, content] of Object.entries(FILES)) {
      fs.mkdirSync(path.dirname(path.join(shop, relative)), { recursive: true });
      fs.writeFileSync(path.join(shop, relative), content);
    }
    const dataRoot = tempDir();
    const env = shieldedGitEnv(path.join(dataRoot, 'gitconfig-setup'));
    git(shop, env, 'init', '-q', '-b', 'main');
    git(shop, env, 'config', 'user.name', TEST_GIT_USER.name);
    git(shop, env, 'config', 'user.email', TEST_GIT_USER.email);
    git(shop, env, 'add', '-A');
    git(shop, env, 'commit', '-q', '-m', 'Shop');
    // Geändert (blau) und nicht versioniert (lachsrot): Die Git-Farbe färbt nur den Namen.
    fs.appendFileSync(path.join(shop, 'web', 'app.js'), '// geändert\n');
    fs.writeFileSync(path.join(shop, 'web', 'new.json'), '{}\n');
    prepareAppState(dataRoot, { openProjects: [shop], recentProjects: [shop] });
    prepareProjectState(dataRoot, shop, { expandedFolders: EXPANDED, ...state });
    return dataRoot;
  }

  async function launch(dataRoot: string): Promise<{ codium: LaunchedApp; page: Page }> {
    const codium = await launchCodium({ dataRoot });
    try {
      const page = await codium.page(TITLE);
      await item(page, 'styles.css').waitFor({ timeout: 15_000 });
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

  it('zeigt im Baum je Typ sein Symbol und den vollen Namen samt Endung; Git-Farbe nur am Namen', async () => {
    const { codium, page } = await launch(setup());
    await withApp(codium, async () => {
      // Die Ordner werden nebeneinander gelesen; erst wenn jeder seine Zeilen hat, ist der Baum vollständig.
      for (const name of ['GUIDE.markdown', 'application.yml', 'OrderService.java']) await item(page, name).waitFor();
      for (const [name, type] of Object.entries(TYPED)) {
        const row = item(page, name);
        expect(await typeOf(row), name).toBe(type);
        expect(await row.locator('.file-tree-name').innerText(), name).toBe(name);
        expect(await row.locator('svg.java-icon').count(), name).toBe(0);
      }
      // Dateien ohne eigenes Symbol behalten das allgemeine, Java das Symbol seiner Art (Ticket 32).
      for (const name of ['LICENSE', 'notes.txt']) {
        expect(await typeOf(item(page, name)), name).toBeNull();
        expect(await item(page, name).locator('.file-tree-icon svg').count(), name).toBe(1);
      }
      const java = item(page, 'OrderService.java');
      await expect.poll(() => java.locator('svg.java-icon').getAttribute('data-java-kind')).toBe('class');
      expect(await typeOf(java)).toBeNull();

      // Die Farben der Symbole kommen aus tokens.css, wie IntelliJ „Dark“.
      expect(await iconColor(item(page, 'package.json'), 'stroke')).toBe('rgb(181, 137, 236)');
      expect(await iconColor(item(page, 'README.md'), 'stroke')).toBe('rgb(84, 138, 247)');
      expect(await iconColor(item(page, 'App.jsx'), 'stroke')).toBe('rgb(214, 174, 88)');

      // Git-Farbe nur am Namen: geändert blau, nicht versioniert lachsrot; das Symbol behält seine Farbe.
      const changed = item(page, 'app.js');
      await expect.poll(() => changed.getAttribute('data-git'), { timeout: 15_000 }).toBe('modified');
      expect(await changed.locator('.file-tree-name').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(112, 174, 255)');
      expect(await iconColor(changed, 'fill')).toBe('rgb(242, 197, 92)');
      const added = item(page, 'new.json');
      await expect.poll(() => added.getAttribute('data-git')).toBe('unversioned');
      expect(await added.locator('.file-tree-name').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(232, 143, 137)');
      expect(await iconColor(added, 'stroke')).toBe('rgb(181, 137, 236)');

      // Auch auf der ausgewählten Zeile: der Name blau, das Symbol gelb.
      await changed.click();
      await expect.poll(() => changed.getAttribute('aria-selected')).toBe('true');
      expect(await changed.locator('.file-tree-name').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(112, 174, 255)');
      expect(await iconColor(changed, 'fill')).toBe('rgb(242, 197, 92)');
    });
  });

  it('zeigt in den Datei-Tabs das Symbol des Typs, mit vollem Namen', async () => {
    const tabs = ['README.md', 'package.json', 'web/App.jsx', 'web/app.js', 'web/main.ts', 'pom.xml', 'notes.txt', 'src/shop/OrderService.java'];
    const { codium, page } = await launch(setup({ tabs, activeTab: 'package.json' }));
    await withApp(codium, async () => {
      for (const [name, type] of [
        ['README.md', 'markdown'],
        ['package.json', 'json'],
        ['App.jsx', 'jsx'],
        ['app.js', 'javascript'],
        ['main.ts', 'typescript'],
        ['pom.xml', 'maven'],
      ]) {
        await expect.poll(() => typeOf(tab(page, name!)), { message: name }).toBe(type);
        expect(await tab(page, name!).locator('.editor-tab-name').innerText(), name).toBe(name);
      }
      expect(await typeOf(tab(page, 'notes.txt'))).toBeNull();
      await expect.poll(() => tab(page, 'OrderService.java').locator('svg.java-icon').getAttribute('data-java-kind')).toBe('class');
      // Der Titel eines geänderten Tabs ist blau, das Symbol bleibt gelb.
      await expect.poll(() => tab(page, 'app.js').locator('.editor-tab-name').evaluate((el) => getComputedStyle(el).color), { timeout: 15_000 }).toBe('rgb(112, 174, 255)');
      expect(await iconColor(tab(page, 'app.js'), 'fill')).toBe('rgb(242, 197, 92)');
    });
  });

  it('zeigt in „Recent Files“ das Symbol des Typs, mit vollem Namen', async () => {
    const recentFiles = ['package.json', 'web/App.jsx', 'README.md', 'src/application.yml', 'web/styles.css', 'notes.txt', 'src/shop/OrderService.java'];
    const { codium, page } = await launch(setup({ recentFiles }));
    await withApp(codium, async () => {
      await tree(page).focus();
      await page.keyboard.press('Control+e');
      const popup = page.getByRole('dialog', { name: 'Recent Files' });
      await popup.waitFor();
      const option = (name: string) => popup.getByRole('option', { name, exact: true });
      // Die Liste kommt erst nach dem Öffnen vom Kern.
      await option('package.json').waitFor();
      for (const [name, type] of [
        ['package.json', 'json'],
        ['App.jsx', 'jsx'],
        ['README.md', 'markdown'],
        ['application.yml', 'yaml'],
        ['styles.css', 'css'],
      ]) {
        expect(await typeOf(option(name!)), name).toBe(type);
        expect(await option(name!).locator('.quick-popup-name').innerText(), name).toBe(name);
      }
      expect(await typeOf(option('notes.txt'))).toBeNull();
      await expect.poll(() => option('OrderService.java').locator('svg.java-icon').getAttribute('data-java-kind')).toBe('class');
      await page.keyboard.press('Escape');
    });
  });

  it('zeigt in „Go to File“ das Symbol des Typs, mit vollem Namen', async () => {
    const { codium, page } = await launch(setup());
    await withApp(codium, async () => {
      await tree(page).focus();
      await page.keyboard.press('Control+Shift+N');
      const popup = page.getByRole('dialog', { name: 'Go to File' });
      await popup.waitFor();
      await page.keyboard.type('app');
      const option = (name: string) => popup.getByRole('option', { name, exact: true });
      await option('app.js').waitFor();
      for (const [name, type] of [
        ['app.js', 'javascript'],
        ['App.jsx', 'jsx'],
        ['application.properties', 'properties'],
        ['application.yml', 'yaml'],
      ]) {
        await expect.poll(() => typeOf(option(name!)), { message: name }).toBe(type);
        expect(await option(name!).locator('.quick-popup-name').innerText(), name).toBe(name);
      }
      await page.keyboard.press('Escape');
    });
  });
});

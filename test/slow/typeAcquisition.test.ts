// Langsamer Lauf (Ticket 40): In Tests laden die echten TypeScript-Server keine Typpakete über npm (ATA). Das Testgerüst
// schaltet den Typ-Erwerb für jeden Kern ab, wie der Testmodus der App (`testModeCoreOptions`).
//
// Das Beispielprojekt ist JavaScript ohne Konfiguration (kein tsconfig.json, jsconfig.json oder package.json) und nutzt
// eine Bibliothek ohne eigene Typen, die nicht installiert ist (jQuery). Mit Typ-Erwerb legte der Server gleich nach dem
// Öffnen der Datei seinen Zwischenspeicher an und riefe `npm install types-registry@latest`, danach
// `npm install @types/jquery@latest` auf (Gegenprobe im Ticket). Geprüft für alle drei Server: das mitgelieferte
// TypeScript 7 (nativ), TypeScript 7 im Projekt (nativ) und TypeScript 6 im Projekt (typescript-language-server mit
// tsserver). Geprüft werden beide Orte, an denen der Zwischenspeicher entstehen kann: der Ordner im Datenordner, auf den
// Codium in Tests LOCALAPPDATA der Server legt (zweites Netz), und das LOCALAPPDATA des Tests; auch npm liegt im
// Temp-Ordner (typeAcquisition.ts).
//
// Bei jedem Update von TypeScript (auch dem TypeScript 6 der Tests) oder typescript-language-server die Gegenprobe
// wiederholen: Ohne den Schalter muss dieser Test rot sein. Sonst könnte er leer werden, ohne dass es jemand merkt, etwa
// wenn eine neue Version den Typ-Erwerb später oder an einem anderen Ort beginnt.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundledTypeScript } from '../../src/main/typescriptPaths';
import { createTestCore } from '../support/core';
import { useTempDirs } from '../support/tempDir';
import { typeAcquisitionProbe } from '../support/typeAcquisition';

const WELCOME = 'Welcome to Codium';
const REPO = path.resolve(__dirname, '..', '..');
const BUNDLED = bundledTypeScript(REPO, false, { execPath: process.execPath, env: {} });
const APP = "import $ from 'jquery';\n\n/** Hides every element that matches the selector. */\nexport function hideAll(selector) {\n  $(selector).hide();\n}\n";
/** So lange nach der ersten Antwort des Servers hätte der Typ-Erwerb längst begonnen (Gegenprobe: unter 2 s). */
const GRACE_MS = 5_000;

const VARIANTS = [
  { name: 'ohne eigenes TypeScript', typescript: null, kind: 'bundled-native' },
  { name: 'TypeScript 7 im Projekt', typescript: 'typescript', kind: 'project-native' },
  { name: 'TypeScript 6 im Projekt', typescript: 'typescript6', kind: 'project-tsserver' },
] as const;

async function until<T>(get: () => T | Promise<T>, ok: (v: T) => boolean, what: string, ms = 60_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await get();
    if (ok(value)) return value;
    if (Date.now() > end) throw new Error(`Zeitüberschreitung: ${what} (zuletzt ${JSON.stringify(value)?.slice(0, 300)})`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('Typ-Erwerb über npm in Tests aus (Ticket 40)', () => {
  const tempDir = useTempDirs();

  for (const variant of VARIANTS) {
    it(`${variant.name}: JavaScript ohne Konfiguration mit Bibliothek ohne Typen, kein npm und kein Zwischenspeicher`, async () => {
      const root = tempDir();
      const project = path.join(root, 'Plain');
      const app = path.join(project, 'app.js');
      fs.mkdirSync(project);
      fs.writeFileSync(app, APP);
      if (variant.typescript) {
        fs.mkdirSync(path.join(project, 'node_modules'));
        fs.symlinkSync(path.join(REPO, 'node_modules', variant.typescript), path.join(project, 'node_modules', 'typescript'), 'junction');
      }
      const dataDir = path.join(root, 'data');
      const probe = typeAcquisitionProbe(path.join(root, 'probe'), dataDir);
      const test = createTestCore(dataDir, { typescript: BUNDLED, cleanupTimeoutMs: 10_000, processEnv: probe.envFrom(process.env) });
      await test.core.start();
      await test.core.router.call({ windowId: test.ports.windows.windowTitled(WELCOME) }, 'app.openProject', { path: project });
      const windowId = test.ports.windows.windowTitled('Plain – Codium');
      const language = () => test.core.projectCore(windowId)!.language;

      // Ohne Kennzeichen startet der Server mit der Datei; der Hover zeigt, dass er sie verarbeitet hat.
      await test.core.router.call({ windowId }, 'language.didOpen', { path: app, text: APP, version: 1 });
      expect(language().typescriptKind).toBe(variant.kind);
      const usage = { line: 3, character: APP.split('\n')[3].indexOf('hideAll') + 1 };
      await until(
        () => test.core.router.call({ windowId }, 'language.hover', { path: app, ...usage }),
        (h) => (h?.markdown ?? '').includes('hideAll'),
        'Hover',
      );
      await new Promise((r) => setTimeout(r, GRACE_MS));

      // In einer Aussage, damit eine Meldung beides zeigt: welche npm-Aufrufe und an welchem Ort der Zwischenspeicher.
      expect({ npmCalls: probe.npmCalls(), typingsCache: probe.typingsCache() }).toEqual({ npmCalls: [], typingsCache: [] });
    });
  }
});

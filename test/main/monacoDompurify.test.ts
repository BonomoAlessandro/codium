// Monaco und DOMPurify (Ticket 39): Das Plugin für esbuild lenkt Monacos eingebettete Kopie auf das Paket von Codium um,
// und die Prüfung nach dem Bauen erkennt fremde Kopien (scripts/monacoDompurify.mjs).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { build, type Metafile, type Plugin } from 'esbuild';
import { describe, expect, it } from 'vitest';
import {
  MONACO_DOMPURIFY_NAMESPACE,
  assertOnlyCodiumDompurify,
  codiumDompurifyVersion,
  compareVersions,
  dompurifyProblems,
  dompurifyVersions,
  embeddedDompurifyProblem,
  monacoUsesCodiumDompurify,
} from '../../scripts/monacoDompurify.mjs';
import { useTempDirs } from '../support/tempDir';

const ROOT = path.resolve(__dirname, '..', '..');
/** Die Datei von Monaco, die DOMPurify importiert (Hover-Texte, Dokumentation zu Vorschlägen, Meldungen). */
const MONACO_SANITIZER = 'node_modules/monaco-editor/esm/vs/base/browser/domSanitize.js';
const MONACO_COPY = 'node_modules/monaco-editor/esm/vs/base/browser/dompurify/dompurify.js';

const header = (v: string) => `/*! @license DOMPurify ${v} | (c) Cure53 and other contributors */`;

/** Bündelt eine Datei wie build.mjs die Oberfläche (verkleinert, für den Browser), mit oder ohne Umlenkung. */
async function bundle(root: string, entry: string, plugins: Plugin[]): Promise<{ name: string; code: string; inputs: string[]; mustContain: boolean }> {
  const result = await build({
    absWorkingDir: root,
    entryPoints: [entry],
    outfile: 'out/sanitizer.js',
    bundle: true,
    minify: true,
    platform: 'browser',
    target: 'chrome130',
    format: 'iife',
    write: false,
    metafile: true,
    logLevel: 'silent',
    plugins,
  });
  return { name: 'sanitizer.js', code: result.outputFiles[0].text, inputs: Object.keys(result.metafile.inputs), mustContain: true };
}

describe('Monaco und DOMPurify', () => {
  const tempDir = useTempDirs();

  it('Codium hat DOMPurify mindestens in 3.4.17 (ohne die gemeldeten Lücken bis 3.4.16)', () => {
    expect(compareVersions(codiumDompurifyVersion(), '3.4.17'), codiumDompurifyVersion()).toBeGreaterThanOrEqual(0);
  });

  it('lenkt Monacos eingebettete Kopie auf das Paket von Codium um; ohne Umlenkung schlägt die Prüfung an', async () => {
    const version = codiumDompurifyVersion();

    const redirected = await bundle(ROOT, MONACO_SANITIZER, [monacoUsesCodiumDompurify]);
    expect(redirected.inputs).toContain(`${MONACO_DOMPURIFY_NAMESPACE}:instance`);
    expect(redirected.inputs.some((i) => i.startsWith('node_modules/dompurify/'))).toBe(true);
    expect(redirected.inputs).not.toContain(MONACO_COPY);
    expect(dompurifyVersions(redirected.code)).toEqual([version]);
    expect(dompurifyProblems(version, [redirected])).toEqual([]);

    // Gegenprobe ohne Plugin: Monacos eigene Kopie landet im Bündel, und die Prüfung meldet sie (unabhängig davon, ob
    // ihre Version zufällig dieselbe ist wie die von Codium).
    const plain = await bundle(ROOT, MONACO_SANITIZER, []);
    expect(plain.inputs).toContain(MONACO_COPY);
    expect(dompurifyProblems(version, [plain])).toContain(`sanitizer.js bündelt ${MONACO_COPY} statt des Pakets dompurify von Codium.`);
  });

  it('bricht ab, wenn Monaco eine neuere Kopie mitbringt als Codium, statt sie still durch die ältere zu ersetzen', async () => {
    // Nachgebautes Monaco im Temp-Ordner: dieselbe Lage der Dateien wie im echten, die Kopie eine Nebenversion neuer.
    const root = tempDir();
    const browserDir = path.join(root, 'node_modules', 'monaco-editor', 'esm', 'vs', 'base', 'browser');
    fs.mkdirSync(path.join(browserDir, 'dompurify'), { recursive: true });
    fs.writeFileSync(path.join(browserDir, 'domSanitize.js'), "import purify from './dompurify/dompurify.js';\nexport const sanitize = (h) => purify.sanitize(h);\n");
    const [major, minor] = codiumDompurifyVersion().split('.').map(Number);
    const newer = `${major}.${minor + 1}.0`;
    fs.writeFileSync(path.join(browserDir, 'dompurify', 'dompurify.js'), `${header(newer)}\nexport default { sanitize: (h) => h };\n`);

    const failure = await bundle(root, 'node_modules/monaco-editor/esm/vs/base/browser/domSanitize.js', [monacoUsesCodiumDompurify]).then(
      () => 'Das Bauen lief ohne Fehler durch.',
      (error: Error) => error.message,
    );
    expect(failure).toContain(`Monaco bringt DOMPurify ${newer} mit, Codium hat ${codiumDompurifyVersion()}: das Paket dompurify auf mindestens ${newer} heben`);
  });

  it('prüft nach dem Bauen die JavaScript-Dateien aus der Metadatei und bricht mit allen Befunden ab', () => {
    const dir = tempDir();
    const version = codiumDompurifyVersion();
    const write = (name: string, text: string) => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, text);
      return file;
    };
    const output = (inputs: string[]) => ({ bytes: 1, inputs: Object.fromEntries(inputs.map((i) => [i, { bytesInOutput: 1 }])), imports: [], exports: [], entryPoint: undefined });
    const metafile = (outputs: Record<string, ReturnType<typeof output>>) => ({ inputs: {}, outputs }) as unknown as Metafile;
    const own = 'node_modules/dompurify/dist/purify.es.mjs';
    const renderer = write('renderer.js', header(version));
    // Die CSS-Datei daneben enthält eine fremde Kopfzeile, wird aber nicht geprüft (nur JavaScript).
    const css = write('renderer.css', header('1.0.0'));
    const ok = [{ metafile: metafile({ [renderer]: output([own]), [css]: output([]) }), mustContain: true }];
    expect(() => assertOnlyCodiumDompurify(ok)).not.toThrow();

    const mermaid = write('mermaid.js', header('3.4.15'));
    expect(() => assertOnlyCodiumDompurify([...ok, { metafile: metafile({ [mermaid]: output([MONACO_COPY]) }) }])).toThrow(
      `Fremde DOMPurify-Kopie im Build (Ticket 39, scripts/monacoDompurify.mjs):\n- ${mermaid} enthält DOMPurify 3.4.15, erlaubt ist nur ${version} (Paket dompurify von Codium).\n- ${mermaid} bündelt ${MONACO_COPY} statt des Pakets dompurify von Codium.`,
    );
    expect(() => assertOnlyCodiumDompurify([{ metafile: metafile({ [css]: output([]) }) }])).toThrow('Keine gebaute JavaScript-Datei zu prüfen.');
  });

  it('vergleicht Versionen nach SemVer, auch mit Vorabversionen', () => {
    expect(compareVersions('3.5.0', '3.5.0')).toBe(0);
    expect(compareVersions('3.4.15', '3.5.0')).toBeLessThan(0);
    expect(compareVersions('3.10.0', '3.9.9')).toBeGreaterThan(0);
    expect(compareVersions('4.0.0', '3.99.99')).toBeGreaterThan(0);
    expect(compareVersions('3.6.0-rc.1', '3.6.0')).toBeLessThan(0);
    expect(compareVersions('3.6.0', '3.6.0-rc.1')).toBeGreaterThan(0);
    expect(compareVersions('3.6.0-rc.1', '3.5.0')).toBeGreaterThan(0);
    expect(compareVersions('3.6.0-rc.2', '3.6.0-rc.10')).toBeLessThan(0);
    expect(compareVersions('3.6.0-alpha', '3.6.0-beta')).toBeLessThan(0);
    expect(compareVersions('3.6.0-alpha', '3.6.0-alpha.1')).toBeLessThan(0);
    expect(compareVersions('3.6.0-1', '3.6.0-alpha')).toBeLessThan(0);
    expect(() => compareVersions('3.6', '3.6.0')).toThrow('Unerwartete Version „3.6“');
  });

  it('lässt eine eingebettete Kopie nur zu, wenn die von Codium mindestens so neu ist', () => {
    expect(embeddedDompurifyProblem(`${header('3.4.15')}\ncode();`, '3.5.0')).toBeNull();
    expect(embeddedDompurifyProblem(header('3.5.0'), '3.5.0')).toBeNull();
    expect(embeddedDompurifyProblem(header('3.6.0'), '3.5.0')).toBe(
      'Monaco bringt DOMPurify 3.6.0 mit, Codium hat 3.5.0: das Paket dompurify auf mindestens 3.6.0 heben, sonst ersetzte die Umlenkung die neuere Kopie durch die ältere.',
    );
    expect(embeddedDompurifyProblem(header('3.6.0-rc.1'), '3.5.0')).toContain('Monaco bringt DOMPurify 3.6.0-rc.1 mit');
    expect(embeddedDompurifyProblem(header('3.6.0-rc.1'), '3.6.0')).toBeNull();
    expect(embeddedDompurifyProblem('export default {};', '3.5.0')).toContain('keine erkennbare Kopfzeile');
  });

  it('meldet fremde Versionen, fremde Quellen und eine fehlende Kopfzeile', () => {
    const own = 'node_modules/dompurify/dist/purify.es.mjs';
    expect(dompurifyVersions(`a();\n${header('3.4.15')}\n${header('3.6.0-rc.1')}\n`)).toEqual(['3.4.15', '3.6.0-rc.1']);

    expect(dompurifyProblems('3.5.0', [{ name: 'renderer.js', code: header('3.5.0'), inputs: [own, 'src/renderer/main.tsx'], mustContain: true }])).toEqual([]);
    // Eigene Dateien mit „dompurify“ im Namen und Monacos umgelenkter Import sind keine Kopien.
    expect(
      dompurifyProblems('3.5.0', [{ name: 'renderer.js', code: header('3.5.0'), inputs: [own, 'src/renderer/markdown/dompurifyConfig.ts', `${MONACO_DOMPURIFY_NAMESPACE}:instance`] }]),
    ).toEqual([]);
    // Ohne Pflicht darf eine Datei ganz ohne DOMPurify sein (etwa der Worker).
    expect(dompurifyProblems('3.5.0', [{ name: 'editor.worker.js', code: 'x();', inputs: ['node_modules/monaco-editor/esm/vs/editor/editor.worker.js'] }])).toEqual([]);

    expect(dompurifyProblems('3.5.0', [{ name: 'renderer.js', code: `${header('3.5.0')}${header('3.4.15')}`, inputs: [own] }])).toEqual([
      'renderer.js enthält DOMPurify 3.4.15, erlaubt ist nur 3.5.0 (Paket dompurify von Codium).',
    ]);
    // Eine neuere Kopie neben der von Codium ist ebenso eine zweite Kopie, auch als Vorabversion.
    expect(dompurifyProblems('3.5.0', [{ name: 'mermaid.js', code: header('3.6.0'), inputs: [own] }])).toHaveLength(1);
    expect(dompurifyProblems('3.5.0', [{ name: 'mermaid.js', code: header('3.6.0-rc.1'), inputs: [own] }])).toEqual([
      'mermaid.js enthält DOMPurify 3.6.0-rc.1, erlaubt ist nur 3.5.0 (Paket dompurify von Codium).',
    ]);
    expect(dompurifyProblems('3.5.0', [{ name: 'renderer.js', code: 'x();', inputs: [own], mustContain: true }])).toEqual([
      'renderer.js enthält keine Kopfzeile „@license DOMPurify 3.5.0“.',
    ]);
    // Eine Kopie ohne Kopfzeile fällt über ihre Quelle auf, auch mit Pfaden in Windows-Schreibweise.
    expect(dompurifyProblems('3.5.0', [{ name: 'mermaid.js', code: header('3.5.0'), inputs: ['node_modules\\mermaid\\node_modules\\dompurify\\dist\\purify.es.mjs'] }])).toEqual([
      'mermaid.js bündelt node_modules/mermaid/node_modules/dompurify/dist/purify.es.mjs statt des Pakets dompurify von Codium.',
    ]);
  });
});

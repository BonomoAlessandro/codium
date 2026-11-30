// Monaco und DOMPurify (Ticket 39): Das Plugin für esbuild lenkt Monacos eingebettete Kopie auf das Paket von Codium um,
// und die Prüfung nach dem Bauen erkennt fremde Kopien (scripts/monacoDompurify.mjs).

import * as path from 'node:path';
import { build, type Plugin } from 'esbuild';
import { describe, expect, it } from 'vitest';
import {
  MONACO_DOMPURIFY_NAMESPACE,
  codiumDompurifyVersion,
  dompurifyProblems,
  dompurifyVersions,
  monacoUsesCodiumDompurify,
} from '../../scripts/monacoDompurify.mjs';

const ROOT = path.resolve(__dirname, '..', '..');
/** Die Datei von Monaco, die DOMPurify importiert (Hover-Texte, Dokumentation zu Vorschlägen, Meldungen). */
const MONACO_SANITIZER = 'node_modules/monaco-editor/esm/vs/base/browser/domSanitize.js';
const MONACO_COPY = 'node_modules/monaco-editor/esm/vs/base/browser/dompurify/dompurify.js';

/** Bündelt Monacos Sanitizer wie build.mjs die Oberfläche (verkleinert), mit oder ohne Umlenkung. */
async function bundleMonacoSanitizer(plugins: Plugin[]): Promise<{ name: string; code: string; inputs: string[]; mustContain: boolean }> {
  const result = await build({
    absWorkingDir: ROOT,
    entryPoints: [MONACO_SANITIZER],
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

function isAtLeast(version: string, minimum: string): boolean {
  const [a, b] = [version, minimum].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

describe('Monaco und DOMPurify', () => {
  it('Codium hat DOMPurify mindestens in 3.4.17 (ohne die gemeldeten Lücken bis 3.4.16)', () => {
    expect(isAtLeast(codiumDompurifyVersion(), '3.4.17'), codiumDompurifyVersion()).toBe(true);
  });

  it('lenkt Monacos eingebettete Kopie auf das Paket von Codium um; ohne Umlenkung schlägt die Prüfung an', async () => {
    const version = codiumDompurifyVersion();

    const redirected = await bundleMonacoSanitizer([monacoUsesCodiumDompurify]);
    expect(redirected.inputs).toContain(`${MONACO_DOMPURIFY_NAMESPACE}:instance`);
    expect(redirected.inputs.some((i) => i.startsWith('node_modules/dompurify/'))).toBe(true);
    expect(redirected.inputs).not.toContain(MONACO_COPY);
    expect(dompurifyVersions(redirected.code)).toEqual([version]);
    expect(dompurifyProblems(version, [redirected])).toEqual([]);

    // Gegenprobe ohne Plugin: Monacos eigene Kopie (bei 0.57.0 die 3.4.15) landet im Bündel, und die Prüfung meldet sie.
    const plain = await bundleMonacoSanitizer([]);
    expect(plain.inputs).toContain(MONACO_COPY);
    const problems = dompurifyProblems(version, [plain]);
    expect(problems).toContain(`sanitizer.js bündelt ${MONACO_COPY} statt des Pakets dompurify von Codium.`);
    expect(dompurifyVersions(plain.code).some((v) => v !== version)).toBe(true);
  });

  it('meldet fremde Versionen, fremde Quellen und eine fehlende Kopfzeile', () => {
    const header = (v: string) => `/*! @license DOMPurify ${v} | (c) Cure53 and other contributors */`;
    const own = 'node_modules/dompurify/dist/purify.es.mjs';
    expect(dompurifyVersions(`a();\n${header('3.4.15')}\n${header('3.5.0')}\n`)).toEqual(['3.4.15', '3.5.0']);

    expect(dompurifyProblems('3.5.0', [{ name: 'renderer.js', code: header('3.5.0'), inputs: [own, 'src/renderer/main.tsx'], mustContain: true }])).toEqual([]);
    // Ohne Pflicht darf eine Datei ganz ohne DOMPurify sein (etwa der Worker).
    expect(dompurifyProblems('3.5.0', [{ name: 'editor.worker.js', code: 'x();', inputs: ['node_modules/monaco-editor/esm/vs/editor/editor.worker.js'] }])).toEqual([]);

    expect(dompurifyProblems('3.5.0', [{ name: 'renderer.js', code: `${header('3.5.0')}${header('3.4.15')}`, inputs: [own] }])).toEqual([
      'renderer.js enthält DOMPurify 3.4.15, erlaubt ist nur 3.5.0 (Paket dompurify von Codium).',
    ]);
    // Eine neuere Kopie neben der von Codium ist ebenso eine zweite Kopie.
    expect(dompurifyProblems('3.5.0', [{ name: 'mermaid.js', code: header('3.6.0'), inputs: [own] }])).toHaveLength(1);
    expect(dompurifyProblems('3.5.0', [{ name: 'renderer.js', code: 'x();', inputs: [own], mustContain: true }])).toEqual([
      'renderer.js enthält keine Kopfzeile „@license DOMPurify 3.5.0“.',
    ]);
    // Eine Kopie ohne Kopfzeile fällt über ihre Quelle auf, auch mit Pfaden in Windows-Schreibweise.
    expect(dompurifyProblems('3.5.0', [{ name: 'mermaid.js', code: header('3.5.0'), inputs: ['node_modules\\mermaid\\node_modules\\dompurify\\dist\\purify.es.mjs'] }])).toEqual([
      'mermaid.js bündelt node_modules/mermaid/node_modules/dompurify/dist/purify.es.mjs statt des Pakets dompurify von Codium.',
    ]);
  });
});

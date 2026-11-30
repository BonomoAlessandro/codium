// Monaco und DOMPurify (Ticket 39). Monaco bereinigt mit DOMPurify das HTML aus Markdown (Hover-Texte, Dokumentation zu
// Vorschlägen, Meldungen). Es bindet DOMPurify aber nicht über das Paket ein, sondern bringt eine eigene, eingebettete
// Kopie mit (esm/vs/base/browser/dompurify/dompurify.js, bei Monaco 0.57.0 die Version 3.4.15 mit bekannten Lücken), die
// domSanitize.js relativ importiert. Das `overrides` in package.json erreicht diese Datei nicht. Beim Bauen lenkt
// deshalb ein Plugin für esbuild den Import auf das Paket `dompurify` von Codium um, ohne Dateien unter node_modules zu
// ändern; eine Prüfung danach stellt fest, dass in den gebauten Dateien keine andere Kopie steckt.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Namensraum des Moduls, das Monaco statt seiner Kopie bekommt. */
export const MONACO_DOMPURIFY_NAMESPACE = 'monaco-dompurify';

/** Import der eingebetteten Kopie (`./dompurify/dompurify.js`) oder, in einer späteren Monaco-Version, des Pakets. */
const DOMPURIFY_IMPORT = /(^|[\\/])dompurify([\\/]dompurify\.js)?$/;

/** Kopfzeile einer DOMPurify-Kopie (`/*! @license DOMPurify 3.5.0 …`), auch mit Vorabversion (`3.6.0-rc.1`). */
const HEADER = /@license DOMPurify (\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/g;

/**
 * Plugin für esbuild: Monaco bekommt DOMPurify aus dem Paket von Codium, als eigene Instanz wie bisher mit seiner
 * Kopie. Monaco setzt seine Hooks bei jedem Aufruf neu und entfernt danach alle (`removeAllHooks`); auf einer mit
 * anderen geteilten Instanz träfe das deren Hooks. Ist die eingebettete Kopie neuer als die von Codium (oder ihre
 * Version nicht erkennbar), bricht das Bauen ab, statt Monaco still auf eine ältere Version zu setzen.
 * @type {import('esbuild').Plugin}
 */
export const monacoUsesCodiumDompurify = {
  name: 'monaco-uses-codium-dompurify',
  setup(build) {
    build.onResolve({ filter: DOMPURIFY_IMPORT }, (args) => {
      if (!/monaco-editor[\\/]/.test(args.importer)) return undefined;
      if (args.path.startsWith('.')) {
        const embedded = join(args.resolveDir, args.path);
        const problem = embeddedDompurifyProblem(readFileSync(embedded, 'utf8'), codiumDompurifyVersion());
        if (problem) return { errors: [{ text: `${problem} (${embedded}; Ticket 39, scripts/monacoDompurify.mjs)` }] };
      }
      return { path: 'instance', namespace: MONACO_DOMPURIFY_NAMESPACE };
    });
    // Ohne Argument nimmt DOMPurify das globale `window`, wie Monacos eigene Kopie; ohne `window` gibt es keinen Fehler.
    build.onLoad({ filter: /.*/, namespace: MONACO_DOMPURIFY_NAMESPACE }, () => ({
      contents: "import DOMPurify from 'dompurify';\nexport default DOMPurify();\n",
      loader: 'js',
      resolveDir: ROOT,
    }));
  },
};

/** Die Version des Pakets `dompurify` von Codium. */
export function codiumDompurifyVersion() {
  return JSON.parse(readFileSync(join(ROOT, 'node_modules', 'dompurify', 'package.json'), 'utf8')).version;
}

/**
 * Vergleicht zwei Versionen nach SemVer (ohne Build-Angabe): negativ, wenn `a` älter ist als `b`, positiv, wenn neuer,
 * 0 bei Gleichstand. Eine Vorabversion ist älter als die Version selbst (3.6.0-rc.1 < 3.6.0).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((version) => {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(version);
    if (!match) throw new Error(`Unerwartete Version „${version}“; erwartet wird etwa „3.5.0“ oder „3.6.0-rc.1“.`);
    return { core: [Number(match[1]), Number(match[2]), Number(match[3])], pre: match[4] ? match[4].split('.') : [] };
  });
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
  // Ohne Vorabversion ist eine Version neuer als mit.
  if (x.pre.length === 0 || y.pre.length === 0) return y.pre.length - x.pre.length;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === q) continue;
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const [pNumber, qNumber] = [/^\d+$/.test(p), /^\d+$/.test(q)];
    if (pNumber && qNumber) return Number(p) - Number(q);
    if (pNumber !== qNumber) return pNumber ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/**
 * Prüft Monacos eingebettete Kopie vor dem Umlenken: `null`, wenn die Version von Codium mindestens so neu ist, sonst
 * die Meldung für den Abbruch.
 * @param {string} code Inhalt der eingebetteten Datei
 * @param {string} codiumVersion die Version des Pakets `dompurify` von Codium
 * @returns {string | null}
 */
export function embeddedDompurifyProblem(code, codiumVersion) {
  const [embedded] = dompurifyVersions(code);
  if (!embedded) {
    return `Monacos eingebettete DOMPurify-Kopie hat keine erkennbare Kopfzeile „@license DOMPurify x.y.z“; ob Codiums ${codiumVersion} mindestens so neu ist, lässt sich nicht prüfen.`;
  }
  if (compareVersions(embedded, codiumVersion) > 0) {
    return `Monaco bringt DOMPurify ${embedded} mit, Codium hat ${codiumVersion}: das Paket dompurify auf mindestens ${embedded} heben, sonst ersetzte die Umlenkung die neuere Kopie durch die ältere.`;
  }
  return null;
}

/**
 * Die Versionen aller DOMPurify-Kopien in Code, erkannt an ihrer Kopfzeile. esbuild behält solche Kommentare auch beim
 * Verkleinern (am Ende der Datei).
 * @param {string} code
 * @returns {string[]}
 */
export function dompurifyVersions(code) {
  return [...code.matchAll(HEADER)].map((m) => m[1]);
}

/**
 * Befunde zu DOMPurify in gebauten Dateien; leer, wenn alles stimmt. Eine Datei darf DOMPurify nur in der Version von
 * Codium enthalten und unter node_modules nur aus dessen Paket bündeln (laut den Eingaben in der Metadatei von esbuild;
 * eigene Dateien mit „dompurify“ im Namen zählen nicht). Mit `mustContain` muss die Kopfzeile von Codium vorkommen,
 * sonst prüfte die Suche nach Kopfzeilen nichts.
 * @param {string} version die Version des Pakets `dompurify` von Codium
 * @param {Array<{ name: string, code: string, inputs: string[], mustContain?: boolean }>} files
 * @returns {string[]}
 */
export function dompurifyProblems(version, files) {
  const problems = [];
  for (const file of files) {
    const versions = dompurifyVersions(file.code);
    for (const found of new Set(versions)) {
      if (found !== version) problems.push(`${file.name} enthält DOMPurify ${found}, erlaubt ist nur ${version} (Paket dompurify von Codium).`);
    }
    if (file.mustContain && !versions.includes(version)) problems.push(`${file.name} enthält keine Kopfzeile „@license DOMPurify ${version}“.`);
    for (const input of file.inputs) {
      const source = input.replace(/\\/g, '/');
      if (!/(^|\/)node_modules\//.test(source) || !/dompurify/i.test(source) || source.startsWith('node_modules/dompurify/')) continue;
      problems.push(`${file.name} bündelt ${source} statt des Pakets dompurify von Codium.`);
    }
  }
  return problems;
}

/**
 * Prüft nach dem Bauen die JavaScript-Dateien, die esbuild laut Metadatei geschrieben hat, und bricht mit allen
 * Befunden ab.
 * @param {Array<{ metafile: import('esbuild').Metafile, mustContain?: boolean }>} builds
 */
export function assertOnlyCodiumDompurify(builds) {
  const files = builds.flatMap(({ metafile, mustContain }) =>
    Object.entries(metafile.outputs)
      .filter(([file]) => file.endsWith('.js'))
      .map(([file, output]) => ({ name: file, code: readFileSync(file, 'utf8'), inputs: Object.keys(output.inputs), mustContain })),
  );
  const problems = dompurifyProblems(codiumDompurifyVersion(), files);
  if (files.length === 0) problems.push('Keine gebaute JavaScript-Datei zu prüfen.');
  if (problems.length > 0) {
    throw new Error(`Fremde DOMPurify-Kopie im Build (Ticket 39, scripts/monacoDompurify.mjs):\n- ${problems.join('\n- ')}`);
  }
}

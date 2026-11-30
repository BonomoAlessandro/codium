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

/**
 * Plugin für esbuild: Monaco bekommt DOMPurify aus dem Paket von Codium, als eigene Instanz wie bisher mit seiner
 * Kopie. Monaco setzt seine Hooks bei jedem Aufruf neu und entfernt danach alle (`removeAllHooks`); auf einer mit
 * anderen geteilten Instanz träfe das deren Hooks.
 * @type {import('esbuild').Plugin}
 */
export const monacoUsesCodiumDompurify = {
  name: 'monaco-uses-codium-dompurify',
  setup(build) {
    build.onResolve({ filter: DOMPURIFY_IMPORT }, (args) => {
      if (!/monaco-editor[\\/]/.test(args.importer)) return undefined;
      return { path: 'instance', namespace: MONACO_DOMPURIFY_NAMESPACE };
    });
    build.onLoad({ filter: /.*/, namespace: MONACO_DOMPURIFY_NAMESPACE }, () => ({
      contents: "import DOMPurify from 'dompurify';\nexport default DOMPurify(window);\n",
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
 * Die Versionen aller DOMPurify-Kopien in gebautem Code, erkannt an ihrer Kopfzeile (`/*! @license DOMPurify 3.5.0 …`).
 * esbuild behält solche Kommentare auch beim Verkleinern (am Ende der Datei).
 * @param {string} code
 * @returns {string[]}
 */
export function dompurifyVersions(code) {
  return [...code.matchAll(/@license DOMPurify (\d+\.\d+\.\d+)/g)].map((m) => m[1]);
}

/**
 * Befunde zu DOMPurify in gebauten Dateien; leer, wenn alles stimmt. Eine Datei darf DOMPurify nur in der Version von
 * Codium enthalten und nur aus dessen Paket bündeln (laut den Eingaben in der Metadatei von esbuild). Mit
 * `mustContain` muss die Kopfzeile von Codium vorkommen, sonst prüfte die Suche nach Kopfzeilen nichts.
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
      if (!/dompurify/i.test(source) || source.startsWith('node_modules/dompurify/') || source.startsWith(`${MONACO_DOMPURIFY_NAMESPACE}:`)) continue;
      problems.push(`${file.name} bündelt ${source} statt des Pakets dompurify von Codium.`);
    }
  }
  return problems;
}

/**
 * Prüft gebaute Dateien nach dem Bauen und bricht mit allen Befunden ab.
 * @param {Array<{ file: string, metafile: import('esbuild').Metafile, mustContain?: boolean }>} builds
 */
export function assertOnlyCodiumDompurify(builds) {
  const problems = dompurifyProblems(
    codiumDompurifyVersion(),
    builds.map((b) => ({ name: b.file, code: readFileSync(b.file, 'utf8'), inputs: Object.keys(b.metafile.inputs), mustContain: b.mustContain })),
  );
  if (problems.length > 0) {
    throw new Error(`Fremde DOMPurify-Kopie im Build (Ticket 39, scripts/monacoDompurify.mjs):\n- ${problems.join('\n- ')}`);
  }
}

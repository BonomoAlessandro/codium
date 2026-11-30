// Bündelt Main-, Preload- und Renderer-Code mit esbuild nach dist/, dazu Monacos allgemeinen Editor-Worker.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { assertOnlyCodiumDompurify, monacoUsesCodiumDompurify } from './scripts/monacoDompurify.mjs';

const dev = process.argv.includes('--dev');

rmSync('dist', { recursive: true, force: true });

const common = {
  bundle: true,
  sourcemap: dev ? 'inline' : false,
  minify: !dev,
  logLevel: 'info',
};

/**
 * Monaco ohne seine eingebauten Sprachdienste (TypeScript, JavaScript, JSON, CSS, HTML) und ohne seinen LSP-Client:
 * Sprachfunktionen kommen nur vom Sprach-Dienst des Kerns. `editor.main` bindet sie als Namensräume ein; sie werden
 * hier zu leeren Modulen. Die Farben nach Wortarten (languages/definitions) bleiben.
 */
const monacoWithoutLanguageServices = {
  name: 'monaco-without-language-services',
  setup(b) {
    b.onResolve({ filter: /(^|[\\/])(languages[\\/]features[\\/]|external[\\/]monaco-lsp-client[\\/])/ }, (args) => {
      if (!/monaco-editor[\\/]/.test(args.importer)) return undefined;
      return { path: args.path, namespace: 'monaco-empty' };
    });
    b.onLoad({ filter: /.*/, namespace: 'monaco-empty' }, () => ({ contents: 'export {};', loader: 'js' }));
  },
};

const browser = {
  ...common,
  platform: 'browser',
  target: 'chrome130',
  define: { 'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production') },
  // Für die Prüfung auf fremde DOMPurify-Kopien nach dem Bauen (Ticket 39).
  metafile: true,
};

const [, , renderer, mermaid, worker] = await Promise.all([
  build({
    ...common,
    entryPoints: ['src/main/main.ts'],
    outfile: 'dist/main/main.js',
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    // node-pty ist ein natives Modul und wird zur Laufzeit aus node_modules geladen (im Paket ausserhalb des Archivs).
    // pg-native: optionaler Treiber von node-postgres, den Codium nicht verwendet (reines JavaScript; Ticket 20).
    external: ['electron', 'node-pty', 'pg-native'],
  }),
  build({
    ...common,
    entryPoints: ['src/preload/preload.ts'],
    outfile: 'dist/preload/preload.js',
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
  }),
  build({
    ...browser,
    // React-Oberfläche; JSX wird mit der automatischen Laufzeit von React übersetzt. CSS-Imports (auch die von
    // Monaco) landen in dist/renderer/renderer.css, Schriften (JetBrains Mono, Monacos Symbole) und Bilder (das Logo
    // aus assets/logo) unter assets/.
    entryPoints: ['src/renderer/main.tsx'],
    outfile: 'dist/renderer/renderer.js',
    format: 'iife',
    jsx: 'automatic',
    loader: { '.ttf': 'file', '.woff': 'file', '.woff2': 'file', '.svg': 'file' },
    assetNames: 'assets/[name]-[hash]',
    // Monaco bekommt DOMPurify aus dem Paket von Codium statt aus seiner eingebetteten Kopie (Ticket 39).
    plugins: [monacoWithoutLanguageServices, monacoUsesCodiumDompurify],
  }),
  build({
    ...browser,
    // Mermaid für die Markdown-Vorschau: eine eigene Datei, die erst bei Bedarf geladen wird.
    entryPoints: ['src/renderer/markdown/mermaidEntry.ts'],
    outfile: 'dist/renderer/mermaid.js',
    format: 'iife',
  }),
  build({
    ...browser,
    // Monacos allgemeiner Editor-Worker (Unterschiede, Verknüpfungen, Wortgrenzen), geladen aus den eigenen Dateien.
    entryPoints: ['node_modules/monaco-editor/esm/vs/editor/editor.worker.js'],
    outfile: 'dist/renderer/editor.worker.js',
    format: 'iife',
  }),
]);

// Schutz vor Rückfall (Ticket 39): In den Dateien der Oberfläche steckt DOMPurify nur in der Version von Codium. Bringt
// ein späteres Monaco wieder eine eigene Kopie auf anderem Weg mit, bricht das Bauen hier ab.
assertOnlyCodiumDompurify([
  { file: 'dist/renderer/renderer.js', metafile: renderer.metafile, mustContain: true },
  { file: 'dist/renderer/mermaid.js', metafile: mermaid.metafile },
  { file: 'dist/renderer/editor.worker.js', metafile: worker.metafile },
]);

// jdtls und Lombok für den Java-Sprachserver (Ticket 14), mit Prüfsummen; ohne Netz geht das Bauen weiter.
execFileSync(process.execPath, ['scripts/fetch-java-tools.mjs'], { stdio: 'inherit' });

mkdirSync('dist/renderer', { recursive: true });
copyFileSync('src/renderer/index.html', 'dist/renderer/index.html');

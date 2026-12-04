// Dateitypen mit eigenem Symbol (Ticket 35): JSON, JavaScript, JSX und Markdown, dazu die weiteren Typen, die der
// Nutzer freigibt. Das Symbol folgt nur dem Namen (Endung oder ganzer Name, Gross- und Kleinschreibung egal); den Inhalt
// liest Codium dafür nicht, anders als bei Java (Ticket 32). Der Name bleibt im Baum ganz, samt Endung, wie in IntelliJ.

export type FileType =
  | 'json'
  | 'javascript'
  | 'jsx'
  | 'markdown'
  | 'typescript'
  | 'tsx'
  | 'css'
  | 'html'
  | 'xml'
  | 'maven'
  | 'properties'
  | 'yaml'
  | 'gitignore';

/** Ganze Dateinamen mit eigenem Symbol; sie gehen der Endung vor (`pom.xml` ist Maven, nicht XML). */
const BY_NAME: Readonly<Record<string, FileType>> = {
  'pom.xml': 'maven',
  '.gitignore': 'gitignore',
};

const BY_EXTENSION: Readonly<Record<string, FileType>> = {
  json: 'json',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  md: 'markdown',
  markdown: 'markdown',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'tsx',
  css: 'css',
  html: 'html',
  htm: 'html',
  xml: 'xml',
  properties: 'properties',
  yml: 'yaml',
  yaml: 'yaml',
};

/** Der Dateityp eines Namens oder Pfads, falls er ein eigenes Symbol hat. Java gehört nicht dazu (Ticket 32). */
export function fileTypeOf(nameOrPath: string): FileType | undefined {
  const name = nameOrPath.slice(Math.max(nameOrPath.lastIndexOf('/'), nameOrPath.lastIndexOf('\\')) + 1).toLowerCase();
  const byName = BY_NAME[name];
  if (byName) return byName;
  // Ein Punkt nur am Anfang ist keine Endung: `.md` allein ist eine Datei ohne Endung.
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return undefined;
  return Object.hasOwn(BY_EXTENSION, name.slice(dot + 1)) ? BY_EXTENSION[name.slice(dot + 1)] : undefined;
}

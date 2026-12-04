// Dateitypen mit eigenem Symbol (Ticket 35): JSON, JavaScript, JSX und Markdown, dazu die weiteren Typen, die der
// Nutzer auf den Bildern freigegeben hat (TypeScript, TSX, CSS, HTML, XML, `pom.xml`, `.properties`, YAML,
// `.gitignore`). Das Symbol folgt nur dem Namen (Endung oder ganzer Name, Gross- und Kleinschreibung egal); den Inhalt
// liest Codium dafür nicht, anders als bei Java (Ticket 32). Der Name bleibt im Baum ganz, samt Endung, wie in IntelliJ.

/** Die Typen mit eigenem Symbol, in der Reihenfolge des Tickets: die verlangten vier, dann die freigegebenen weiteren. */
export const FILE_TYPES = [
  'json',
  'javascript',
  'jsx',
  'markdown',
  'typescript',
  'tsx',
  'css',
  'html',
  'xml',
  'maven',
  'properties',
  'yaml',
  'gitignore',
] as const;

export type FileType = (typeof FILE_TYPES)[number];

/** Ganze Dateinamen mit eigenem Symbol; sie gehen der Endung vor (`pom.xml` ist Maven, nicht XML). */
const BY_NAME: ReadonlyMap<string, FileType> = new Map([
  ['pom.xml', 'maven'],
  ['.gitignore', 'gitignore'],
]);

/** Endungen ohne Punkt, klein geschrieben. (Eine Map statt eines Objekts: ein Name wie `constructor` ist kein Typ.) */
const BY_EXTENSION: ReadonlyMap<string, FileType> = new Map([
  ['json', 'json'],
  ['js', 'javascript'],
  ['mjs', 'javascript'],
  ['cjs', 'javascript'],
  ['jsx', 'jsx'],
  ['md', 'markdown'],
  ['markdown', 'markdown'],
  ['ts', 'typescript'],
  ['mts', 'typescript'],
  ['cts', 'typescript'],
  ['tsx', 'tsx'],
  ['css', 'css'],
  ['html', 'html'],
  ['htm', 'html'],
  ['xml', 'xml'],
  ['properties', 'properties'],
  ['yml', 'yaml'],
  ['yaml', 'yaml'],
]);

/** Der Dateityp eines Namens oder Pfads, falls er ein eigenes Symbol hat. Java gehört nicht dazu (Ticket 32). */
export function fileTypeOf(nameOrPath: string): FileType | undefined {
  const name = nameOrPath.slice(Math.max(nameOrPath.lastIndexOf('/'), nameOrPath.lastIndexOf('\\')) + 1).toLowerCase();
  const byName = BY_NAME.get(name);
  if (byName) return byName;
  // Die Endung steht nach dem letzten Punkt, auch wenn er am Anfang steht: `.md` allein ist Markdown, wie in IntelliJ
  // (`FileUtilRt.getExtension`) und wie im Editor (Färbung, Vorschau). Namen wie `.env` haben keine bekannte Endung.
  const dot = name.lastIndexOf('.');
  if (dot < 0) return undefined;
  return BY_EXTENSION.get(name.slice(dot + 1));
}

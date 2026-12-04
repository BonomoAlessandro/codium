// Das Symbol einer Datei in Listen ausserhalb des Baums (Datei-Tabs, „Recent Files“, „Go to File“): bei Java-Dateien das
// Symbol ihrer Art (Ticket 32), bei JSON, JavaScript, Markdown und weiteren Typen das Symbol des Typs (Ticket 35), sonst
// das Dateisymbol. Angefragt wird die Art von der Liste (`JavaKindStore.ensure`); bis sie feststeht, gilt das allgemeine
// Java-Symbol.

import { FileIcon, FileTypeSymbol, JavaKindIcon } from '../icons';
import { fileTypeOf } from './fileTypes';
import { isJavaFileName, useJavaKinds } from './javaKinds';

export function FileTypeIcon({ path }: { path: string }) {
  const javaKinds = useJavaKinds();
  if (!isJavaFileName(path)) return <PlainFileIcon name={path} />;
  return <JavaKindIcon kind={javaKinds?.kindOf(path) ?? 'java'} />;
}

/** Das Symbol einer Datei, die keine Java-Datei ist: das ihres Typs (Ticket 35), sonst das Dateisymbol. */
export function PlainFileIcon({ name }: { name: string }) {
  const type = fileTypeOf(name);
  return type ? <FileTypeSymbol type={type} /> : <FileIcon />;
}

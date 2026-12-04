// Das Symbol einer Datei. `FileTypeIcon` gilt in den Listen ausserhalb des Baums (Datei-Tabs, „Recent Files“, „Go to
// File“): bei Java-Dateien das Symbol ihrer Art (Ticket 32), sonst `NonJavaFileIcon`. Angefragt wird die Art von der
// Liste (`JavaKindStore.ensure`); bis sie feststeht, gilt das allgemeine Java-Symbol. `NonJavaFileIcon` zeichnet auch
// der Baum, der die Java-Arten selbst verwaltet: bei JSON, JavaScript, Markdown und den weiteren Typen das Symbol des
// Typs (Ticket 35), sonst das allgemeine Dateisymbol.

import { FileIcon, FileTypeSymbol, JavaKindIcon } from '../icons';
import { fileTypeOf } from './fileTypes';
import { isJavaFileName, useJavaKinds } from './javaKinds';

export function FileTypeIcon({ path }: { path: string }) {
  const javaKinds = useJavaKinds();
  if (!isJavaFileName(path)) return <NonJavaFileIcon name={path} />;
  return <JavaKindIcon kind={javaKinds?.kindOf(path) ?? 'java'} />;
}

/** Das Symbol einer Datei, die keine Java-Datei ist: das ihres Typs (Ticket 35), sonst das Dateisymbol. */
export function NonJavaFileIcon({ name }: { name: string }) {
  const type = fileTypeOf(name);
  return type ? <FileTypeSymbol type={type} /> : <FileIcon />;
}

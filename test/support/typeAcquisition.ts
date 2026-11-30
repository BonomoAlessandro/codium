// Typ-Erwerb über npm (ATA) der TypeScript-Server im Test beobachten (Ticket 40).
//
// Beide Server legen ihren Zwischenspeicher `%LOCALAPPDATA%\Microsoft\TypeScript\<Version>` an, bevor sie npm aufrufen:
// typescript-go 7.0.2 in `project/ata/ata.go` (`ensureTypingsLocationExists` vor `NpmInstall`), der typingsInstaller von
// TypeScript 6 in `_typingsInstaller.js` (`ensurePackageDirectoryExists` vor `execSyncAndLog`). npm schreibt bei jedem
// Aufruf ein Protokoll in seinen Zwischenspeicher (`_logs`). Die Umgebung hier legt beides in einen Temp-Ordner: So sieht
// der Test jeden Typ-Erwerb, und versagt das Abschalten, landet nichts im echten gemeinsamen Ordner. npm lädt dann nur
// von der öffentlichen Registry, ohne die npm-Einstellungen des Rechners und ohne `npm audit`.

import * as fs from 'node:fs';
import * as path from 'node:path';

export interface TypeAcquisitionProbe {
  /** Zusätze zur Umgebung der Sprachserver (bzw. von Codium im Testmodus). */
  env: Record<string, string>;
  /**
   * Was unter `Microsoft\TypeScript` im umgeleiteten LOCALAPPDATA entstand, als relative Pfade; Ordner enden mit `\`.
   * In `node_modules` nur die Pakete, ohne ihren Inhalt.
   */
  typingsCache(): string[];
  /** Die Befehlszeilen der npm-Aufrufe aus den Protokollen von npm (`?`, solange npm sie noch nicht geschrieben hat). */
  npmCalls(): string[];
}

/** Legt die Umgebung unter `root` an (einen Temp-Ordner des Tests). */
export function typeAcquisitionProbe(root: string): TypeAcquisitionProbe {
  const local = path.join(root, 'local');
  const npmCache = path.join(root, 'npm-cache');
  // Zwei Dateien: Dieselbe Datei als Benutzer- und als globale Einstellung lehnt npm ab („double-loading config“).
  const userNpmrc = path.join(root, 'npmrc-user');
  const globalNpmrc = path.join(root, 'npmrc-global');
  fs.mkdirSync(local, { recursive: true });
  fs.writeFileSync(userNpmrc, '');
  fs.writeFileSync(globalNpmrc, '');
  return {
    env: {
      LOCALAPPDATA: local,
      npm_config_cache: npmCache,
      npm_config_userconfig: userNpmrc,
      npm_config_globalconfig: globalNpmrc,
      npm_config_registry: 'https://registry.npmjs.org/',
      npm_config_audit: 'false',
      npm_config_fund: 'false',
      npm_config_update_notifier: 'false',
    },
    typingsCache: () => listCache(path.join(local, 'Microsoft', 'TypeScript')),
    npmCalls: () => {
      const logs = path.join(npmCache, '_logs');
      if (!fs.existsSync(logs)) return [];
      return fs
        .readdirSync(logs)
        .sort()
        .map((file) => /verbose argv (.*)/.exec(fs.readFileSync(path.join(logs, file), 'utf8'))?.[1] ?? '?');
    },
  };
}

function listCache(dir: string, prefix = ''): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = prefix + entry.name;
    if (!entry.isDirectory()) {
      out.push(rel);
      continue;
    }
    out.push(`${rel}\\`);
    const inside = path.basename(dir) === 'node_modules' && entry.name !== '@types';
    if (!inside && path.basename(dir) !== '@types') out.push(...listCache(path.join(dir, entry.name), `${rel}\\`));
  }
  return out;
}

/**
 * Die Umgebung `base` mit den Zusätzen; ein Zusatz ersetzt eine gleichnamige Variable in jeder Schreibweise (unter Windows
 * sind Namen gleich, egal ob gross oder klein geschrieben, und doppelte Einträge wären mehrdeutig).
 */
export function withEnv(base: NodeJS.ProcessEnv, extra: Record<string, string>): NodeJS.ProcessEnv {
  const names = new Set(Object.keys(extra).map((k) => k.toLowerCase()));
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(base)) if (!names.has(key.toLowerCase())) env[key] = value;
  return { ...env, ...extra };
}

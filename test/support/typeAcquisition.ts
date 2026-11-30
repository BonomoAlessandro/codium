// Typ-Erwerb über npm (ATA) der TypeScript-Server im Test beobachten (Ticket 40).
//
// Beide Server legen ihren Zwischenspeicher `%LOCALAPPDATA%\Microsoft\TypeScript\<Version>` an, bevor sie npm aufrufen:
// typescript-go 7.0.2 in `project/ata/ata.go` (`ensureTypingsLocationExists` vor `NpmInstall`), der typingsInstaller von
// TypeScript 6 in `_typingsInstaller.js` (`ensurePackageDirectoryExists` vor `execSyncAndLog`). npm schreibt bei jedem
// Aufruf ein Protokoll in seinen Zwischenspeicher (`_logs`).
//
// Geprüft werden beide Orte, an denen ein Server den Zwischenspeicher anlegen kann: im Testmodus der Ordner im
// Datenordner, auf den Codium LOCALAPPDATA der Server legt (zweites Netz, `TEST_LOCAL_APP_DATA`), und ohne dieses Netz
// das LOCALAPPDATA, das der Test Codium gibt. Beide liegen im Temp-Ordner, ebenso der Zwischenspeicher von npm. Versagt
// das Abschalten, landet so nichts im echten gemeinsamen Ordner, und npm lädt nur von der öffentlichen Registry: ohne
// die npm-Einstellungen des Rechners (auch nicht die, die `npm run` als `npm_config_*` weitergibt) und ohne `npm audit`.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TEST_LOCAL_APP_DATA } from '../../src/main/core/language/typescriptServer';

/** Geerbte Variablen, die nicht weitergegeben werden: npm-Einstellungen, in jeder Schreibweise. */
const INHERITED_NPM_CONFIG = /^npm_config_/i;

export interface TypeAcquisitionProbe {
  /** Zusätze zur Umgebung von Codium (Kern bzw. App im Testmodus) und damit der Sprachserver. */
  env: Record<string, string>;
  /** Welche geerbten Variablen wegfallen müssen (alle `npm_config_*`), etwa für `launchCodium`. */
  dropInherited: RegExp;
  /** Die Umgebung `base` ohne geerbte npm-Einstellungen, mit den Zusätzen (`env`). */
  envFrom(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv;
  /**
   * Was unter `Microsoft\TypeScript` an einem der beiden Orte entstand, als relative Pfade mit dem Ort davor; Ordner
   * enden mit `\`. In `node_modules` nur die Pakete, ohne ihren Inhalt.
   */
  typingsCache(): string[];
  /** Die Befehlszeilen der npm-Aufrufe aus den Protokollen von npm (`?`, solange npm sie noch nicht geschrieben hat). */
  npmCalls(): string[];
}

/**
 * Legt die Umgebung unter `root` an. `dataDir` ist der Datenordner von Codium im Test (Kern: der Datenordner von
 * `createTestCore`, App: `dataFolder(dataRoot, false)`). Beide müssen im Temp-Ordner liegen.
 */
export function typeAcquisitionProbe(root: string, dataDir: string): TypeAcquisitionProbe {
  for (const dir of [root, dataDir]) assertInTemp(dir);
  const local = path.join(root, 'local');
  const npmCache = path.join(root, 'npm-cache');
  // Zwei Dateien: Dieselbe Datei als Benutzer- und als globale Einstellung lehnt npm ab („double-loading config“).
  const userNpmrc = path.join(root, 'npmrc-user');
  const globalNpmrc = path.join(root, 'npmrc-global');
  fs.mkdirSync(local, { recursive: true });
  fs.writeFileSync(userNpmrc, '');
  fs.writeFileSync(globalNpmrc, '');
  const env = {
    LOCALAPPDATA: local,
    npm_config_cache: npmCache,
    npm_config_userconfig: userNpmrc,
    npm_config_globalconfig: globalNpmrc,
    npm_config_registry: 'https://registry.npmjs.org/',
    npm_config_audit: 'false',
    npm_config_fund: 'false',
    npm_config_update_notifier: 'false',
  };
  const places = [
    { name: 'Test-Datenordner', dir: path.join(dataDir, TEST_LOCAL_APP_DATA, 'Microsoft', 'TypeScript') },
    { name: 'LOCALAPPDATA des Tests', dir: path.join(local, 'Microsoft', 'TypeScript') },
  ];
  return {
    env,
    dropInherited: INHERITED_NPM_CONFIG,
    envFrom(base) {
      const names = new Set(Object.keys(env).map((k) => k.toLowerCase()));
      const out: NodeJS.ProcessEnv = {};
      for (const [key, value] of Object.entries(base)) if (!INHERITED_NPM_CONFIG.test(key) && !names.has(key.toLowerCase())) out[key] = value;
      return { ...out, ...env };
    },
    typingsCache: () => places.flatMap((place) => listCache(place.dir).map((entry) => `${place.name}: ${entry}`)),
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

/** Wirft, wenn der Ordner nicht im Temp-Ordner liegt (wie `assertTestModeEnv` für den Datenordner). */
function assertInTemp(dir: string): void {
  const real = (p: string) => {
    let resolved = path.resolve(p);
    try {
      resolved = fs.realpathSync.native(resolved);
    } catch {
      // Fehlt der Ordner noch, bleibt der aufgelöste Pfad.
    }
    return resolved.toLowerCase();
  };
  if (!real(dir).startsWith(real(os.tmpdir()) + path.sep)) throw new Error(`Der Ordner für den Typ-Erwerb muss im Temp-Ordner liegen: ${dir}`);
}

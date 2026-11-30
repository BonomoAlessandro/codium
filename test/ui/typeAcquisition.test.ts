// Teststelle 2 (Ticket 40): Die echte App im Testmodus lädt keine Typpakete über npm (ATA). Der Hauptprozess übernimmt
// im Testmodus, was `testModeCoreOptions` abschaltet. Vorher taten das die Oberflächentests mit TypeScript-Dateien ohne
// tsconfig.json (editor.test.ts, search.test.ts): Der mitgelieferte native Server rief `npm install types-registry@latest`
// im gemeinsamen Ordner `%LOCALAPPDATA%\Microsoft\TypeScript\7.0` auf, mit den npm-Einstellungen des Rechners.
//
// Das Projekt ist JavaScript ohne Konfiguration und nutzt jQuery, ohne es installiert zu haben. Geprüft wird, dass weder
// im Ordner, auf den Codium im Testmodus LOCALAPPDATA der Server legt (zweites Netz), noch im LOCALAPPDATA des Tests ein
// Zwischenspeicher entsteht und dass npm nie läuft (typeAcquisition.ts), nachdem der Server die Datei verarbeitet hat
// (`// @ts-check`: Er meldet einen Fehler, Monaco unterstreicht ihn).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dataFolder } from '../../src/main/dataFolder';
import { launchCodium, prepareAppState, prepareProjectState } from '../support/launchApp';
import { useTempDirs } from '../support/tempDir';
import { typeAcquisitionProbe } from '../support/typeAcquisition';

const APP = "// @ts-check\nimport $ from 'jquery';\n\n/** @type {number} */\nexport const count = 'three';\n\nexport function hideAll(selector) {\n  $(selector).hide();\n}\n";
/** So lange nach der ersten Fehlermeldung des Servers hätte der Typ-Erwerb längst begonnen (langsamer Lauf: unter 2 s). */
const GRACE_MS = 5_000;

describe('Typ-Erwerb über npm im Testmodus (Ticket 40)', () => {
  const tempDir = useTempDirs();

  it('lädt für JavaScript ohne Konfiguration keine Typpakete', async () => {
    const root = tempDir();
    const project = path.join(root, 'Plain');
    fs.mkdirSync(project);
    fs.writeFileSync(path.join(project, 'app.js'), APP);
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: [project], recentProjects: [project] });
    prepareProjectState(dataRoot, project, { tabs: ['app.js'], activeTab: 'app.js' });
    const probe = typeAcquisitionProbe(path.join(root, 'probe'), dataFolder(dataRoot, false));
    const codium = await launchCodium({ dataRoot, env: probe.env, dropInherited: probe.dropInherited });
    try {
      const page = await codium.page('Plain – Codium');
      // Ohne Kennzeichen startet der Server mit der offenen Datei; seine Fehler zeigen, dass er sie verarbeitet hat.
      await expect.poll(() => page.locator('.editor-host .squiggly-error').count(), { timeout: 60_000 }).toBeGreaterThan(0);
      await page.waitForTimeout(GRACE_MS);
      // In einer Aussage, damit eine Meldung beides zeigt: welche npm-Aufrufe und an welchem Ort der Zwischenspeicher.
      expect({ npmCalls: probe.npmCalls(), typingsCache: probe.typingsCache() }).toEqual({ npmCalls: [], typingsCache: [] });
    } finally {
      await codium.close();
    }
  });
});

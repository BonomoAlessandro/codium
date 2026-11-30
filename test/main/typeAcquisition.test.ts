// Teststelle 1 (Ticket 40): Der Typ-Erwerb über npm (ATA) der TypeScript-Server ist in allen Testläufen aus und in der
// App an. Abgeschaltet wird an einer Stelle (`testModeCoreOptions`): im Testmodus der App und für jeden Kern des
// Testgerüsts, sonst nie. Als zweites Netz zeigt LOCALAPPDATA der TypeScript-Server dann in den Datenordner. Der
// nachgemachte Server (fakeLspServer.ts) schreibt mit, was Codium ihm beim Start sagt (`initializationOptions`,
// LOCALAPPDATA), und fragt wie der native TypeScript-Server über `workspace/configuration` ab. Dass die echten Server
// sich daran halten, prüfen test/slow/typeAcquisition.test.ts und test/ui/typeAcquisition.test.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEST_LOCAL_APP_DATA, typescriptLaunch, withoutTypeAcquisition } from '../../src/main/core/language/typescriptServer';
import { readTestMode, testModeCoreOptions } from '../../src/main/testMode';
import { createTestCore, type TestCoreOptions } from '../support/core';
import { useTempDirs } from '../support/tempDir';

const WELCOME = 'Welcome to Codium';
const FAKE_SERVER = path.join(__dirname, '..', 'support', 'fakeLspServer.ts');
/** Was die Abschaltung dem nativen Server auf seine Abfrage antwortet: `js/ts`, `typescript`, `javascript`, `editor`. */
const OFF = [{ tsserver: { automaticTypeAcquisition: { enabled: false } } }, { disableAutomaticTypeAcquisition: true }, {}, {}];

describe('Typ-Erwerb über npm (ATA) in Tests aus, in der App an (Ticket 40)', () => {
  const tempDir = useTempDirs();

  it('schaltet nur der Testmodus ab', () => {
    // Ohne CODIUM_TEST_HIDDEN=1 ist es nicht der Testmodus, auch nicht mit den übrigen Variablen.
    expect(testModeCoreOptions(readTestMode({}))).toEqual({});
    expect(testModeCoreOptions(readTestMode({ CODIUM_TEST_HIDDEN: '0' }))).toEqual({});
    expect(testModeCoreOptions(readTestMode({ CODIUM_TEST_DATA_DIR: tempDir(), CODIUM_TEST_PICK_DIR: tempDir(), CODIUM_TEST_NO_GIT: '1' }))).toEqual({});
    expect(testModeCoreOptions(readTestMode({ CODIUM_TEST_HIDDEN: '1', CODIUM_TEST_DATA_DIR: tempDir() }))).toEqual({ disableTypeAcquisitionForTests: true });
  });

  it('schaltet beim nativen Server über die Antwort auf workspace/configuration ab, ohne initializationOptions', () => {
    // Ein Projekt ohne eigenes TypeScript: der mitgelieferte native Server (der Pfad muss dafür nicht existieren).
    const project = tempDir();
    const bundled = { nativeTsc: path.join(project, 'tsc.exe'), languageServerCli: path.join(project, 'cli.mjs'), node: { execPath: process.execPath, env: {} } };
    const launch = typescriptLaunch(project, bundled);
    expect(launch.kind).toBe('bundled-native');
    expect(launch.configuration).toBeUndefined();
    const local = path.join(project, 'local');
    const off = withoutTypeAcquisition(launch, local);
    expect(off).toEqual({ ...launch, env: { LOCALAPPDATA: local }, configuration: { 'js/ts': OFF[0], typescript: OFF[1] } });
    expect(off.initializationOptions).toBeUndefined();
  });

  /** Liest einen Eintrag (`name` und JSON) aus dem Protokoll des nachgemachten Servers; `undefined`, solange er fehlt. */
  function entry(log: string, name: string): unknown {
    const line = (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '').split(/\r?\n/).find((l) => l.split(' ')[1] === name);
    return line === undefined ? undefined : (JSON.parse(line.slice(line.indexOf(name) + name.length + 1)) as unknown);
  }

  /**
   * Ein Projekt mit TypeScript bis 6 und tsconfig.json: Codium startet mit dem Projekt typescript-language-server, hier den
   * nachgemachten Server. Liefert, was er mitgeschrieben hat.
   */
  async function startServer(options: { typeAcquisition?: boolean }) {
    const root = tempDir();
    const project = path.join(root, 'Shapes');
    const typescript = path.join(project, 'node_modules', 'typescript');
    fs.mkdirSync(path.join(typescript, 'lib'), { recursive: true });
    fs.writeFileSync(path.join(typescript, 'package.json'), JSON.stringify({ name: 'typescript', version: '5.9.3' }));
    fs.writeFileSync(path.join(typescript, 'lib', 'tsserver.js'), '');
    fs.writeFileSync(path.join(project, 'tsconfig.json'), '{}');
    const log = path.join(root, 'server.log');
    const dataDir = path.join(root, 'data');
    const test = createTestCore(dataDir, {
      // Beim Abbau fragt der Dienst für typescript-language-server erst die Kindprozesse ab (wie languageRestart.test.ts).
      cleanupTimeoutMs: 10_000,
      ...options,
      typescript: {
        nativeTsc: path.join(root, 'nicht-benutzt.exe'),
        languageServerCli: FAKE_SERVER,
        node: { execPath: process.execPath, env: { NODE_NO_WARNINGS: '1', FAKE_LSP_LOG: log, FAKE_LSP_ASK_CONFIGURATION: '1' } },
      },
    });
    await test.core.start();
    await test.core.router.call({ windowId: test.ports.windows.windowTitled(WELCOME) }, 'app.openProject', { path: project });
    const windowId = test.ports.windows.windowTitled('Shapes – Codium');
    await expect.poll(() => entry(log, 'configuration') !== undefined).toBe(true);
    expect(test.core.projectCore(windowId)?.language.typescriptKind).toBe('project-tsserver');
    return {
      initializationOptions: entry(log, 'initializationOptions') as Record<string, unknown>,
      configuration: entry(log, 'configuration'),
      localAppData: entry(log, 'localAppData'),
      tsserver: path.join(fs.realpathSync(typescript), 'lib', 'tsserver.js'),
      dataDir,
    };
  }

  it('wie in der App: Der TypeScript-Server bekommt nichts, was den Typ-Erwerb abschaltet', async () => {
    const { initializationOptions, configuration, localAppData, tsserver } = await startServer({ typeAcquisition: true });
    // Dieselben Angaben wie vor Ticket 40, also die Standards der Server: Typ-Erwerb an, LOCALAPPDATA des Rechners.
    expect(initializationOptions).toEqual({ tsserver: { path: tsserver }, preferences: { includeCompletionsForModuleExports: true } });
    expect(configuration).toEqual([{}, {}, {}, {}]);
    expect(localAppData).toBe(process.env.LOCALAPPDATA);
  });

  it('in Tests (Standard des Testgerüsts): typescript-language-server ohne Typ-Erwerb, der native Server ebenso', async () => {
    const { initializationOptions, configuration, localAppData, tsserver, dataDir } = await startServer({});
    expect(initializationOptions).toEqual({ tsserver: { path: tsserver }, preferences: { includeCompletionsForModuleExports: true }, disableAutomaticTypingAcquisition: true });
    // Dieselben Antworten bekäme der native Server; typescript-language-server fragt diese Abschnitte nicht ab.
    expect(configuration).toEqual(OFF);
    // Zweites Netz: LOCALAPPDATA im Datenordner des Tests.
    expect(localAppData).toBe(path.join(dataDir, TEST_LOCAL_APP_DATA));
  });

  it('in Tests bekommt der Java-Server weiter {} auf workspace/configuration und das LOCALAPPDATA des Rechners', async () => {
    // Ein Maven-Projekt, ein nachgemachtes jdtls (nur der Ordner) und ein JDK 25: Der Java-Server startet mit dem Projekt,
    // hier der nachgemachte Server (wie languageDocuments.test.ts).
    const root = tempDir();
    const project = path.join(root, 'Shop');
    fs.mkdirSync(project);
    fs.writeFileSync(path.join(project, 'pom.xml'), '<project/>');
    const tools = path.join(root, 'tools');
    fs.mkdirSync(path.join(tools, 'jdtls'), { recursive: true });
    const programFiles = path.join(root, 'Program Files');
    const jdk = path.join(programFiles, 'Eclipse Adoptium', 'jdk-25.0.1');
    fs.mkdirSync(path.join(jdk, 'bin'), { recursive: true });
    fs.writeFileSync(path.join(jdk, 'bin', 'java.exe'), '');
    fs.writeFileSync(path.join(jdk, 'release'), 'JAVA_VERSION="25.0.1"\nIMPLEMENTOR="Test"\n');
    const log = path.join(root, 'java.log');
    const options: TestCoreOptions = {
      cleanupTimeoutMs: 10_000,
      system: { env: { ProgramFiles: programFiles }, home: path.join(root, 'home') },
      java: { jdtls: path.join(tools, 'jdtls'), lombok: path.join(tools, 'lombok.jar') },
      javaServerForTests: { command: process.execPath, args: [FAKE_SERVER, '--stdio'], env: { NODE_NO_WARNINGS: '1', FAKE_LSP_LOG: log, FAKE_LSP_ASK_CONFIGURATION: '1' } },
    };
    const test = createTestCore(path.join(root, 'data'), options);
    await test.core.start();
    await test.core.router.call({ windowId: test.ports.windows.windowTitled(WELCOME) }, 'app.openProject', { path: project });
    await expect.poll(() => entry(log, 'configuration') !== undefined).toBe(true);
    expect(entry(log, 'configuration')).toEqual([{}, {}, {}, {}]);
    expect(entry(log, 'localAppData')).toBe(process.env.LOCALAPPDATA);
  });
});

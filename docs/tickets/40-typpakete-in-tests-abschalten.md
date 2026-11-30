# 40 – Typpakete von npm (ATA) in allen Testläufen abschalten

Status: `ready-for-agent` · Typ: AFK
Blockiert durch: –
User Stories: keine eigene
Spezifikation: „Sprachverständnis“ (TypeScript), Testläufe

Dieses Ticket kam nach Ticket 36 dazu, auf Entscheid des Nutzers zum offenen Punkt „Gemeinsamer Typ-Zwischenspeicher“ (2026-11-30). Die Vorgabe:
- **In der App bleibt das automatische Laden von Typpaketen eingeschaltet**, wie in VS Code.
- **In allen Testläufen ist es aus.**

## Heutiger Stand

- **ATA:** Der mitgelieferte native TypeScript-Server (tsgo 7.0.2, `bundled-native`) lädt bei JavaScript ohne eigene Typangaben die passenden Typpakete (`@types/…`) im Hintergrund über `npm`. Das heisst automatische Typbeschaffung, kurz ATA.
  - Ablage ist `%LOCALAPPDATA%\Microsoft\TypeScript\7.0`, ein Ordner, den auch andere Editoren nutzen.
  - Die npm-Einstellungen des Rechners gelten.
- **Gesehen in Ticket 30:** Das geschah auch aus Tests heraus.
- **Seit Ticket 36:** Der langsame Test `test/slow/typescript.test.ts` gibt dem Server einen `PATH` nur mit System32, also ohne npm, und einen `LOCALAPPDATA` im Temp-Ordner.
- **Nicht geprüft** ist, ob andere Tests ATA auslösen: UI-Tests mit TypeScript- oder JavaScript-Projekten, weitere langsame Tests, Tests mit `project-tsserver`.

## Was gebaut wird

- **Erst klären:**
  - Der Agent stellt fest, welche Tests ATA heute auslösen können und auf welchem Weg der Server npm aufruft.
  - Er klärt, ob tsgo 7.0.2 bzw. typescript-language-server (`project-tsserver`) eine offizielle Einstellung zum Abschalten kennt, etwa über `initializationOptions` oder eine Typbeschaffung in der Konfiguration.
  - Das Ergebnis kommt ins Ticket.
- **Abschalten in allen Testläufen:**
  - Gemeint sind `npm test`, `npm run test:slow` und `npm run test:ui`.
  - Kein Sprachserver lädt dort Typpakete, und nichts landet unter dem echten `%LOCALAPPDATA%\Microsoft\TypeScript`.
  - Das geschieht an einer zentralen Stelle, nicht je Test. Möglich sind etwa ein Testschalter in `AppCoreOptions` wie `javaServerForTests` oder die Umgebung, die `launchCodium` und die Testhilfen den Sprachservern geben.
  - Eine offizielle Einstellung des Servers ist einem abgeschnittenen `PATH` vorzuziehen. Der Agent begründet seine Wahl.
- **App unverändert:** Ausserhalb des Testmodus bleibt ATA eingeschaltet. Ein Test stellt sicher, dass der Schalter nur im Testmodus greift.
- **Nachweis:**
  - Ein Test belegt, dass im Testmodus keine Typpakete geladen werden. Dazu dient ein JavaScript-Projekt ohne Konfiguration, das eine Bibliothek ohne eigene Typen nutzt: Danach gibt es keinen npm-Aufruf des Servers und keinen Zwischenspeicher.
  - Die Gegenprobe ohne den Schalter läuft nur mit einem `LOCALAPPDATA` im Temp-Ordner, damit der echte gemeinsame Ordner unberührt bleibt.
- **Doku:** Den offenen Punkt „Gemeinsamer Typ-Zwischenspeicher“ in `docs/offene-punkte.md` streichen; den Entscheid (App ein, Tests aus) bei „Sprachverständnis“ in der Spezifikation festhalten.

## Ausserhalb des Umfangs

- ATA in der App abschalten oder einstellbar machen.
- Den gemeinsamen Ordner `%LOCALAPPDATA%\Microsoft\TypeScript` aufräumen. Er gehört auch anderen Editoren.

## Akzeptanzkriterien

- [x] Im Ticket steht, welche Tests ATA vorher auslösen konnten und auf welchem Weg.
- [x] Ein Test belegt: im Testmodus keine Typpakete; Gegenprobe rot, mit `LOCALAPPDATA` im Temp-Ordner.
- [x] Ein Test belegt, dass ausserhalb des Testmodus nichts abgeschaltet wird.
- [x] Der Mechanismus sitzt an einer zentralen Stelle; der Sonderweg aus Ticket 36 im langsamen TypeScript-Test ist darin aufgegangen oder begründet beibehalten.
- [x] `npm run typecheck`, `npm test`, `npm run test:slow` (soweit er sich auf dem Rechner ausführen lässt) und `npm run test:ui` sind grün.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage.
- **Der echte Ordner** `%LOCALAPPDATA%\Microsoft\TypeScript` darf nur gelesen werden, etwa Liste und Zeitstempel, um zu sehen, ob Tests dort geschrieben haben. Nichts darin löschen oder ändern.
- **npm:** `%USERPROFILE%\.npmrc` nicht lesen. Bei einem Aufruf, der etwas installiert oder prüft, `--registry=https://registry.npmjs.org/` angeben.

## Umsetzung (Agent, 2026-11-30)

**Vorweg:** Vor diesem Ticket lösten die Oberflächentests `editor.test.ts` und `search.test.ts` ATA aus, nachgewiesen. Beide Server haben eine offizielle Einstellung zum Abschalten. Codium nutzt sie jetzt in allen Testläufen, geschaltet an einer Stelle. In der App bleibt alles wie bisher.

### Befund

**Wie die Server npm aufrufen**, gelesen im Quelltext der mitgelieferten Versionen:
- **Nativer Server**, tsgo 7.0.2: Gebaut ist er aus typescript-go, Revision `2bd066d8`, gelesen aus der Programmdatei.
  - `cmd/tsgo/lsp.go` übergibt dem Server `exec.Command("npm", args...)` mit dem Zwischenspeicher als Arbeitsordner. Go sucht `npm` über PATH, findet `npm.cmd` und startet es über cmd.exe, mit der Umgebung des Servers, also mit den npm-Einstellungen des Rechners.
  - Der Zwischenspeicher ist `os.UserCacheDir()` + `Microsoft/TypeScript/7.0`, also `%LOCALAPPDATA%\Microsoft\TypeScript\7.0`.
  - **Wann:** Nach jeder neuen Momentaufnahme prüft die Sitzung jedes Projekt (`project/session.go`, `triggerATAForUpdatedProjects`). ATA gilt für Projekte ohne Konfiguration (implizite Projekte) immer, für `jsconfig.json` standardmässig und für `tsconfig.json` nur mit `typeAcquisition.enable` (`project/project.go`, `tsoptions/tsconfigparsing.go`).
  - **Was:** Beim ersten Mal legt er den Zwischenspeicher samt `package.json` an und ruft `npm install --ignore-scripts types-registry@latest` auf. Danach installiert er für jede nicht auflösbare Bibliothek `npm install --ignore-scripts @types/<name>@latest --save-dev …` (`project/ata/ata.go`).
- **typescript-language-server 6.1.0 mit dem tsserver des Projekts** (`project-tsserver`, TypeScript 6.0.3):
  - tsserver startet beim Start einen typingsInstaller-Prozess mit derselben Laufzeit, in der App Electron als Node, im Test `node.exe`. Der tut erst etwas, wenn ein Projekt Typen braucht; die Projektarten sind dieselben wie oben.
  - Dann legt er `%LOCALAPPDATA%\Microsoft\TypeScript\6.0` an und ruft über `execSync` `npm install … types-registry@latest` und danach die `@types` auf.
  - **npm:** Heisst die Laufzeit `node…`, nimmt er das `npm` daneben, sonst `npm` über PATH. typescript-language-server übergibt immer `--validateDefaultNpmLocation` (`_typingsInstaller.js`, `getDefaultNPMLocation`). Im Test fände er npm also auch ohne PATH, nämlich `C:\Program Files\nodejs\npm` neben `node.exe`.

**Offizielle Einstellungen zum Abschalten:**
- **Nativer Server:**
  - Nach `initialized` fragt er über `workspace/configuration` die Abschnitte `js/ts`, `typescript`, `javascript` und `editor` ab (`lsp/server.go`, `handleInitialized` → `RequestConfiguration`).
  - Massgeblich ist `js/ts` → `tsserver.automaticTypeAcquisition.enabled`; die ältere Form `typescript` → `disableAutomaticTypeAcquisition` gilt nur ohne die neue (`ls/lsutil/userpreferences.go`, `IsATADisabled`).
  - Die Abfrage läuft im Verteiler der Nachrichten, bevor er das nächste `didOpen` bearbeitet; die Einstellung gilt also vor dem ersten Projekt.
  - Über `initializationOptions` (`userPreferences`) liest er Einstellungen nur, wenn der Client `workspace/configuration` nicht kann. Codium kann es.
- **typescript-language-server:** `initializationOptions.disableAutomaticTypingAcquisition`. Er startet tsserver dann mit `--disableAutomaticTypingAcquisition`, und tsserver startet keinen typingsInstaller.

**Welche Tests ATA auslösen konnten.** Geprüft am Code und durch Läufe vor der Änderung, je Testdatei mit `LOCALAPPDATA` und npm-Zwischenspeicher in einem eigenen Temp-Ordner, npm nur von der öffentlichen Registry und ohne die npm-Einstellungen des Rechners. Der echte Ordner blieb dabei unberührt.

| Lauf | Tests | Ergebnis vorher |
|---|---|---|
| `npm test` | alle | keiner: Die schnellen Tests starten keine echten Sprachserver, nur den nachgemachten. Lauf im Temp-Ordner: kein npm-Aufruf. |
| `npm run test:slow` | `typescript.test.ts`, `typescriptCompletion.test.ts` | Die Beispielprojekte haben `tsconfig.json`, also kein ATA, auch nicht mit TypeScript 6. **Möglich** war es in „startet ohne Kennzeichen erst mit der ersten TypeScript-Datei“: `a.ts` ohne Konfiguration, implizites Projekt. Der Test endet aber gleich nach dem Start, im Lauf geschah nichts. Der Test aus Ticket 36 (JSX ohne Konfiguration) hätte ATA ausgelöst; sein Sonderweg verhinderte es. |
| `npm run test:ui` | `editor.test.ts`, `search.test.ts` | **ATA ausgelöst:** `.ts`-Dateien ohne `tsconfig.json` (`src/a/index.ts`, `src/App.ts`, `src/Other.ts`), der mitgelieferte native Server. Im Temp-Ordner entstand je Datei `Microsoft\TypeScript\7.0\package.json`, und npm lief mit `install --ignore-scripts types-registry@latest`. Sein Protokoll endet ohne Exit-Code, npm lief beim Schliessen der App also noch. Im echten Betrieb trifft das `%LOCALAPPDATA%\Microsoft\TypeScript\7.0`; dessen `package-lock.json` trägt die Zeit 11:11:07 von heute, mitten in den UI-Läufen von Ticket 39. |
| `npm run test:ui` | `typescript.test.ts`, `typescriptNavigation.test.ts`, `languageServerLog.test.ts`, `app.test.ts` | keiner: `tsconfig.json` bzw. ein nachgemachter tsserver. Lauf im Temp-Ordner: kein npm-Aufruf. |

Andere UI-Tests öffnen keine TypeScript- oder JavaScript-Dateien. `commit.test.ts` und `fileTree.test.ts` zeigen `.js`-Dateien nur im Baum.

### Entscheidungen

- **Offizielle Einstellungen statt abgeschnittenem PATH:**
  - Sie schalten ATA im Server selbst ab, für alle drei Arten (`bundled-native`, `project-native`, `project-tsserver`).
  - Ein PATH ohne npm hätte bei TypeScript 6 im Test nicht gegriffen, weil der typingsInstaller das `npm` neben `node.exe` nimmt. Zudem hätte er auch Git, Shells und andere Kindprozesse der Server betroffen.
  - Der native Server bekommt beide Formen, damit auch ein älterer oder neuerer nativer Server eines Projekts eine davon versteht.
- **Eine Stelle für alle Testläufe:** `testModeCoreOptions` in `src/main/testMode.ts` sagt, was Tests am App-Kern abschalten; heute ist das nur der Testschalter `disableTypeAcquisitionForTests`.
  - Der Hauptprozess übernimmt es im Testmodus (`CODIUM_TEST_HIDDEN=1`). Damit gilt es für alle Oberflächentests über `launchCodium`, für den Wächter-Test über `guardStarter.ts` und für das gepackte Paket.
  - `createTestCore` übernimmt es für jeden Kern der Teststelle 1, im schnellen und im langsamen Lauf.
  - Der Sprach-Dienst setzt den Schalter an einer Stelle um (`launchFor` → `withoutTypeAcquisition` in `typescriptServer.ts`) und antwortet auf `workspace/configuration` je Abschnitt aus den Angaben des Starts.
  - So muss kein einzelner Test daran denken.
- **App unverändert:** Ohne Testmodus gibt `testModeCoreOptions` nichts zurück. Der Server bekommt dann genau die Angaben wie vorher: `{}` auf jede Abfrage und dieselben `initializationOptions`.
- **Sonderweg aus Ticket 36 aufgegangen:** Der langsame Test „stürzt nicht ab, wenn beim Start eine Java-Datei offen ist …“ startet jetzt mit der normalen Umgebung des Testgerüsts, ohne PATH aus System32 und ohne eigenes `LOCALAPPDATA`. Die Schlussprüfung auf `node_modules` im Temp-Ordner ist weg; den Nachweis führt `test/slow/typeAcquisition.test.ts`.
- **Nachweis im Temp-Ordner** (`test/support/typeAcquisition.ts`): Beide Server legen ihren Zwischenspeicher an, bevor sie npm aufrufen, und npm schreibt bei jedem Aufruf ein Protokoll in seinen Zwischenspeicher. Die Testhilfe legt beides in einen Temp-Ordner:
  - `LOCALAPPDATA` und `npm_config_cache`;
  - leere Dateien für die npm-Einstellungen des Benutzers und die globalen, zwei getrennte, denn dieselbe Datei für beide lehnt npm ab („double-loading config“);
  - `npm_config_registry=https://registry.npmjs.org/`, ohne `audit` und `fund`.

  So sehen die Tests jeden Typ-Erwerb, und versagt das Abschalten, bleibt der echte Ordner trotzdem unberührt. `codiumTestEnv` lässt eine Variable aus `env` jetzt die gleichnamige in jeder Schreibweise ersetzen.

### Geänderte Dateien

- `src/main/core/language/typescriptServer.ts`: `TYPE_ACQUISITION_OFF_CONFIGURATION`, `withoutTypeAcquisition`, `configuration` in `TypeScriptLaunch`.
- `src/main/core/language/languageService.ts`: Option `disableTypeAcquisitionForTests`; `launchFor` wendet sie an; `answer` beantwortet `workspace/configuration` je Abschnitt.
- `src/main/core/appCore.ts`: Option `disableTypeAcquisitionForTests`, an den Sprach-Dienst weitergereicht.
- `src/main/testMode.ts`: `testModeCoreOptions`. `src/main/main.ts` übernimmt sie.
- `test/support/core.ts`: übernimmt `testModeCoreOptions`; `typeAcquisition: true` nur für Tests, die das Verhalten der App brauchen.
- `test/support/fakeLspServer.ts`: Mit `FAKE_LSP_ASK_CONFIGURATION=1` schreibt er `initializationOptions` mit und fragt `workspace/configuration` ab wie der native Server.
- `test/support/typeAcquisition.ts` (neu), `test/support/launchApp.ts` (Schreibweise der Variablen).
- Tests: `test/main/typeAcquisition.test.ts`, `test/slow/typeAcquisition.test.ts`, `test/ui/typeAcquisition.test.ts` (neu); `test/slow/typescript.test.ts` (Sonderweg entfernt).
- Doku: Spezifikation (Sprachverständnis, Testmodus, Teststellen 1 und 2), `docs/offene-punkte.md` (Punkt „Gemeinsamer Typ-Zwischenspeicher“ gestrichen, das Verhalten der App unter „Bekannte Grenzen“), Spielregeln zum Testmodus in `docs/tickets/README.md`.

### Tests

- **Schnell, `test/main/typeAcquisition.test.ts`:**
  - „schaltet nur der Testmodus ab“: `testModeCoreOptions` gibt ohne `CODIUM_TEST_HIDDEN=1` nichts zurück, auch nicht mit `CODIUM_TEST_HIDDEN=0` oder den übrigen Variablen des Testmodus.
  - Nativer Server: `withoutTypeAcquisition` setzt nur die Antworten auf `workspace/configuration`, keine `initializationOptions`.
  - Mit dem nachgemachten Server als typescript-language-server (TypeScript 5 im Projekt):
    - **wie in der App** (`typeAcquisition: true`): dieselben `initializationOptions` wie vorher und `{}` auf alle vier Abschnitte;
    - **in Tests:** `disableAutomaticTypingAcquisition: true` und die Antworten für `js/ts` und `typescript`.
- **Langsam, `test/slow/typeAcquisition.test.ts`:**
  - Alle drei echten Server: mitgeliefertes TypeScript 7, TypeScript 7 und TypeScript 6 im Projekt.
  - Das Projekt ist `app.js` ohne Konfiguration, mit `import $ from 'jquery'`, jQuery nicht installiert.
  - Nach dem ersten Hover wartet der Test 5 s. Dann gibt es keinen npm-Aufruf (keine npm-Protokolle) und keinen Zwischenspeicher unter `Microsoft\TypeScript`.
- **Oberfläche, `test/ui/typeAcquisition.test.ts`:**
  - Die echte App im Testmodus mit demselben Projekt (mit `// @ts-check`).
  - Sobald Monaco einen Fehler des Servers unterstreicht, wartet der Test 5 s. Dann gibt es weder npm-Aufrufe noch einen Zwischenspeicher.

**Gegenproben** (Dateien vorher als Kopie gesichert und danach daraus zurückgeholt):
- **Ohne den Schalter im Sprach-Dienst:** `launchFor` gab den Start unverändert zurück.
  - Der schnelle Test „in Tests“ war rot (`initializationOptions` ohne `disableAutomaticTypingAcquisition`).
  - Der langsame Test war bei allen drei Servern rot, mit echtem Typ-Erwerb im Temp-Ordner:

    | Server | Zwischenspeicher nach dem Hover | erster npm-Aufruf | npm-Aufrufe | geladen |
    |---|---|---|---|---|
    | mitgeliefert, nativ | 2 ms | 1,0 s | `types-registry@latest`, danach fünfmal `@types/jquery@latest` | `types-registry`, `@types/jquery` |
    | TypeScript 7 im Projekt | 1 ms | 0,5 s | `types-registry@latest`, zweimal `@types/jquery@latest` | ebenso |
    | TypeScript 6 im Projekt | 115 ms | 0,6 s | `types-registry@latest`, `@types/jquery@ts6.0 @types/react@ts6.0` | dazu `@types/react` und `csstype` |

    Die Wartezeit von 5 s reicht also weit.
  - Ein erster Versuch zeigte nur den Zwischenspeicher, aber keine npm-Protokolle: Die Testhilfe gab npm damals dieselbe leere Datei als Benutzer- und als globale Einstellung, und npm brach ab, bevor es ein Protokoll schrieb. Seither sind es zwei Dateien.
- **Ohne die Übernahme im Hauptprozess** (`...testModeCoreOptions(testMode)` in `main.ts` ausser Kraft, neu gebaut): Der Oberflächentest war rot, mit `types-registry@latest` und fünfmal `@types/jquery@latest`.
- Danach waren alle drei grün.
- `%LOCALAPPDATA%\Microsoft\TypeScript` blieb während aller dieser Arbeiten unverändert. Geprüft habe ich Namen und Zeitstempel der Versionsordner, ihrer Dateien und von `node_modules` bzw. `@types`, verglichen mit einer Liste vom Beginn.

### Testläufe (2026-11-30, nacheinander und allein im Checkout)

| Lauf | Ergebnis | Dauer |
|---|---|---|
| `npm run typecheck` | grün | 2 s |
| `npm test` | 593 von 593 grün (64 Dateien) | 44 s |
| `npm run test:slow` | 44 von 44 grün (10 Dateien), nichts übersprungen | 160 s |
| `npm run test:ui` | 112 von 112 grün (31 Dateien) | 508 s mit Bau |

- **Standby:** Laut Ereignisprotokoll keiner während der Läufe. Das letzte Kernel-Power-Ereignis (506) lag um 11:27:33 vor allen Läufen (11:54 bis 12:08), danach kam keines mehr.
- **Danach:**
  - keine Prozesse aus dem Checkout, keine `codium-*`-Ordner im Temp-Ordner, keine Meldung der Schlussprüfung;
  - `%LOCALAPPDATA%\Microsoft\TypeScript` unverändert gegenüber der Liste vom Beginn, auch nach dem vollen UI-Lauf mit `editor.test.ts` und `search.test.ts`;
  - kein wackeliger Test rot.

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

- [ ] Im Ticket steht, welche Tests ATA vorher auslösen konnten und auf welchem Weg.
- [ ] Ein Test belegt: im Testmodus keine Typpakete; Gegenprobe rot, mit `LOCALAPPDATA` im Temp-Ordner.
- [ ] Ein Test belegt, dass ausserhalb des Testmodus nichts abgeschaltet wird.
- [ ] Der Mechanismus sitzt an einer zentralen Stelle; der Sonderweg aus Ticket 36 im langsamen TypeScript-Test ist darin aufgegangen oder begründet beibehalten.
- [ ] `npm run typecheck`, `npm test`, `npm run test:slow` (soweit er sich auf dem Rechner ausführen lässt) und `npm run test:ui` sind grün.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage.
- **Der echte Ordner** `%LOCALAPPDATA%\Microsoft\TypeScript` darf nur gelesen werden, etwa Liste und Zeitstempel, um zu sehen, ob Tests dort geschrieben haben. Nichts darin löschen oder ändern.
- **npm:** `%USERPROFILE%\.npmrc` nicht lesen. Bei einem Aufruf, der etwas installiert oder prüft, `--registry=https://registry.npmjs.org/` angeben.

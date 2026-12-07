# Tickets für Codium 1

Die Tickets zerlegen die [Spezifikation](../specs/codium-v1.md) in Abschnitte, die sich einzeln umsetzen lassen. Jedes Ticket ist ein durchgehender Schnitt (Kern, Oberfläche, Tests) und lässt sich für sich prüfen. Die Reihenfolge folgt den Etappen der Spezifikation; nach jeder Etappe steht eine benutzbare App.

## Spielregeln

- **AFK** (Status `ready-for-agent`): Ein Agent setzt das Ticket allein um.
  - Er erfüllt die **„Akzeptanzkriterien“**, die alle automatisch oder am Code prüfbar sind, und liefert einen lauffähigen Stand (`npm start`, bei Bedarf ein gebautes Paket).
  - Für den Abschnitt **„Abnahme von Hand“** liefert er eine kurze Prüfliste. Die Abnahme machst du selbst, wenn es passt, nicht nach jedem Ticket; Abweichungen erfasst du als neue Tickets. (Für Codium 1 war das Ticket 22, abgeschlossen am 2026-11-23.)
  - Agenten installieren den Installer nicht über eine bestehende Codium-Installation. Zum Prüfen dient `npm start` mit eigenem Entwicklungs-Datenordner bzw. das ungepackte Paket (`release/win-unpacked`).
- **HITL** (Status `ready-for-human`): Das Ticket braucht dich laufend, zum Beispiel für Rückmeldungen.
  - **Bilder zur Freigabe** (Entwürfe, Varianten, eingebauter Stand) liegen als Seite `entwuerfe/<ticket>/index.html` im Wurzelordner des Repos, damit du sie im Browser ansehen kannst. Der Ordner ist von Git ausgenommen (`/entwuerfe/` in `.gitignore`), Bilder werden nicht committet; ins Ticket kommt die Entscheidung in Worten. Ist das Ticket abgeschlossen, wird der Ordner gelöscht, sofern nichts davon weiter gebraucht wird (Wunsch des Nutzers, 2026-11-26).
- **Ablauf pro Ticket:**
  1. **Eigener Branch:** Jedes Ticket wird auf einem eigenen Branch ab `main` umgesetzt, benannt nach dem Ticket (etwa `ticket/05-editor-und-tabs`).
  2. **Umsetzen**, bis die Akzeptanzkriterien erfüllt und alle Testläufe grün sind.
  3. **Review durch einen weiteren Agenten:** Ein zweiter Agent, der an der Umsetzung nicht beteiligt war, prüft die Änderungen des Branches gegen Ticket, Spezifikation und diese Spielregeln. Er bekommt Ticket und Branch, nicht die Einschätzung des umsetzenden Agenten, damit sein Blick unabhängig bleibt.
  4. **Befunde gemeinsam einarbeiten:** Der umsetzende Agent (Entwickler) und der Review-Agent gehen die Befunde zusammen durch und arbeiten ein, was sinnvoll ist. Im Ticket hält ein Abschnitt „Review“ kurz fest, was eingearbeitet wurde und welche Befunde mit welcher Begründung verworfen wurden.
  5. **Abschluss:** Die erfüllten Akzeptanzkriterien im Ticket abhaken; die Punkte unter „Abnahme von Hand“ bleiben offen, bis der Nutzer sie prüft. Status im Ticket auf `erledigt` mit Datum setzen, ebenso den Stand in der Übersicht unten. Die Prüfliste „Abnahme von Hand“ aktualisieren, falls sich etwas ergeben hat. Danach den Branch nach `main` mergen; die Testläufe sind auch nach dem Merge grün.
  - **Wann ein Branch:** Nur die Umsetzung von Features und Fixes läuft auf einem eigenen Branch. Neue Tickets, Spezifikationen und andere Definitionen kommen direkt auf `main`.
  - **Alles bleibt lokal:** Ticket-Branches werden nicht gepusht, und es gibt keine Pull Requests. Gemergt wird lokal nach `main`. Gepusht wird nur, wenn der Nutzer es ausdrücklich verlangt.
  - **Branches löschen:** Ein Branch wird erst gelöscht, wenn er vollständig nach `main` gemergt ist (alle seine Commits sind in `main` enthalten) oder wenn der Nutzer es ausdrücklich sagt.
  - Ein Ticket gilt als erledigt, wenn die automatischen Kriterien erfüllt sind, alle Testläufe grün sind, das Review eingearbeitet ist und der Branch lokal auf `main` gemergt ist.
- **Der Desktop des Nutzers ist tabu:** Agenten senden keine echten Maus- oder Tastatureingaben, holen keine Fenster in den Vordergrund und ändern keine Systemeinstellungen, auch nicht vorübergehend. Geprüft wird über Tests, über Playwright mit den Entwicklerwerkzeugen der App (Chrome DevTools Protocol) und über Screenshots der eigenen Seite. Was sich nur mit echter Bedienung prüfen lässt, kommt in die Prüfliste „Abnahme von Hand“.
- **Testmodus der App** (eingeführt in Ticket 01): Für jede Prüfung der echten App (`npm start`, `electron .`, Playwright oder die gebaute `Codium.exe`) mindestens `CODIUM_TEST_HIDDEN=1` und `CODIUM_TEST_DATA_DIR=<Temp-Ordner>` setzen. Ohne beide die App nie starten.
  - `CODIUM_TEST_HIDDEN=1`:
    - Fenster öffnen ausserhalb des Bildschirms, nicht aktivierbar (Windows bringt sie nie in den Vordergrund) und ohne Taskleisten-Eintrag, und speichern ihre Lage nicht.
    - „Nach vorne holen“, „Open in Explorer“, das Öffnen externer Programme und die Zwischenablage werden nicht ausgeführt, sondern im Hauptprozess aufgezeichnet. Playwright liest die Aufzeichnung über die Auswertung im Hauptprozess.
    - Der Papierkorb ist ein Ordner im Test-Datenordner.
    - Die TypeScript-Server laden keine Typpakete über npm (ATA) in den gemeinsamen Ordner `%LOCALAPPDATA%\Microsoft\TypeScript`, und ihr LOCALAPPDATA zeigt in den Datenordner; dasselbe gilt für jeden Kern des Testgerüsts (`testModeCoreOptions`, Ticket 40).
  - `CODIUM_TEST_DATA_DIR` ersetzt `%APPDATA%` als Wurzel des Datenordners (eigene Daten, eigene Einzelinstanz-Sperre). Ein umgeleitetes `APPDATA` allein genügt nicht.
  - `CODIUM_TEST_PICK_DIR=<Ordner>` beantwortet jede Ordnerauswahl; ohne die Variable gilt die Auswahl als abgebrochen.
  - `CODIUM_TEST_NO_GIT=1` lässt Codium so tun, als fehle Git.
  - `CODIUM_TEST_GUARD_PIPE=<benannte Pipe>` (Wächter, Ticket 27): Die Starthilfe hält die Pipe offen. Endet der Testprozess, schliesst Windows sie, und Codium beendet sich samt Kindprozessen. Die Starthilfe setzt die Variable selbst.
- **Electron nie direkt starten:** Kein `electron .`, `npm start`, `timeout … electron.exe` o. ä., auch nicht mit eigenen Wegwerf-Skripten und auch nicht kurz. Ein solcher Start läuft ohne den Schutz des Testmodus, und eine Ausnahme beim Laden zeigt einen Fehlerdialog auf dem Desktop des Nutzers (bei Ticket 02 zweimal passiert). Wer etwas an der echten App oder an Electron selbst ausprobieren will, schreibt einen Playwright-Test über die Starthilfe (`launchCodium`).
  - Einzige Ausnahme: der Test des Wächters (Ticket 27). Er muss den Prozess, der Codium startet, hart beenden können, und das geht mit dem Testprozess selbst nicht; deshalb startet `test/support/guardStarter.ts` Codium aus einem eigenen Node-Prozess. Der Starter prüft selbst, dass der Testmodus gesetzt ist und der Datenordner im Temp-Ordner liegt, und der Test prüft die Fenster dieser Instanz nur lesend (nicht aktivierbar, auf keinem Bildschirm, nicht im Vordergrund).
- **Gebaute App:** Das gepackte `release\win-unpacked\Codium.exe` ignoriert `NODE_OPTIONS`. Prüfungen am gepackten Paket nur mit gesetztem Testmodus oder ohne Fenster (`ELECTRON_RUN_AS_NODE`), über `npm run test:packaged`.
- **Debug-Ports:** Für die Entwicklerwerkzeuge der App immer einen zufälligen hohen Port verwenden, nie 9222 oder 9333. Nur mit Seiten der eigenen App verbinden.
- **Shell und Zwischenablage in Prüfungen:**
  - In der echten App nie Befehle in eine PowerShell mit dem echten Profil tippen, sonst landen sie im PSReadLine-Verlauf des Nutzers. Das Testgerüst stellt cmd als Shell ein. Wo PowerShell nötig ist, `APPDATA` und `USERPROFILE` auf einen Temp-Ordner umleiten.
  - In Playwright-Tests kein Kopieren, Ausschneiden oder Einfügen in Editor oder Terminal; das ginge in die echte Zwischenablage.
- **Git:**
  - Tests und Prüfungen arbeiten nur mit Temp-Repositories. Als Remote dient ein lokales Bare-Repository; echte Git-Server werden nie angesprochen.
  - Die Git-Konfiguration des Rechners wird abgeschirmt: `GIT_CONFIG_GLOBAL` auf eine Temp-Datei, `GIT_CONFIG_NOSYSTEM=1`. Benutzername, E-Mail und Standardbranch setzen die Tests selbst. Das gilt auch für die per Playwright gestartete App.
  - Codium führt in Prüfungen nie Git-Aktionen auf dem Repository aus, in dem der Agent arbeitet.
- **Netz:**
  - Downloads aus öffentlichen Paketquellen sind erlaubt: npm, GitHub-Releases, download.eclipse.org, Maven Central, services.gradle.org.
  - Git-Remotes und Datenbanken ausserhalb des eigenen Testaufbaus bleiben tabu.
  - Tests, die Netz brauchen, laufen nur im langsamen Lauf und werden ohne Netz mit klarer Meldung übersprungen.
- **Java:**
  - Die Maven-Tests verwenden eine eigene Maven-Einstellungsdatei (Maven Central) und ein lokales Repository im Test-Zwischenspeicher, nie `~/.m2` des Nutzers.
  - Gradle verwendet ein eigenes `GRADLE_USER_HOME` im Test-Zwischenspeicher; Gradle-Daemons werden nach den Tests gestoppt.
  - Arbeitsdaten von jdtls liegen im Test-Datenordner.
  - Der Test-Zwischenspeicher ist ein von Git ausgenommener Ordner im Projekt (eingeführt in Ticket 01) und darf zwischen Läufen bestehen bleiben.
- **Datenbank:** Nur gegen PostgreSQL aus embedded-postgres testen, immer auf einem freien Zufallsport, nie 5432, Host und Port ausdrücklich gesetzt, Server nach den Tests gestoppt. Nie gegen echte Datenbanken.
- **Aufräumen:** Tests hinterlassen keine Prozesse (Shells, Sprachserver, Gradle-Daemons, PostgreSQL) und keine Temp-Ordner, ausser dem Test-Zwischenspeicher.
  - Als Netz dient die Schlussprüfung je Testlauf (Ticket 27, `test/support/finalCheck.ts`): Sie beendet verwaiste Prozesse aus diesem Checkout und entfernt Temp-Ordner des Laufs, jeweils mit Meldung. Eine solche Meldung heisst, dass ein Test nicht selbst aufgeräumt hat. Läuft gleichzeitig ein anderer Testlauf im selben Checkout, meldet sie verwaiste Prozesse nur, statt sie zu beenden (etwa einen Gradle-Daemon, den jener Lauf gerade wieder benutzt). Andere Läufe erkennt sie nur an der Schreibweise des Pfads zu `vitest.mjs`: Ein Lauf über einen 8.3-Namen, ein `subst`-Laufwerk oder eine Junction zum selben Checkout zählt nicht als gleichzeitiger Lauf. Und ein offener Vitest im Watch-Modus unterdrückt das Beenden ganz, solange er läuft.
- **Testläufe** (eingeführt in Ticket 01): Ein Ticket fügt seine Tests dem passenden Lauf hinzu; alle Läufe bleiben grün.
  - `npm test`: schnell, bei jedem Ticket
  - `npm run test:slow`: Sprachserver, Terminal, Datenbank, Netz
  - `npm run test:ui`: Playwright gegen `dist/` mit dem Electron aus den Entwicklungsabhängigkeiten
  - `npm run test:packaged`: Prüfungen am gepackten Paket ohne Fenster
  - **Keine Grossmessungen ohne Rückfrage:** Messungen oder Proben, die Projekte mit Tausenden Dateien auf der Platte anlegen, laufen nur nach Rückfrage beim Nutzer bzw. Koordinator und nicht wiederholt. Leistung lieber mit Daten im Speicher prüfen (Einheitstests). Die normalen Testläufe dürfen so oft laufen wie nötig (Wunsch des Nutzers, 2026-11-26).
- **Vorlage THub** (`C:\workspace\THub`, ein Projekt desselben Nutzers):
  - `src/main/workspace/ports.ts`: Ports des Kerns
  - `src/main/main.ts`: Testmodus mit `THUB_TEST_HIDDEN`, `THUB_TEST_DATA_DIR`, `THUB_TEST_PICK_DIR`
  - `src/main/ptyManager.ts`: Terminal mit node-pty
  - `package.json`, Abschnitt `build.asarUnpack`: native Teile ausserhalb des App-Archivs
  - `docs/tickets/README.md`: Spielregeln, auf denen diese beruhen
- Begriffe wie „Projekt-Kern“, „Dienst“, „Port“, „Vertrag“, „Werkzeugfenster“ oder „Änderungsbalken“ sind in der Spezifikation erklärt. Vor jedem Ticket die dort genannten Abschnitte lesen.

## Übersicht

Stand 2026-12-07: Codium 1 ist abgeschlossen, Tickets 01 bis 23 erledigt. Die Abnahme von Hand macht der Nutzer im Alltag ([Prüfliste](../abnahme.md)); Abweichungen werden neue Tickets. Auch die später dazugekommenen Tickets 24 bis 41 sind erledigt. Bei Ticket 30 (Absturz des TypeScript-Servers) blieb die Ursache offen; dank seines Protokolls ist sie inzwischen gefunden und in Ticket 36 behoben. Offen sind die Tickets 42 (etwas mehr Abstand zwischen den Datei-Tabs), 43 (schönere Dialoge), 44 (Dateien per Drag-and-drop verschieben), 45 (Projekt in diesem oder einem neuen Fenster öffnen) und 46 (Code in der Markdown-Vorschau). Offene Punkte, Entscheide und bekannte Grenzen: [offene-punkte.md](../offene-punkte.md).

| Nr. | Ticket | Typ | Blockiert durch | Etappe | Stand |
|---|---|---|---|---|---|
| 01 | [Kern-Gerüst, Ports, Zustand und Testläufe](01-kern-geruest.md) | AFK | – | 1 | erledigt |
| 02 | [Projektfenster, Willkommensfenster, Beenden und Wiederöffnen](02-projektfenster.md) | AFK | 01 | 1 | erledigt |
| 03 | [Layout: Kopfzeile, Werkzeugfenster, Statusleiste, Meldungen, Rückfragen](03-layout.md) | AFK | 02 | 1 | erledigt |
| 04 | [Datei-Dienst und Dateibaum](04-dateibaum.md) | AFK | 03 | 1 | erledigt |
| 05 | [Monaco und Tabs](05-editor-und-tabs.md) | AFK | 04 | 1 | erledigt |
| 06 | [Tab-Menü, Tastenbelegung und Schriftgrösse](06-tab-menue-und-tastenkuerzel.md) | AFK | 05 | 1 | erledigt |
| 07 | [Automatisches Speichern, Kodierung und Änderungen von aussen](07-speichern.md) | AFK | 05 | 1 | erledigt |
| 08 | [Dateisuche, zuletzt geöffnete Dateien, Projektsuche und „Find“](08-suche.md) | AFK | 05 | 1 | erledigt |
| 09 | [Einstellungen, JDK-Erkennung, Voraussetzungen und README](09-einstellungen-und-voraussetzungen.md) | AFK | 05 | 1 | erledigt |
| 10 | [Repository klonen](10-klonen.md) | AFK | 09 | 1 | erledigt |
| 11 | [Terminal](11-terminal.md) | AFK | 06, 09 | 2 | erledigt |
| 12 | [Sprach-Dienst mit TypeScript: Definition, Verwendungen, Hover, Fehler](12-sprach-dienst-typescript.md) | AFK | 06, 07, 08 | 3 | erledigt |
| 13 | [Vervollständigung, semantische Färbung, Symbolsuche, Zurück und Vor](13-vervollstaendigung-und-navigation.md) | AFK | 06, 12 | 3 | erledigt |
| 14 | [Java-Sprachserver](14-java.md) | AFK | 09, 13 | 3 | erledigt |
| 15 | [Git-Dienst, Git-Konsole und Branches](15-git-und-branches.md) | AFK | 07, 09 | 4 | erledigt |
| 16 | [Änderungsansicht und Commit](16-commit.md) | AFK | 06, 15 | 4 | erledigt |
| 17 | [Vergleichsansicht und Änderungsbalken](17-vergleich-und-balken.md) | AFK | 16 | 4 | erledigt |
| 18 | [Fetch, Pull, Push und Konflikte](18-fetch-pull-push.md) | AFK | 16 | 4 | erledigt |
| 19 | [Git-Log mit Graph](19-git-log.md) | AFK | 17 | 5 | erledigt |
| 20 | [Datenbank: Verbindungen und Baum](20-datenbank-verbindungen.md) | AFK | 03 | 6 | erledigt |
| 21 | [Datenbank: Tabelleninhalt und Bearbeiten](21-datenbank-tabellen.md) | AFK | 05, 20 | 6 | erledigt |
| 22 | [README und Abnahme auf einem frischen Rechner](22-abschluss.md) | HITL | alle | – | erledigt |
| 23 | [Markdown-Vorschau](23-markdown-vorschau.md) | AFK | 05 | 1 | erledigt |
| 24 | [Logo und App-Symbol](24-logo.md) | HITL | – | – | erledigt |
| 25 | [Oberfläche näher an IntelliJ: runde Formen, Branch-Dropdown mit Symbolen](25-intellij-oberflaeche.md) | HITL | – | – | erledigt |
| 26 | [Zweimal Shift: Dateien suchen](26-doppelt-shift.md) | AFK | – | – | erledigt |
| 27 | [Testwerkzeuge: Fokus, Aufräumen, wackelige Tests](27-testwerkzeuge.md) | AFK | – | – | erledigt |
| 28 | [Scrollbalken im Code-Bereich wie in IntelliJ](28-scrollbalken.md) | HITL | – | – | erledigt |
| 29 | [Dateibaum: Zuklappen schliesst Unterordner, Git-Farben wie in IntelliJ](29-dateibaum-zuklappen-und-farben.md) | HITL | – | – | erledigt |
| 30 | [TypeScript-Server stürzt in einem Java-Projekt mit Web-Oberfläche wiederholt ab](30-typescript-server-absturz.md) | AFK | – | – | erledigt (Ursache offen) |
| 31 | [Branch-Anzeige breiter, Branches im Dropdown in Ordnern, zuletzt benutzte Branches](31-branch-anzeige-und-ordner.md) | AFK | – | – | erledigt |
| 32 | [Java-Dateien im Dateibaum mit Symbol je Art, ohne Endung](32-java-symbole-im-dateibaum.md) | HITL | – | – | erledigt |
| 33 | [Branch-Dropdown: Untermenü erst per Klick, Schliessen bei jedem Klick daneben](33-branch-dropdown-klick.md) | AFK | – | – | erledigt |
| 34 | [Scrollbalken in der ganzen App wie im Code-Bereich, 9 px breit](34-scrollbalken-ueberall.md) | AFK | – | – | erledigt |
| 35 | [Symbole für JSON-, JavaScript-, JSX- und Markdown-Dateien wie in IntelliJ](35-dateisymbole-json-js-md.md) | HITL | – | – | erledigt |
| 36 | [TypeScript-Server stürzt ab, weil er beim Start offene Java-Dateien gemeldet bekommt](36-typescript-absturz-java-dokument.md) | AFK | – | – | erledigt |
| 37 | [Datenbank: Lange Werte gekürzt anzeigen, vollständig mit einem Griff](37-datenbank-lange-werte-gekuerzt.md) | AFK | – | – | erledigt |
| 38 | [Datenbank: Rückfrage beim Schliessen des Fensters und bei „Exit“ mit offenen Tabellen-Änderungen](38-datenbank-rueckfrage-beim-schliessen.md) | AFK | – | – | erledigt |
| 39 | [Monacos eingebaute dompurify-Kopie auf die aktuelle Version heben](39-dompurify-in-monaco.md) | AFK | – | – | erledigt |
| 40 | [Typpakete von npm (ATA) in allen Testläufen abschalten](40-typpakete-in-tests-abschalten.md) | AFK | – | – | erledigt |
| 41 | [Viele Tabs im Terminal und in „Find“: Leiste scrollt, Titel bleiben einzeilig, Knöpfe bleiben sichtbar](41-werkzeugfenster-tabs-ueberlauf.md) | AFK | – | – | erledigt |
| 42 | [Etwas mehr Abstand zwischen den Datei-Tabs](42-abstand-datei-tabs.md) | HITL | – | – | offen |
| 43 | [Schönere Dialoge, zum Beispiel beim Löschen einer Datei](43-dialoge-verschoenern.md) | HITL | – | – | offen |
| 44 | [Dateien und Ordner im Dateibaum per Drag-and-drop verschieben](44-dateien-per-drag-and-drop-verschieben.md) | AFK | – | – | offen |
| 45 | [Weiteres Projekt öffnen: Auswahl zwischen diesem und einem neuen Fenster](45-projekt-in-diesem-oder-neuem-fenster.md) | AFK | – | – | offen |
| 46 | [Markdown-Vorschau: Code-Blöcke schöner dargestellt und besser eingefärbt](46-markdown-vorschau-code.md) | HITL | – | – | offen |

```mermaid
flowchart LR
  T01[01 Kern-Gerüst] --> T02[02 Projektfenster]
  T02 --> T03[03 Layout]
  T03 --> T04[04 Dateibaum]
  T04 --> T05[05 Monaco + Tabs]
  T05 --> T06[06 Tab-Menü + Kürzel]
  T05 --> T07[07 Speichern]
  T05 --> T08[08 Suche]
  T05 --> T09[09 Einstellungen + Voraussetzungen]
  T09 --> T10[10 Klonen]
  T06 --> T11[11 Terminal]
  T09 --> T11
  T06 --> T12[12 Sprach-Dienst TS]
  T07 --> T12
  T08 --> T12
  T06 --> T13[13 Vervollständigung + Navigation]
  T12 --> T13
  T09 --> T14[14 Java]
  T13 --> T14
  T07 --> T15[15 Git + Branches]
  T09 --> T15
  T06 --> T16[16 Commit]
  T15 --> T16
  T16 --> T17[17 Vergleich + Balken]
  T16 --> T18[18 Fetch/Pull/Push]
  T17 --> T19[19 Git-Log]
  T03 --> T20[20 DB Verbindungen]
  T05 --> T21[21 DB Tabellen]
  T20 --> T21
  T10 --> T22[22 Abschluss]
  T11 --> T22
  T14 --> T22
  T18 --> T22
  T19 --> T22
  T21 --> T22
  T05 --> T23[23 Markdown-Vorschau]
  T23 --> T22
  T24[24 Logo]
  T25[25 IntelliJ-Oberfläche]
  T26[26 Zweimal Shift]
  T27[27 Testwerkzeuge]
  T28[28 Scrollbalken]
  T29[29 Dateibaum und Git-Farben]
  T30[30 TypeScript-Absturz]
  T31[31 Branch-Anzeige und Ordner]
  T32[32 Java-Symbole im Baum]
  T33[33 Branch-Dropdown per Klick]
  T34[34 Scrollbalken überall]
  T35[35 Dateisymbole JSON/JS/MD]
  T36[36 TypeScript-Absturz: Java-Dokumente]
  T37[37 Datenbank: lange Werte]
  T38[38 Datenbank: Rückfrage beim Schliessen]
  T39[39 dompurify in Monaco]
  T40[40 ATA in Tests aus]
  T41[41 Viele Tabs im Terminal und in Find]
  T42[42 Abstand der Datei-Tabs]
  T43[43 Schönere Dialoge]
  T44[44 Verschieben per Drag-and-drop]
  T45[45 Projekt in diesem oder neuem Fenster]
  T46[46 Code in der Markdown-Vorschau]
  T30 --> T36
```

**Reihenfolge:** nach Etappen, also 01 bis 10 und 23 (gleich nach 05, weil Markdown-Dateien im Alltag schon jetzt wichtig sind), dann 11, dann 12 bis 14, dann 15 bis 18, dann 19, dann 20 und 21, zuletzt 22. Die Tickets 24 (Logo), 25 (Oberfläche näher an IntelliJ) und 26 (zweimal Shift für die Dateisuche) kamen nach Codium 1 dazu; sie hängen nicht voneinander ab. Ticket 27 (Testwerkzeuge) kam danach aus den Erfahrungen mit ihren Testläufen dazu. Ticket 28 (Scrollbalken im Code-Bereich wie in IntelliJ) kam danach auf Wunsch des Nutzers dazu und setzt Ticket 25 fort. Ticket 29 (Dateibaum: Zuklappen schliesst Unterordner, Git-Farben wie in IntelliJ) kam gleich danach dazu; beide hängen nicht voneinander ab. Ticket 30 (wiederholter Absturz des TypeScript-Servers im installierten Codium 0.2.0) kam danach als Fehlermeldung des Nutzers dazu und hängt von keinem ab. Ticket 31 (Branch-Anzeige breiter, Branches im Dropdown in Ordnern, zuletzt benutzte Branches) kam danach auf Wunsch des Nutzers dazu; es hängt von keinem ab, sein Zuklappen soll aber zu Ticket 29 passen. Ticket 32 (Java-Dateien im Dateibaum mit Symbol je Art, ohne Endung) kam danach auf Wunsch des Nutzers dazu; es hängt von keinem ab, berührt aber wie Ticket 29 den Dateibaum.

**Parallel möglich**, wenn es schneller gehen soll:
- 06, 07, 08, 09 und 23 nach 05
- 10 neben 06 bis 08, sobald 09 fertig ist
- 17 und 18
- 20 ist nur durch 03 blockiert und könnte vorgezogen werden; die vereinbarte Reihenfolge stellt die Datenbank aber bewusst ans Ende.

Tickets, die gleichzeitig am Vertrag, an der Tastenbelegung oder am Projekt-Zustand arbeiten, sollten nacheinander zusammengeführt werden.

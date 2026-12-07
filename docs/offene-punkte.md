# Offene Punkte nach Codium 1

Stand 2026-11-22, nach den Tickets 01 bis 21 und 23 und dem Agenten-Teil von Ticket 22. Die Abnahme von Hand steht in
[abnahme.md](abnahme.md); was Codium 1 bewusst weglässt, in der Spezifikation unter
[„Ausserhalb des Umfangs“](specs/codium-v1.md#ausserhalb-des-umfangs). Die Abschnitte „Review“ der einzelnen Tickets
erklären die Hintergründe.

## Zu entscheiden

1. **Sehr grosse Werte im Tabelleninhalt** (Ticket 21): Erledigt. Entschieden am 2026-11-30, umgesetzt in
   [Ticket 37](tickets/37-datenbank-lange-werte-gekuerzt.md) (2026-12-04): Die Tabelle lädt und zeigt höchstens 1'000
   Zeichen je Wert, Doppelklick oder Shift + Enter zeigen den vollständigen. Beim Tippen zeichnet nur noch die
   bearbeitete Zeile neu.
2. **Schliessen mit offenen Tabellen-Änderungen** (Ticket 21): Erledigt. Entschieden am 2026-11-30, umgesetzt in
   [Ticket 38](tickets/38-datenbank-rueckfrage-beim-schliessen.md) (2026-12-07): Das Schliessen des Fensters und „Exit“
   fragen nach.
3. **Symbol und Signatur des Installers** (Ticket 22): Erledigt. Das eigene Symbol tragen Installer und Deinstallierer
   seit Ticket 24; dass der Installer nicht signiert ist, steht unter „Bekannte Grenzen“.
4. **TypeScript fremder Projekte** (Ticket 12): Entschieden am 2026-11-30: so lassen; steht unter „Bekannte Grenzen“.
5. **minimatch in electron-builder** (Ticket 39): Entschieden am 2026-11-30: so lassen, bis electron-builder minimatch 11
   verlangt, dann heben; steht unter „Bekannte Grenzen“.

## Bei der Abnahme besonders prüfen

- **PowerShell 7** war auf dem Entwicklungsrechner nicht installiert; der langsame Terminal-Test lief mit Windows
  PowerShell, cmd und Git Bash. PowerShell 7 (Standard-Shell) ist ungetestet.
- **Ältere Java-Stände:** Auf dem Entwicklungsrechner gab es nur JDK 21 und 25; der Test „älterer Java-Stand“ (8, 11,
  17) wurde übersprungen.
- **Farben:** Konstanten auf Modulebene und Globale wie `console` erscheinen in TypeScript in der Grundfarbe (IntelliJ
  zeigt sie womöglich violett bzw. kursiv). Die Git-Farben sind seit Ticket 29 die des neuen IntelliJ „Dark“.
- **Maven mit Firmen-Mirror** in der eigenen (`~/.m2/settings.xml`) und in der globalen Einstellung
  (`%MAVEN_HOME%\conf\settings.xml`).
- **Statusleiste bei Java:** Interne Arbeiten von jdtls („Building“, „Publish Diagnostics“) blinken kurz auf.
- **Beenden mit sehr grossen aufgeklappten Ordnern:** Mit drei aufgeklappten Ordnern zu je 5'000 Dateien dauerte das
  Beenden der Testinstanz stark schwankend 0,4 bis 22 s, mit Java- wie mit Textdateien. Der Kern war jeweils nach etwa
  10 ms abgebaut; die Zeit vergeht danach in Electron. Gesehen bei Ticket 32, nicht weiter untersucht.

## Bekannte Grenzen (bewusst so gelassen)

- `npm audit` meldet 6 Lücken mittlerer Stufe in minimatch 9.0.9 und 10.2.6 (Rechenlast mit bösartigen Suchmustern,
  GHSA-g3hv-75wg-m249), beide nur in electron-builder 26.18.0, dem Werkzeug für den Installer; in der App steckt
  minimatch nicht, und die Muster stammen aus der eigenen `package.json`. Behoben ist es erst in minimatch 11, das
  auch electron-builder 26.18.1 und die Vorabversion 27 noch nicht verlangen; `npm audit fix --force` würde
  electron-builder auf 25.1.0 zurückstufen. Bewusst so gelassen, bis ein electron-builder minimatch 11 verlangt; dann
  heben (Entscheid des Nutzers 2026-11-30; 39).
- Der Installer ist nicht signiert; SmartScreen fragt beim ersten Start. Code-Signing ist laut Spezifikation
  ausserhalb des Umfangs (22).
- Beim Öffnen eines Projekts startet Codium dessen eigenes TypeScript (`tsc.exe` bzw. `tsserver.js` aus
  `node_modules`) ohne Vertrauensabfrage. Ein Ordner mit manipuliertem `node_modules` führte so beim Öffnen Code aus;
  `node_modules` entsteht aber meist erst mit `npm install`, das selbst schon Code aus den Paketen ausführt. Bewusst so
  gelassen (Entscheid des Nutzers 2026-11-30; 12).
- Umbenennen einer offenen Datei verliert ihren Rückgängig-Verlauf (Monaco führt Modelle unter ihrer Adresse; 05).
- Ctrl + Tab wechselt ohne Umschaltliste (IntelliJ zeigt eine; 06).
- Bei sehr langen Dateinamen ist der Schliessen-Knopf im Datei-Tab nur 12 statt 18 px breit: Er gibt mit dem Namen nach
  (`.editor-tab-close` ohne `flex: none`; gefunden im Review von Ticket 42, schon vorher so).
- Schreibt ein anderes Programm genau zwischen der Stand-Prüfung und dem Schreiben, geht dessen Änderung verloren (07).
- Wird eine Datei mit ungespeicherten Eingaben gelöscht, schliesst ihr Tab und die Eingaben sind weg (Spezifikation; 07).
- Eine `.gitignore` über dem Projektordner gilt nur, wenn das Projekt in einem Repository liegt, wie bei Git (08).
- Das Suchfenster ist kein echtes Modal: Kürzel für Werkzeugfenster und Tabs ruhen darunter (08).
- Ein Terminal direkt nach dem Start zu schliessen dauert im Hintergrund gut 3 s (ConPTY wartet auf die Antwort des
  Terminals); der Tab schliesst sofort (11).
- „Neustart höchstens dreimal in drei Minuten“ des Sprachservers: drei Neustarts, der vierte Absturz gibt auf (12);
  seit Ticket 30 mit „Show Log“ und „Restart“ an der Meldung.
- Der mitgelieferte native TypeScript-Server 7.0.2 endet mit einer Panic („ScriptKind must be specified“), wenn er eine
  Datei unbekannter Art als Quelldatei laden soll, statt sie abzulehnen; behoben ist das laut Ticket 30 erst im
  Quelltext nach 7.0.2. Codium meldet ihm seit Ticket 36 nur Dokumente seiner Sprachen, auch beim Start und nach
  Neustarts; eine neuere Version würde das Risiko ganz beseitigen (36).
- Für Dateien ohne tsconfig.json (implizite Projekte, auch TypeScript), mit jsconfig.json oder mit tsconfig.json und
  `typeAcquisition.enable` lädt der TypeScript-Server in der App die Typpakete nicht installierter Bibliotheken über npm
  (ATA), wie in VS Code: mit den npm-Einstellungen des Rechners in den Ordner `%LOCALAPPDATA%\Microsoft\TypeScript`, den
  auch andere Editoren nutzen. In allen Testläufen ist das aus (Entscheid des Nutzers 2026-11-30; 40).
- Vervollständigung ohne Herkunftsmodul (`labelDetails`); Ctrl + N findet Type-Aliase mit TypeScript 6 nicht (13).
- Zu Zeile (Ctrl + G) über wenige Zeilen erzeugt keinen Eintrag im Zurück/Vor-Verlauf (erst ab Dateiwechsel oder mehr
  als 10 Zeilen; 13).
- Gradle-Daemons laufen nach Gradle-Art stundenlang weiter; nur die Tests beenden ihre eigenen (14).
- Ohne `pull.rebase` in der Git-Konfiguration verweigert Git den Pull auseinanderlaufender Branches mit seinem Hinweis;
  Codium wählt bewusst keine eigene Strategie (18).
- Picking eines Autors im Log-Filter sucht wie freier Text einen Teil von Name oder E-Mail; steht HEAD auf einem alten
  Branch weit unten, bleibt Spalte 0 des Graphs darüber frei (19).
- Beendet ein Verbindungsfehler den Pool einer Datenbank-Verbindung, scheitern Anfragen, die ihn gerade benutzen, mit
  der Meldung von node-postgres; der nächste Versuch legt einen neuen an (20).
- Ein fehlender oder zusätzlicher Zeilenumbruch am Dateiende ergibt keinen Änderungsbalken (17).
- Im Branch-Dropdown sind Ordnerzeilen Einträge einer Liste (`role="option"`) mit `aria-expanded`, das ARIA 1.2 dort
  nicht vorsieht; ein Screenreader meldet „auf-“ bzw. „zugeklappt“ womöglich nicht. Ein möglicher Weg wäre das Muster
  tree/treeitem (mit `aria-level`) für die Branches, die Aktionen davor als eigene Liste (31).
- Ein eigenes Repository oder ein Worktree in einem Unterordner des Projekts ist im Dateibaum samt Inhalt als „nicht
  versioniert“ gefärbt; seine Dateien erscheinen nicht in der Änderungsansicht, wie bei Git selbst (29).
- Java-Symbole im Baum (32): Eine Ausnahme erkennt Codium nur am Namen der direkten Oberklasse (`…Exception`, `…Error`,
  `Throwable`), nicht an der ganzen Vererbung wie IntelliJ. Ein zweiter oberster Typ hinter den ersten 64 KB bleibt
  ungesehen. Codium kennt keine Quellordner und kürzt Namen überall (IntelliJ nur in Quellordnern). Ab 50'000
  verschiedenen Java-Dateien in einer Sitzung meldet der Kern Änderungen an den am längsten nicht angefragten nicht
  mehr; deren Symbol stimmt dann erst nach dem nächsten Öffnen des Fensters. Links merkt der Kern nicht (ändert sich nur das
  Ziel, bleibt das Symbol); eine gesperrte Datei ist „Java-Datei“, bis sie sich ändert.
- Lange Werte im Tabelleninhalt (37):
  - **Views mit wechselnden Werten:** Ohne Primärschlüssel findet das Nachladen die Zeile über alle geladenen Werte. Liefert eine View bei jeder Abfrage etwas anderes (`now()`, `string_agg` ohne `ORDER BY`, Summen von Gleitkommazahlen in einem parallelen Plan), meldet das Feld „changed or deleted in the meantime“.
  - **Grosse Tabellen ohne Primärschlüssel:** Dort durchsucht das Nachladen die ganze Tabelle bzw. wertet die View aus, ohne Index. „Cancel“ im Feld schliesst nur die Anzeige; die Abfrage läuft zu Ende und belegt so lange eine der drei Verbindungen des Pools. Andere Anfragen warten dann und scheitern nach 15 s.
  - **MD5:** Der Hash zum Vergleichen ist `md5()`. Auf einem Server im FIPS-Modus fehlt diese Funktion; dort lassen sich gekürzte Werte nicht nachladen.
  - **„Set NULL“** auf einer gekürzten Zelle lädt den vollständigen Wert, obwohl nur sein Hash gebraucht wird. Danach ist er für die Seite gemerkt.
- Offene Tabellen-Änderungen (38) gehen ohne Rückfrage verloren:
  - beim Abmelden oder Herunterfahren von Windows;
  - wenn der Installer eine neue Version über ein laufendes Codium installiert (er fragt selbst, ob er Codium beenden darf, und beendet dann den Prozess);
  - beim Neuladen der Seite über das Menü der Entwicklungsversion (die installierte App hat dieses Menü nicht).
- Symbole weiterer Dateitypen (35): Sie folgen nur dem Namen. `pom.xml` trägt überall das „m“ von Maven; IntelliJ zeigt
  es nur für die Datei eines eingelesenen Maven-Projekts, etwa nicht für eine `pom.xml` unter `src/test/resources`.
  `package.json` trägt die Klammern von JSON; IntelliJ Ultimate und WebStorm zeigen dafür das Symbol von npm
  (`expui/fileTypes/npm` im JavaScript-Plugin), das Codium nicht hat (möglicher Folgepunkt). Dokument-, Vergleichs- und
  Tabellen-Tabs behalten das allgemeine Symbol, wie bei den Java-Symbolen.
- Solange ein Popup offen ist, ist die Kopfzeile keine Zieh-Fläche: Der erste Klick auf sie schliesst nur, erst der
  nächste verschiebt das Fenster (33). Suchfenster und das Popup eines Änderungsblocks schliessen bei Fokusverlust des
  Fensters nicht, nur bei einem Klick daneben; das Branch-Dropdown und die Menüs schon (33). Den echten Fokusverlust und
  den echten Klick auf die Zieh-Fläche prüfen die Tests nicht nach (Fenster im Testmodus nicht aktivierbar, keine
  echten Eingaben); sie prüfen das `blur` des Fensters und fragen das Fenster über WM_NCHITTEST, ob ein Klick an die
  Oberfläche ginge.

## Wackelige Tests (beobachten)

Stand 2026-11-25, nach Ticket 28. Gelegentlich rot, einzeln jeweils grün:

- Langsam: „Gradle 8: Import mit dem Wrapper …“. Einmal im vollen Lauf (2026-11-23) nach erfolgreichem Import 240 s
  ohne Definition; das Protokoll des Gradle-Daemons war unauffällig, einzeln 5 von 5 grün. Eine Zeitüberschreitung
  nennt jetzt die Meldungen an App.java und das Ende des Protokolls von jdtls; beim nächsten Mal dort nachsehen
  (Vermutung: jdtls nahm App.java als Datei ausserhalb des Projekts).
- UI: „speichert Eingaben der letzten Sekunde vor „Exit““. Einmal hing im zweiten Start der Doppelklick 30 s in
  Playwright („performing dblclick action“); die Eingabe kam bei der App nicht an. Einzeln 8 von 8 grün, in Codium
  keine Ursache gefunden. Am 2026-11-25 (Ticket 30, nach dem Review) dasselbe Bild in zwei vollen UI-Läufen
  hintereinander, je einmal und in anderen Tests: „bleibt stabil, wenn ein Tab während des Lesens schliesst …“
  (`editor.test.ts`) und „lädt eine von aussen geänderte Datei still neu …“ (`save.test.ts`); kein Standby, kein
  fremder Build. Einzeln danach `editor.test.ts` 3 von 3 grün, `save.test.ts` 6 von 7 (der rote Einzellauf traf einen
  dritten Test, seine Meldung ist nicht festgehalten). Ein dritter voller UI-Lauf vor dem Merge war grün (90 von 90).
  Häufiger als bisher; beobachten. Am 2026-11-25 (Ticket 28, nach dem Review) wieder einmal in einem vollen Lauf, in
  „listet bei vielen Tabs alle über den Pfeil“ (`editorKeys.test.ts`); kein Standby, einzeln 3-mal 5 von 5 grün.
  Am 2026-11-30 (Ticket 39, nach dem Review) wieder in einem vollen Lauf, in „schiebt mit Ctrl + Shift + K …“
  (`remote.test.ts`, Doppelklick auf `a.txt` hing 30 s); kein Standby. Einzeln danach einmal ein anderer Test
  derselben Datei („abgelehnter Push“, Zeitüberschreitung nach 90 s), zweimal 3 von 3 grün; der nächste volle Lauf war
  grün.
  Am 2026-12-07 (Ticket 38, vor dem Review) wieder in einem vollen Lauf, in „aufgeklappte Ordner überstehen einen
  Neustart“ (`fileTree.test.ts`): Der erste Doppelklick im Dateibaum hing 30 s, vor jedem Schliessen.
  Am 2026-12-07 (Ticket 42, vor dem Review) dasselbe mit einem einfachen Klick, in „Nach dem Kreuz, einem Klick auf einen
  Tab …“ (`toolWindowTabs.test.ts`): Er hing 30 s beim Öffnen der Terminals. Danach 6 von 6 grün.
  Nach dem Review in zwei vollen Läufen hintereinander je einmal, immer beim ersten Klick nach dem Start: auf „Terminal“
  (`tabGap.test.ts`, einzeln danach 8 von 8 grün) und auf den Projektnamen („ein offenes Projektmenü schliesst sich vor
  einem Alt-Kürzel …“, `layout.test.ts`). Kein Standby im ersten Lauf, geringe Last. Messungen dazu, beide ohne Befund:
  - 100 Starts mit sofortigem erstem Klick: keiner hing, das Fenster war jedes Mal schon gezeigt.
  - Ein ganz verborgenes Fenster nimmt Klicks trotzdem an, und in 12 Starts war die Seite in den ersten 6 s immer
    sichtbar und zeichnete (längste Pause 186 ms). Ein noch nicht gezeigtes oder als verdeckt geltendes Fenster erklärt
    das Hängen also nicht.
- UI: „setzt mit „Rollback…“ nach Rückfrage den alten Inhalt zurück …“ (`commit.test.ts`) und „findet mit Ctrl + Shift +
  F Text im Projekt …“ (`search.test.ts`): Die Datei war nach 1 s noch nicht zurückgesetzt bzw. die Trefferliste nach
  1 s noch leer. Am 2026-11-25 (Ticket 28) „Rollback“ in zwei vollen Läufen (einer mit Standby am Ende, einer ohne),
  die Suche in einem; einzeln jeweils grün. Ursache: `expect.poll` wartete im UI-Lauf ohne eigene Angabe nur 1 s, und
  das galt für rund 300 der knapp 400 Abfragen. Seit Ticket 28 wartet es dort 5 s (`vitest.ui.config.mts`); eine
  Abfrage endet weiterhin, sobald ihre Bedingung gilt. Beobachten, ob die beiden damit ruhig sind.
- UI: „TypeScript: Ctrl + Klick auf die Deklaration zeigt die Verwendungen“ (Auswahl erscheint nicht innert 30 s);
  auch einzeln etwa 1 von 4 Mal direkt nach einem vollen Lauf, danach mit Diagnose 16 Mal grün. Am 2026-11-26
  (Ticket 32) wieder einmal in einem vollen Lauf (105 von 106, „expected 0 to be greater than 0“ nach 30 s, kein
  Standby); einzeln danach 3 von 3 grün, der nächste volle Lauf grün.
- UI: einzelne Zeitüberschreitungen im Dateibaum, im Terminal und im zeitbasierten Hinweis-Test (layout). Am
  2026-11-30 (Ticket 40, nach dem Review) in einem vollen Lauf „zeigt ohne Repository kein Branch-Menü …“
  (`git.test.ts`): Zeitlimit 90 s ohne hängenden Schritt, leeres Projekt ohne Sprachserver; kein Standby, einzeln
  dreimal grün, der nächste volle Lauf grün.
- Schnell: „bewertet 100 000 Pfade schnell genug für jeden Tastendruck“ (`search.test.ts`). Am 2026-12-07 (Ticket 41, nach
  dem Review) einmal im vollen Lauf nach 44 s rot, auf einem nebenher belasteten Rechner, ohne Standby; die Meldung ist
  nicht festgehalten. Einzeln danach 3 von 3 grün, der nächste volle Lauf grün. Der Test misst ein Verhältnis zu einer
  Vergleichsarbeit, damit Last sich aufhebt; beobachten, ob das genügt.
  Kurz darauf, nach dem Merge, noch einmal zusammen mit zwei weiteren zeitkritischen Tests: „verwirft gepufferte
  Dateiänderungen …“ (`languageRestart.test.ts`) und „schreibt beim Absturz Server, Art, Programm …“
  (`languageServerLog.test.ts`), je nach 17 bis 19 s. Der Code war derselbe wie im grünen Lauf davor, aus dem Checkout lief
  nichts mehr, Standby gab es keinen. Danach 3 von 3 vollen Läufen grün, mit 94 bis 102 s aber langsamer als sonst (55 bis
  73 s). Die Ursache der Last ist nicht bekannt.
- Langsam: einmal 4 Terminal-Tests; einmal ein Absturz des Test-Workers in `terminal.test.ts` (0xC0000005, node-pty).

Behoben am 2026-11-24 (Ticket 27, Ursachen und Messungen dort):

- UI „öffnet eine JDK-Klasse …“: Codium sprang auf Zeile 1, wenn jdtls kurz nach dem Import die ganze Klassendatei als
  Ziel lieferte; der Sprach-Dienst fragt bei der Definition dann bis zu 4 s lang neu. Dazu ein Wettlauf im Test, der jede
  Sekunde neu klickte.
- Langsam „startet nach einem Absturz neu …“: Codium schickte einem neu startenden Server Anfragen und
  Dateiänderungen vor `initialized`; der native TypeScript-Server stürzte daran ab, und Codium gab ihn zu früh auf.
  Jetzt geht vor `initialized` nichts mehr hinaus; Dateiänderungen aus dieser Zeit kommen danach.
- Schnell „lässt einen gelöschten Projektordner los …“: Ein Git-Aufruf mit dem Projektordner als Arbeitsordner
  verhinderte das Löschen (EPERM); der Test läuft ohne Git. Die Wiederholungen vom 2026-11-23 (unten dem Virenscanner
  zugeschrieben) fingen vermutlich denselben Git-Aufruf ab.
- UI Markdown-Vorschau mit Mermaid: Der Virenscanner hielt die frisch gebaute `mermaid.js` beim ersten Lesen über 10 s
  fest; der UI-Lauf liest `dist/` jetzt vor den Tests einmal, und der Test wartet auf das Laden bis 60 s.

Schneller Lauf, behoben am 2026-11-23: Klonen, Abbrechen einer Suche und die Dateiüberwachung bei übergelaufenem Puffer
waren unter voller Last gelegentlich rot. Ursachen: das Standardlimit von Vitest (5 s) war kürzer als die inneren
Wartezeiten der Tests (bis 10 s), und der Test zum Abbrechen der Suche mass die Dauer der folgenden Suche mit. Jetzt
gilt im schnellen Lauf ein Limit von 30 s (Git-Gruppen 60 s), höchstens halb so viele Testdateien laufen gleichzeitig
wie Prozessorkerne, und der Abbruch wird am Zeitpunkt seines Ereignisses gemessen. Danach 13 volle Läufe in Folge grün.
Zweite Runde am selben Tag, als der Rechner stärker belastet war: Der Geschwindigkeitstest der Dateisuche misst jetzt
das Verhältnis zu einer Vergleichsarbeit statt eines festen Zeitbudgets, das Löschen eines eben überwachten Ordners
wiederholt kurz bei einer Sperre durch den Virenscanner (EPERM), und `expect.poll` wartet im schnellen Lauf bis 10 s
statt 1 s. Danach 6 volle Läufe in Folge grün, auch bei doppelter Laufzeit.

Aufräumen (Ticket 27): Eine Codium-Testinstanz beendet sich samt Kindprozessen, wenn ihr Testprozess endet (Wächter);
ein Test-PostgreSQL räumt mit eigenem Wächter auf, auch Hilfsprozesse ohne Hauptprozess; und eine Schlussprüfung je
Testlauf beendet verwaiste Prozesse aus dem Checkout und entfernt liegengebliebene Temp-Ordner, jeweils mit Meldung.

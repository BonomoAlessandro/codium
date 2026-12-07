# 44 – Dateien und Ordner im Dateibaum per Drag-and-drop verschieben

Status: `ready-for-agent` · Typ: AFK
Blockiert durch: –
User Stories: ergänzt 31 (Umbenennen, der Tab folgt, Git erkennt es) und 36 (keine Verweise anpassen)
Spezifikation: „Dateien, Dateiüberwachung und Suche“ (Dateioperationen), „Ausserhalb des Umfangs“ (Editor und Navigation)

Dieses Ticket kam nach Ticket 43 dazu, auf Wunsch des Nutzers (2026-12-07): Dateien sollen sich per Drag-and-drop verschieben lassen. „Ziehen und Ablegen im Dateibaum“ steht in der Spezifikation heute unter „Ausserhalb des Umfangs“; dieses Ticket nimmt es für das Verschieben innerhalb des Baums herein.

## Heutiger Stand

- **Verschieben gibt es nicht.** Der Dateibaum (`src/renderer/project/ProjectView.tsx`) kann anlegen, umbenennen, löschen, kopieren und einfügen. Wer eine Datei verschieben will, kopiert sie und löscht das Original. Dabei geht der offene Tab verloren, und Git führt keine Umbenennung.
- **Der Kern** hat `files.rename` (`src/main/core/fileService.ts`), das nur den Namen im selben Ordner ändert. Danach meldet er `files.operation` mit `kind: 'renamed'`, `from` und `to`.
- **Was dieser Meldung schon folgt,** jeweils über die ganzen Pfade und damit voraussichtlich auch in einen anderen Ordner:

  | Wer | Was |
  |---|---|
  | Dateibaum (`relocate`) | aufgeklappte Ordner, Auswahl, gemerkte Pfade von „Copy“ |
  | Code-Bereich (`EditorArea.tsx`) | offene Tabs samt ungespeichertem Inhalt, Cursor und Verlauf; der Rückgängig-Verlauf geht verloren |
  | Projekt-Zustand (`followFileOperation`) | gesicherte Tabs und Cursor |
  | Git (`recordRename`) | Vormerken im Index wie „git mv“ |
  | Sprachserver und Java-Symbole | alter Pfad weg, neuer da |

- **Auswahl:** Ein Mausdruck auf eine Zeile wählt sofort nur sie aus, auch wenn sie zu einer Mehrfachauswahl gehört (`onRowMouseDown`). So liesse sich eine Mehrfachauswahl nicht ziehen.

## Was gebaut wird

- **Ziehen:**
  - Dateien und Ordner lassen sich mit der linken Maustaste im Dateibaum auf einen anderen Ordner ziehen. Das Ziehen beginnt erst nach ein paar Pixeln, damit ein Klick ein Klick bleibt.
  - Gehört die gezogene Zeile zur Auswahl, kommt die ganze Auswahl mit, sonst nur diese Zeile. Ein Klick auf eine Zeile der Mehrfachauswahl ohne Ziehen wählt wie bisher nur sie aus, neu beim Loslassen.
  - An der Maus steht, was gezogen wird: der Name mit seinem Symbol, bei mehreren die Anzahl („3 items“).
  - Escape bricht ab, ebenso Loslassen ausserhalb eines gültigen Ziels und ein Fokusverlust des Fensters.
- **Ziel:**
  - Ein Ordner nimmt auf, eine Datei steht für ihren Ordner, die oberste Zeile für den Projektordner. Der Zielordner ist hervorgehoben.
  - Bleibt die Maus kurz auf einem zugeklappten Ordner, klappt er auf. Am oberen und unteren Rand scrollt der Baum.
  - **Kein Ziel** sind der Ordner, in dem alles Gezogene schon liegt, ein gezogener Ordner selbst und alles darin, `.git` und Links, denen Codium nicht folgt. Der Mauszeiger zeigt das.
  - Der Projektordner selbst lässt sich nicht ziehen.
- **Rückfrage vor dem Verschieben,** wie in IntelliJ, weil ein Fehlgriff mit der Maus schnell passiert und Codium Dateioperationen nicht rückgängig machen kann:
  - Sie nennt, was wohin kommt, zum Beispiel „Move file “common.js” to “src/web”?“, bei mehreren mit der Liste. „Move“ ist vorgewählt, Enter bestätigt.
  - Hinweis wie beim Umbenennen (User Story 36): Verweise in anderen Dateien werden nicht angepasst, bei Java-Dateien auch nicht die `package`-Zeile.
- **Verschieben im Kern:** ein neuer Befehl, etwa `files.move` mit den Quellen und dem Zielordner.
  - **Nichts wird überschrieben.** Der Kern prüft zuerst alle Einträge. Gibt es im Zielordner schon einen mit demselben Namen, verschiebt er nichts und nennt ihn; die Meldung steht in der Rückfrage oder als Meldung im Fenster. Dasselbe gilt, wenn zwei gezogene Einträge gleich heissen.
  - Liegt ein gezogener Eintrag in einem anderen gezogenen Ordner, genügt der äussere, wie beim Löschen und Kopieren.
  - Dieselben Schranken wie beim Umbenennen und Kopieren: nur innerhalb des Projekts, nicht aus oder nach `.git`, nicht in sich selbst, auch nicht über eine Junction. Ein Link wird selbst verschoben, nicht sein Ziel.
  - Scheitert ein Eintrag mittendrin, etwa weil ein Programm ihn offen hält, bleiben die schon verschobenen am neuen Ort, und die Meldung nennt den gescheiterten.
  - Für jeden verschobenen Eintrag kommt die Meldung `files.operation` mit `kind: 'renamed'`, damit alles aus der Tabelle oben folgt. Der Agent prüft jede Zeile der Tabelle auch für einen anderen Ordner und für ganze Ordner.
- **Danach** ist der Zielordner aufgeklappt, und die verschobenen Einträge sind ausgewählt.
- **Doku:**
  - Spezifikation: Dateioperationen ergänzen, eine User Story dazu, und „Ziehen und Ablegen im Dateibaum“ unter „Ausserhalb des Umfangs“ auf das eingrenzen, was draussen bleibt.
  - `docs/abnahme.md`: Punkte für die Abnahme von Hand, markiert mit (44).

## Ausserhalb des Umfangs

- Ziehen zwischen Codium und dem Explorer oder zwischen zwei Codium-Fenstern (Präzisierung 38).
- Kopieren beim Ziehen mit gedrückter Ctrl-Taste.
- „Cut“ (Ctrl + X) und „Move…“ (F6) als Menüpunkt oder Kürzel.
- Verweise, Imports oder die `package`-Zeile anpassen.
- Eine Verschiebung rückgängig machen.
- Datei-Tabs über dem Editor per Maus umordnen, Dateien aus dem Baum in den Editor oder ins Terminal ziehen.
- Ziehen in der Änderungsansicht, im Git-Log und in der Datenbank.

## Akzeptanzkriterien

- [ ] Tests am Kern mit echten Dateien in Temp-Ordnern prüfen:
  - Datei, Ordner mit Inhalt und mehrere Einträge auf einmal, auch verschachtelte;
  - ein gleicher Name im Ziel: nichts wird überschrieben und nichts verschoben, auch nicht die übrigen Einträge;
  - abgelehnt werden der Projektordner, ein Ordner in sich selbst (auch über eine Junction), `.git` als Quelle und Ziel und Pfade ausserhalb des Projekts;
  - ein Fehler mittendrin.
- [ ] Ein Test mit einem echten Git-Repository (Temp-Ordner) prüft: Eine versionierte Datei und ein Ordner mit versionierten und nicht versionierten Dateien erscheinen nach dem Verschieben als umbenannt; nicht versionierte bleiben es.
- [ ] Playwright-Tests im Testmodus prüfen:
  - eine Datei auf einen Ordner ziehen und bestätigen: Sie liegt auf der Platte und im Baum am neuen Ort, und ihr offener Tab folgt mit ungespeichertem Inhalt;
  - eine Mehrfachauswahl ziehen; ein Klick ohne Ziehen wählt weiter nur die eine Zeile aus;
  - Escape und „Cancel“ lassen alles, wie es ist;
  - ungültige Ziele nehmen nichts an;
  - ein zugeklappter Ordner klappt beim Verweilen auf, und der Baum scrollt am Rand.
- [ ] Klick, Doppelklick, Rechtsklick, Auswahl mit Shift und Ctrl und die Tastatur verhalten sich im Baum wie bisher (`test/ui/fileTree.test.ts`).
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Eine Datei und eine Mehrfachauswahl in einen anderen Ordner ziehen: Es fühlt sich an wie in IntelliJ, und das Ziel ist jederzeit klar.
- [ ] Eine offene Java-Datei in ein anderes Package ziehen: Der Tab folgt, und der Java-Server meldet die nicht mehr passende `package`-Zeile.
- [ ] Im Commit-Fenster erscheint eine verschobene Datei als umbenannt.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Maus- oder Tastatureingaben an den Desktop; gezogen wird nur mit `page.mouse` im verborgenen Testfenster.
  - Git nur in Temp-Repositorys aus den Tests.
- **Technik:** Das Ziehen des Browsers (`draggable`) übergibt unter Windows an das Ziehen des Systems; dann liesse sich ein Eintrag auch aus dem Fenster hinausziehen. Ein eigenes Ziehen mit Maus-Ereignissen bleibt im Fenster und lässt sich mit `page.mouse` prüfen, wie bei den Griffen zwischen den Werkzeugfenstern (`test/ui/layout.test.ts`). Der Agent wählt und begründet es im Ticket.
- **Der Baum zeichnet nur die sichtbaren Zeilen.** Beim Scrollen während des Ziehens kann die gezogene Zeile aus dem Dokument verschwinden. Der Zustand des Ziehens darf nicht an ihr hängen.
- **Ersetzen unter Windows:** `fs.rename` ersetzt ein vorhandenes Ziel. `renameNow` prüft deshalb vorher; das Verschieben braucht dieselbe Prüfung.
- **Anderes Laufwerk:** Über eine Junction im Projekt kann der Zielordner auf einem anderen Laufwerk liegen; `fs.rename` scheitert dann (`EXDEV`). Eine verständliche Meldung genügt, verloren gehen darf nichts.
- **Ticket 43** (schönere Dialoge) ändert das Aussehen der Rückfragen. Die Reihenfolge ist frei; wer als Zweites kommt, zieht die Rückfrage nach.

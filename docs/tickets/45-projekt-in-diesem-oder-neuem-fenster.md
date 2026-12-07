# 45 – Weiteres Projekt öffnen: Auswahl zwischen diesem und einem neuen Fenster

Status: `ready-for-agent` · Typ: AFK
Blockiert durch: –
User Stories: ersetzt 8 (ein anderes Projekt geht immer in einem neuen Fenster auf); berührt 2, 3, 6 und 7
Spezifikation: „Fenster, Projekte und gespeicherter Zustand“ (Vor dem Schliessen und Beenden, Klonen), „Oberfläche“ (Rückfragen)

Dieses Ticket kam nach Ticket 44 dazu, auf Wunsch des Nutzers (2026-12-07): Ist schon ein Projekt offen und er öffnet ein weiteres, will er wählen, ob es in einer neuen Instanz aufgeht oder ob die bisherige das neue Projekt zeigt.

Mit „Instanz“ ist hier ein **Fenster** gemeint, wie in IntelliJ. Codium bleibt ein einziges Programm mit mehreren Fenstern (User Story 9).

## Heutiger Stand

- **Immer ein neues Fenster:** Jedes weitere Projekt öffnet ohne Frage ein eigenes Fenster, so verlangt es User Story 8. Wer das alte nicht mehr braucht, schliesst es danach selbst.
- **Drei Wege** aus einem Projektfenster, alle im Projektmenü in der Kopfzeile: ein zuletzt geöffnetes Projekt (`app.openProject`), „Open Folder“ (`app.openFolder`) und „Clone Repository“ (`app.clone`).
- **Im Kern** (`src/main/core/appCore.ts`) enden alle drei in `openProjectWindow` und `openChecked`. Dort ist schon geregelt:
  - Ist das Projekt offen, kommt sein Fenster nach vorne.
  - Fehlt der Ordner oder ist er nicht erreichbar, gibt es eine Meldung.
- **`app.openFolder`** wählt den Ordner und öffnet ihn in einem Zug. Für eine Frage dazwischen ist heute kein Platz.

## Was gebaut wird

- **Die Frage:** Öffnet der Nutzer aus einem Projektfenster ein weiteres Projekt, erscheint dort eine Rückfrage, zum Beispiel „Open “shop”? Open the project in a new window or in this window?“.
  - Knöpfe: „New Window“, „This Window“ und „Cancel“.
  - „New Window“ ist vorgewählt, weil dabei nichts geschlossen wird. Enter wählt es, Escape bricht ab.
- **Gefragt wird** bei allen drei Wegen, beim Klonen nach dem erfolgreichen Klon.
- **Nicht gefragt wird:**
  - im Willkommensfenster, weil dort kein Projekt offen ist;
  - wenn das Projekt schon offen ist: Sein Fenster kommt wie bisher nach vorne;
  - wenn der Ordner fehlt oder nicht erreichbar ist: Die Meldung kommt wie bisher;
  - beim Start von Codium mit den zuletzt offenen Projekten.
- **„New Window“** verhält sich wie heute.
- **„This Window“:** Das Fenster zeigt danach das neue Projekt, an derselben Stelle und in derselben Grösse.
  - **Das bisherige Projekt schliesst geordnet,** wie beim Schliessen seines Fensters: Es speichert seine Tabs, fragt bei offenen Tabellen-Änderungen nach (Ticket 38), und Sprachserver, Terminals, Datenbankverbindungen und Dateiüberwachung enden.
  - **Bricht der Nutzer dabei ab,** bleibt alles, wie es war, und das neue Projekt öffnet nicht.
  - **Lässt sich das neue Projekt nicht öffnen,** bleibt das bisherige offen. Geprüft wird also, bevor etwas schliesst.
  - **Das neue Projekt** kommt mit seinem gespeicherten Zustand: Tabs, Dateibaum und Werkzeugfenster. Nur die gespeicherte Fensterlage gilt hier nicht.
  - **Codium endet nicht,** auch wenn es das einzige Fenster war, und zeigt kein Willkommensfenster.
  - **Beim nächsten Start** geht das neue Projekt wieder auf, das abgelöste nicht. In der Liste der zuletzt geöffneten stehen beide.
- **„Cancel“** lässt alles, wie es ist. Ein fertiger Klon bleibt auf der Platte und kommt in die Liste der zuletzt geöffneten, damit er auffindbar ist.
- **Doku:**
  - Spezifikation: User Story 8 neu fassen, dazu die Abschnitte zum Öffnen, Schliessen und Klonen.
  - `docs/abnahme.md`: Punkte für die Abnahme von Hand, markiert mit (45).

## Ausserhalb des Umfangs

- „Nicht mehr fragen“ als Häkchen oder eine Einstellung dafür. Stört die Frage im Alltag, wird das ein eigenes Ticket.
- Mehrere Projekte in einem Fenster, etwa als Tabs.
- Mehrere Programm-Instanzen von Codium.
- Öffnen über die Kommandozeile oder das Kontextmenü im Explorer.
- Eine Frage nach laufenden Prozessen im Terminal; die gibt es auch beim Schliessen eines Fensters nicht.

## Akzeptanzkriterien

- [ ] Tests am Kern prüfen:
  - „New Window“ wie bisher;
  - „This Window“: Das alte Projekt ist abgebaut, das neue gehört zum selben Platz auf dem Bildschirm, und Codium läuft weiter, auch als einziges Fenster;
  - Abbruch bei offenen Tabellen-Änderungen: Das alte Projekt bleibt samt Änderungen offen;
  - fehlender oder nicht erreichbarer Ordner: Das alte Projekt bleibt offen;
  - zuletzt geöffnete und „beim Beenden offene“ Projekte nach beiden Wegen;
  - ein schon offenes Projekt kommt ohne Frage nach vorne.
- [ ] Playwright-Tests im Testmodus prüfen:
  - die Frage aus der Liste der zuletzt geöffneten und über „Open Folder“, mit Vorauswahl, Enter und Escape;
  - „This Window“: Titel, Dateibaum und Tabs gehören zum neuen Projekt, und es gibt nur ein Fenster; Text, der im alten noch nicht gespeichert war, steht in der Datei;
  - das Willkommensfenster fragt nicht.
- [ ] Nach dem Klonen kommt die Frage; „Cancel“ lässt den Klon stehen, und er ist unter den zuletzt geöffneten.
- [ ] Nach „This Window“ bleibt vom alten Projekt kein Prozess zurück (Sprachserver, Terminal).
- [ ] Zwei schnelle Klicks auf ein Projekt stellen die Frage nur einmal.
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Aus einem Projekt ein anderes öffnen und „This Window“ wählen: Das Fenster bleibt an seinem Platz, und der Wechsel wirkt ruhig.
- [ ] Dasselbe mit „New Window“: Beide Projekte sind offen.
- [ ] Nach „Exit“ und neuem Start sind genau die Projekte offen, die zuletzt ein Fenster hatten.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop, keine Fenster nach vorne holen; das Klonen nur aus Temp-Repositorys der Tests.
- **Zwei Wege für „This Window“,** der Agent wählt und begründet es im Ticket:
  - dasselbe Fenster behalten, einen neuen Projekt-Kern zuordnen und die Seite neu laden;
  - ein neues Fenster an derselben Stelle öffnen und das alte schliessen. Das nutzt mehr vom Bestehenden, kann aber flackern und ändert den Platz in der Taskleiste.
- **Falle beim selben Fenster:** Der Kern ordnet Anfragen über die Fensternummer zu. Eine verspätete Anfrage der alten Seite, etwa das Speichern der Tabs, darf nicht beim neuen Projekt landen, und Ereignisse des alten Projekts dürfen die neue Seite nicht erreichen.
- **Falle beim neuen Fenster:** Schliesst das letzte Projektfenster, beendet `windowClosed` Codium. Das neue Fenster muss also vorher offen sein.
- **Schliessen:** `prepareToClose` (Ticket 38) speichert die Tabs und fragt nach offenen Tabellen-Änderungen. Es kennt bisher die Gründe „Schliessen“ und „Exit“; der Text der Frage muss auch hier stimmen.
- **Bestehende Tests** öffnen das zweite Projekt ohne Frage (`test/ui/projectWindows.test.ts` und weitere). Sie müssen die neue Rückfrage beantworten; die geprüfte Wirkung bleibt.
- **Ticket 43** (schönere Dialoge) ändert das Aussehen der Rückfragen. Die Reihenfolge ist frei; wer als Zweites kommt, zieht nach.

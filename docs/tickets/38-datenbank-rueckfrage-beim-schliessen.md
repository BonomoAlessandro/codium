# 38 – Datenbank: Rückfrage beim Schliessen des Fensters und bei „Exit“ mit offenen Tabellen-Änderungen

Status: `ready-for-agent` · Typ: AFK
Blockiert durch: –
User Stories: 166, 167 (Datenbank)
Spezifikation: „Datenbank“ (Bearbeiten), „Oberfläche“ (Rückfragen), Fenster und Beenden

Dieses Ticket kam nach Ticket 36 dazu, auf Entscheid des Nutzers zum offenen Punkt „Schliessen mit offenen Tabellen-Änderungen“ (2026-11-30). Seine Vorgabe: Es soll nachgefragt werden.

## Heutiger Stand

- **Rückfrage beim Tab:** Wer einen Tab mit Tabelleninhalt und offenem Änderungssatz schliesst, wird gefragt („Unsaved Changes“, „Discard“ oder „Cancel“).
  - Die Tabellenansicht meldet ihren Zustand über `onDirtyChange`.
  - Der Code-Bereich sammelt die betroffenen Tabs in `dirtyTablesRef` (`src/renderer/editor/EditorArea.tsx`).
  - Ebenso fragen Seitenwechsel, Sortierung und Filter nach (`confirmDiscard` in `src/renderer/database/TableView.tsx`).
- **Keine Rückfrage beim Fenster:** Das Schliessen des Projektfensters und „Exit“ (Projektmenü, `app.exit`) verwerfen einen offenen Änderungssatz ohne Rückfrage.
  - Der Kern sichert beim Schliessen eines Fensters nur die Datei-Tabs (`closeRequested` in `src/main/core/appCore.ts`).
  - Beim Beenden baut er alle Projekt-Kerne ab (`shutdown`).
- Das Review von Ticket 21 hat das als offenen Punkt festgehalten.

## Was gebaut wird

- **Wann gefragt wird:** Codium fragt nach, bevor ein offener Änderungssatz in einer Tabelle verloren ginge:
  - beim Schliessen eines Projektfensters, über das X, mit Alt + F4 oder über die Taskleiste;
  - bei „Exit“;
  - bei jedem weiteren Weg, der ein Projektfenster samt Tabs schliesst oder ersetzt. Der Agent sucht diese Wege und nennt sie im Ticket.
- **Rückfrage:**
  - Sie ist ein Dialog in der Oberfläche wie beim Tab (Spezifikation, „Rückfragen“), kein Dialog von Windows.
  - Sie nennt die betroffenen Tabellen (`schema.tabelle`).
  - Knöpfe wie beim Schliessen des Tabs: „Discard“ und „Cancel“, „Cancel“ ist vorgewählt. Ein Knopf „Submit“ ist nicht verlangt; der Agent darf ihn vorschlagen.
- **Cancel:** Das Fenster bleibt offen, Änderungssatz und Tabs bleiben unverändert.
- **Mehrere Fenster bei „Exit“:**
  - Jedes Fenster mit offenen Änderungen fragt, eines nach dem anderen, und zeigt sich dabei.
  - Bricht der Nutzer bei einem ab, endet das Beenden ganz, und kein Fenster wird geschlossen.
  - Weicht der Agent davon ab, begründet er es im Ticket.
- **Ohne offene Änderungen** schliesst alles so schnell wie heute, ohne Rückfrage und ohne spürbare Verzögerung.
- **Nichts hängt:** Antwortet die Oberfläche eines Fensters nicht, etwa weil sie abgestürzt ist, schliesst es trotzdem nach einer kurzen Frist. Der Agent nennt die Frist im Ticket.
- **Spezifikation:** Bei „Datenbank“ (Bearbeiten) und beim Schliessen der Fenster bzw. beim Beenden nachführen. Den offenen Punkt in `docs/offene-punkte.md` streichen.

## Ausserhalb des Umfangs

- Herunterfahren oder Abmelden von Windows. Windows lässt sich dabei nicht zuverlässig aufhalten. Der Agent hält fest, was dann geschieht.
- Absturz der App.
- Ungespeicherte Dateien: Sie speichert Codium beim Schliessen ohnehin automatisch.

## Akzeptanzkriterien

- [ ] Ein Playwright-Test im Testmodus mit dem Test-PostgreSQL prüft:
  - Mit offener Änderung in einer Tabelle zeigt das Schliessen des Fensters die Rückfrage mit dem Namen der Tabelle.
  - „Cancel“ lässt Fenster und Änderung bestehen.
  - „Discard“ schliesst das Fenster.
- [ ] Ein Test prüft dasselbe für „Exit“, auch mit zwei Fenstern, von denen eines offene Änderungen hat: Abbrechen schliesst keines.
- [ ] Ein Test prüft, dass ohne offene Änderungen keine Rückfrage kommt und das Fenster schliesst wie bisher.
- [ ] Ein Test prüft die Frist bei einer Oberfläche, die nicht antwortet, soweit sich das im Testmodus nachstellen lässt.
- [ ] Die bestehenden Tests zum Schliessen, Beenden und Wiederöffnen bleiben grün.
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Eine Zelle ändern, ohne zu speichern, und das Fenster über das X schliessen: Codium fragt nach. „Cancel“ behält die Änderung.
- [ ] Dasselbe mit „Exit“ aus dem Projektmenü.

## Umsetzung (Agent, 2026-12-07)

### Wege, die ein Projektfenster schliessen

| Weg | Rückfrage |
|---|---|
| Kreuz, Alt + F4, „Fenster schliessen“ und „Alle Fenster schliessen“ in der Taskleiste | ja, je Fenster (Ereignis `close`) |
| „Exit“ im Projektmenü (`app.exit`) | ja, über alle Fenster |
| Schliessen des letzten Fensters, das Codium beendet | ja, mit dem Fenster; das Beenden danach fragt nicht noch einmal |
| Abmelden, Herunterfahren | nein (ausserhalb des Umfangs): Codium speichert die Datei-Tabs wie bisher und endet; offene Tabellen-Änderungen sind verloren. Eine gerade offene Rückfrage hält das nicht auf. |
| Installer über ein laufendes Codium | nein: Er fragt selbst und beendet dann den Prozess (gelesen in der Vorlage von electron-builder, `allowOnlyOneInstallerInstance.nsh`) |
| „Reload“ im Menü der Entwicklungsversion | nein; die installierte App hat kein Menü |

Ein Projekt öffnen oder klonen ersetzt kein Fenster, sondern öffnet ein neues. Einen weiteren Weg, der ein Fenster samt Tabs ersetzt, gibt es nicht.

### Ablauf

Er setzt auf dem Speichern vor dem Schliessen auf (Ticket 07). Das Gespräch mit den Fenstern steht in `src/main/core/windowClosing.ts`, die Entscheide in `AppCore` (`prepareToClose`, `closeRequested`, `exit`).

1. **Speichern:** Der Kern bittet die Fenster mit `editor.flushRequest`, ihre Tabs zu speichern. Hat ein Fenster offene Tabellen-Änderungen, meldet es das sofort, ohne auf das Speichern zu warten. Sonst könnte ein langsames Laufwerk die Frist aufbrauchen, und das Fenster schlösse ungefragt.
2. **Fragen:** Das Fenster bekommt `window.confirmClose` und bestätigt, dass es fragt. Ab dann gibt es keine Frist. Der Kern holt es nach vorne.
3. **Noch eine Runde:** Nach den Antworten beginnt es bei 1., bis nirgends mehr Unbestätigtes offen ist. So zählen auch Änderungen, die während einer Frage in einem anderen Fenster entstehen, und alles bis dahin Getippte ist gespeichert.

Ohne offene Änderungen bleibt es bei einer Runde mit denselben Nachrichten wie vorher.

### Entscheide

- **Frist: 3 s**, dieselbe wie fürs Speichern (`DEFAULT_FLUSH_TIMEOUT_MS`).
  - Antwortet ein Fenster von Anfang an nicht, schliesst es nach einer Frist, nicht nach zweien.
  - Hängt es erst während der Frage, schliesst es 3 s nach dem nächsten Versuch (Kreuz oder „Exit“): Jeder Versuch verlangt eine neue Bestätigung, dass es noch fragt. Ohne das liesse sich ein solches Fenster nie mehr schliessen.
- **Mehrere Fenster bei „Exit“** wie im Ticket verlangt. Die Reihenfolge ist das Fenster, aus dem „Exit“ kam, dann nach der letzten Benutzung. „Discard“ in einem Fenster verwirft erst mit dem Beenden; bricht der Nutzer beim nächsten ab, ist noch alles da.
- **Das Kreuz während „Exit“ fragt:** Am fragenden Fenster erinnert es nur; geschlossen wird mit dem Beenden, und das Projekt gilt weiter als offen.
- **Zweiter Start während „Exit“:** Während Codium noch speichert, startet es danach neu, wie bisher. Während es fragt, zeigt der zweite Start nur die Frage.
- **Beschriftung:** „Discard and Close“ und „Discard and Exit“, wie der Knopf beim Schliessen des Tabs („Discard and Close“), statt nur „Discard“. So steht auf dem Knopf, was er tut.
- **Begonnene Eingaben zählen mit:** Alt + F4 und das Kreuz nehmen einer Zelle den Fokus nicht, also übernimmt sie ihre Eingabe nicht. Sie ginge sonst ohne Rückfrage verloren. Dasselbe gilt für Text im grossen Feld ohne „OK“. Das wirkt auch beim Schliessen des Tabs mit Ctrl + F4.
- **Rückfrage über einem offenen Dialog:** Sie kann jetzt über Einstellungen, Klonen, Verbindung oder dem grossen Feld erscheinen. Deren Tasten ruhen so lange (`isTopDialog`); sonst schlösse Escape den Dialog darunter mit.
- **Im Fenster-Port** fragt jetzt jeder Versuch den Kern. Vorher hielt ein Fenster, das sich gerade vorbereitete, jedes weitere Schliessen auf, auch das durch das Beenden der App. Bei höchstens 3 s fiel das nicht auf; mit einer offenen Frage hätte es das Beenden abgebrochen.

**Vorschlag:** ein dritter Knopf „Submit and Close“, der die Änderungen speichert und bei einem Fehler das Fenster offen lässt. Nicht gebaut, weil nicht verlangt.

### Tests

- **`test/main/windowClosing.test.ts`**, 16 Tests mit nachgemachten Fenstern:
  - **Ein Fenster:** ohne Änderungen wie bisher, „Cancel“ und neuer Versuch, Speichern nach „Discard“, weiterer Versuch während der Frage, keine Antwort, Hängenbleiben während der Frage, fremde und verspätete Antworten.
  - **„Exit“:** ohne Änderungen wie bisher, Abbrechen, mehrere Fenster nacheinander, Änderungen während der Frage, zweites „Exit“ und Kreuz, ein inzwischen geschlossenes Fenster, keine Antwort, Abmelden, zweiter Start.
- **`test/ui/databaseClose.test.ts`**, 4 Tests gegen das Test-PostgreSQL:
  - das Kreuz mit „Cancel“ und „Discard and Close“, mit 4 s Wartezeit über die Frist hinaus; ein Fenster ohne Änderungen schliesst in unter 2 s;
  - „Exit“ aus dem anderen Fenster;
  - begonnene Eingaben in der Zelle und im grossen Feld;
  - eine abgestürzte Seite und eine, die 20 s rechnet: Das Fenster ist nach 2,5 bis 8 s zu.
- Die bestehenden Tests zum Schliessen, Beenden und Wiederöffnen sind unverändert.
- **Gegenproben:** Je eine Stelle zurückgebaut, und der passende Test wird rot:
  - **Kern:** nie fragen, „Cancel“ nicht beachten, keine weitere Runde nach den Antworten, Erinnern ohne Frist, Frist auch während der Frage, Antworten aus fremden Fenstern, eine offene Frage beim Abmelden.
  - **App:** Schliessen trotz „Cancel“, begonnene Eingaben nicht zählen, Escape auch im Dialog darunter, Fokus zurück in die Tabelle statt in die Frage, zweite Frage beim zweiten Kreuz.
- **Wackeln gefunden und geklärt:** Der Test zur hängenden Oberfläche mass zuerst bis zum Ende des Prozesses und brauchte dafür manchmal 10 bis 17 s statt 3 s.
  - Ein Protokoll der Phasen zeigte, dass Codium auch dann nach 3,03 s fertig war. Node wartete danach noch auf den Debugger von Playwright („Waiting for the debugger to disconnect…“).
  - Jetzt misst der Test, wann das Fenster zu ist, und ein drittes Fenster hält Codium offen.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage.
- **Fenster im Testmodus** sind verborgen und nicht aktivierbar (Ticket 27). Das Schliessen lässt sich über den Hauptprozess auslösen, etwa mit `close()` am Fenster.
- **Ticket 37** ändert ebenfalls die Tabellenansicht (lange Werte). Werden beide nacheinander umgesetzt, baut das spätere auf dem früheren auf.

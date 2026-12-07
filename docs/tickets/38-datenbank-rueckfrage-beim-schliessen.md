# 38 – Datenbank: Rückfrage beim Schliessen des Fensters und bei „Exit“ mit offenen Tabellen-Änderungen

Status: `erledigt` (2026-12-07) · Typ: AFK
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

- [x] Ein Playwright-Test im Testmodus mit dem Test-PostgreSQL prüft:
  - Mit offener Änderung in einer Tabelle zeigt das Schliessen des Fensters die Rückfrage mit dem Namen der Tabelle.
  - „Cancel“ lässt Fenster und Änderung bestehen.
  - „Discard“ schliesst das Fenster.
- [x] Ein Test prüft dasselbe für „Exit“, auch mit zwei Fenstern, von denen eines offene Änderungen hat: Abbrechen schliesst keines.
- [x] Ein Test prüft, dass ohne offene Änderungen keine Rückfrage kommt und das Fenster schliesst wie bisher.
- [x] Ein Test prüft die Frist bei einer Oberfläche, die nicht antwortet, soweit sich das im Testmodus nachstellen lässt.
- [x] Die bestehenden Tests zum Schliessen, Beenden und Wiederöffnen bleiben grün.
- [x] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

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
2. **Fragen:** Das Fenster bekommt `window.confirmClose`, zeigt die Frage sofort über allem anderen und bestätigt, dass es fragt. Ab dann gibt es keine Frist. Der Kern holt es nach vorne.
3. **Noch eine Runde:** Nach den Antworten beginnt es bei 1., bis nirgends mehr Unbestätigtes offen ist. So zählen auch Änderungen, die während der Fragen entstehen, und alles bis dahin Getippte ist gespeichert.
   - Eine Zustimmung gilt nur für den Stand, den der Nutzer vor sich hatte. Das Fenster zählt dafür die Eingaben in Tabellen und meldet sich nur noch einmal, wenn seither eine dazukam.
   - Fenster, die eine Frist verstreichen liessen, lässt die nächste Runde aus. Sie dauert dann nur noch Millisekunden und erfasst, was während der Frist entstand.
   - Meldet ein Fenster Änderungen, wartet die Runde höchstens noch 200 ms auf die anderen. Ein hängendes Fenster hält die Frage so nicht auf.

Ohne offene Änderungen bleibt es bei einer Runde mit denselben Nachrichten wie vorher.

### Entscheide

- **Frist: 3 s**, dieselbe wie fürs Speichern (`DEFAULT_FLUSH_TIMEOUT_MS`).
  - Antwortet ein Fenster von Anfang an nicht, schliesst es nach einer Frist, nicht nach zweien.
  - Hängt es erst während der Frage, schliesst es 3 s nach dem nächsten Versuch (Kreuz oder „Exit“): Jeder Versuch verlangt eine neue Bestätigung, dass es noch fragt. Ohne das liesse sich ein solches Fenster nie mehr schliessen.
- **Mehrere Fenster bei „Exit“** wie im Ticket verlangt. Die Reihenfolge ist das Fenster, aus dem „Exit“ kam, dann nach der letzten Benutzung. „Discard“ in einem Fenster verwirft erst mit dem Beenden; bricht der Nutzer beim nächsten ab, ist noch alles da.
- **Das Kreuz während „Exit“:** Am fragenden Fenster erinnert es nur. Speichert „Exit“ noch, schliesst das Fenster ebenfalls erst mit dem Beenden. In beiden Fällen gilt das Projekt weiter als offen. Ein anderes Fenster lässt sich während der Frage normal schliessen.
- **„Exit“ kommt zum Schliessen dazu:** Es bleibt bei einer Frage. Sie gilt jetzt dem Beenden, und Titel und Knopf sagen das.
- **Zweiter Start während „Exit“:** Während Codium noch speichert, startet es danach neu, wie bisher. Während es fragt, zeigt der zweite Start nur die Frage.
- **Beschriftung:** „Discard and Close“ und „Discard and Exit“, wie der Knopf beim Schliessen des Tabs („Discard and Close“), statt nur „Discard“. So steht auf dem Knopf, was er tut.
- **Begonnene Eingaben zählen mit:** Alt + F4 und das Kreuz nehmen einer Zelle den Fokus nicht, also übernimmt sie ihre Eingabe nicht. Sie ginge sonst ohne Rückfrage verloren. Dasselbe gilt für Text im grossen Feld ohne „OK“. Das wirkt auch beim Schliessen des Tabs mit Ctrl + F4. Nach „Cancel“ steht die Zelle noch in der Eingabe, mit dem Fokus.
- **Die Frage steht über allem** (`useAskNow`): über Einstellungen, Klonen, Verbindung, dem grossen Feld, Suchfenstern und über einer anderen Rückfrage.
  - Die Tasten des Dialogs darunter ruhen so lange (`isTopDialog`); sonst schlösse Escape ihn mit.
  - Nimmt ihr etwas darunter den Fokus, etwa ein fertig geladener Wert oder ein fertiger Klon, holt sie ihn zurück.
- **Im Fenster-Port** fragt jetzt jeder Versuch den Kern, auch während sich das Fenster noch vorbereitet. Vorher verpuffte ein zweites Kreuz. Nur so kommt das Lebenszeichen zustande, das ein während der Frage hängendes Fenster wieder schliessbar macht.

**Vorschlag:** ein dritter Knopf „Submit and Close“, der die Änderungen speichert und bei einem Fehler das Fenster offen lässt. Nicht gebaut, weil nicht verlangt.

### Tests

- **`test/main/windowClosing.test.ts`**, 21 Tests mit nachgemachten Fenstern:
  - **Ein Fenster:** ohne Änderungen wie bisher, „Cancel“ und neuer Versuch, Speichern nach „Discard“, weiterer Versuch während der Frage, keine Antwort, Hängenbleiben während der Frage, fremde und verspätete Antworten.
  - **„Exit“:** ohne Änderungen wie bisher, Abbrechen, mehrere Fenster nacheinander, Änderungen während der Frage, zweites „Exit“ und Kreuz, ein inzwischen geschlossenes Fenster, keine Antwort, Abmelden, zweiter Start. Seit dem Review dazu: ein hängendes Fenster neben einem mit Änderungen, neue Änderungen nach der Zustimmung und nach „Submit“, das Kreuz während des Speicherns, „Exit“ während einer Frage zum Schliessen.
- **`test/ui/databaseClose.test.ts`**, 8 Tests gegen das Test-PostgreSQL:
  - das Kreuz mit „Cancel“ und „Discard and Close“, mit 4 s Wartezeit über die Frist hinaus; ein Fenster ohne Änderungen schliesst in unter 2 s;
  - „Exit“ aus dem anderen Fenster, auch während das Kreuz schon fragt;
  - zwei Fenster mit Änderungen: neue nach der Zustimmung werden noch einmal gefragt (seit dem Review);
  - die Frage über einer offenen Rückfrage, den Einstellungen und einem Suchfenster, und ein Wert, der unter ihr fertig lädt (seit dem Review);
  - Abmelden, während das Fenster fragt (seit dem Review);
  - begonnene Eingaben in der Zelle und im grossen Feld;
  - eine abgestürzte Seite, eine, die 30 s rechnet, und eine, die erst während der Frage hängen bleibt (beim zweiten Kreuz): Das Fenster ist jeweils nach 2,5 bis 8 s zu.
- Die bestehenden Tests zum Schliessen, Beenden und Wiederöffnen sind unverändert.
- **Gegenproben:** Je eine Stelle zurückgebaut, und der passende Test wird rot:
  - **Kern:** nie fragen, „Cancel“ nicht beachten, keine weitere Runde nach den Antworten, Erinnern ohne Frist, Frist auch während der Frage, Antworten aus fremden Fenstern, eine offene Frage beim Abmelden.
  - **App:** Schliessen trotz „Cancel“, begonnene Eingaben nicht zählen, Escape auch im Dialog darunter, Fokus zurück in die Tabelle statt in die Frage, zweite Frage beim zweiten Kreuz.
  - **Nach dem Review:**
    - Kern: Zustimmung für das ganze „Exit“, Kreuz während des Speicherns, hängendes Fenster hält die Frage auf, keine weitere Runde nach einer Frist, erster Grund bleibt, falsches Fenster beim zweiten Start.
    - App: Frage in der Warteschlange, Frage unter später geöffneten Dialogen, Fokus nicht zurückgeholt, Zustimmung für alles, Zelle übernimmt beim Fragen.
    - Das zweite Kreuz verpufft im Port: Diese Gegenprobe blieb zuerst grün. Seither prüft ein Test das Hängenbleiben während der Frage auch am echten Fenster.
- **Wackeln gefunden und geklärt:** Der Test zur hängenden Oberfläche mass zuerst bis zum Ende des Prozesses und brauchte dafür manchmal 10 bis 17 s statt 3 s.
  - Ein Protokoll der Phasen zeigte, dass Codium auch dann nach 3,03 s fertig war. Node wartete danach noch auf den Debugger von Playwright („Waiting for the debugger to disconnect…“).
  - Jetzt misst der Test, wann das Fenster zu ist, und ein drittes Fenster hält Codium offen.

### Testläufe (2026-12-07)

- `npm run typecheck`: sauber, vor und nach dem Review.
- **Vor dem Review:**
  - `npm test`: 67 Dateien, 628 Tests grün.
  - `npm run test:ui` (ab 09:49): 126 von 127, 648 s. Rot war „aufgeklappte Ordner überstehen einen Neustart“ (`fileTree.test.ts`): Der erste Doppelklick hing 30 s in Playwright, bevor etwas geschlossen wurde. Das Bild ist bekannt und in `offene-punkte.md` unter „Wackelige Tests“ nachgetragen.
- **Nach dem Review,** nacheinander und ohne andere Arbeit auf dem Rechner:
  - `npm test`: 67 Dateien, 633 Tests grün.
  - `npm run test:ui` (ab 10:31): 35 Dateien, 131 Tests grün, 642 s.

## Review

Ein zweiter Agent hat den Branch gegen Ticket, Spezifikation und Spielregeln geprüft. Zwingende Befunde gab es keine; zwei nannte er nahe daran. Eingearbeitet ist alles ausser dem Hinweis zum Installer.

**Sollte behoben werden**

1. **Die Frage konnte unsichtbar in der Warteschlange stehen.** War schon eine Rückfrage oder ein beschäftigter Dialog offen, meldete das Fenster „ich frage“, ohne dass etwas zu sehen war. Hing der Dialog davor, etwa an einem Git-Hook, liess sich das Fenster nicht mehr schliessen. Neu steht die Frage sofort über allem.
2. **Eine Zustimmung bei „Exit“ galt für das ganze Fenster,** auch für Änderungen, die danach entstanden. Neu gilt sie nur für das, was bis dahin offen war. Das betrifft auch ein Fenster, das inzwischen mit „Submit“ gespeichert und deshalb nie gefragt hatte.
3. **Das Kreuz, während „Exit“ noch speichert,** schloss das Fenster für sich allein, und sein Projekt ging beim nächsten Start nicht mehr auf. Ein Rückschritt gegenüber vorher, behoben.
4. **Nach „Cancel“ war der Fokus weg,** wenn eine Zelle bearbeitet wurde. Neu bleibt die Zelle in der Eingabe und bekommt den Fokus zurück.
5. **Das Beenden während einer Frage war am echten Fenster nicht getestet.** Ein UI-Test mit dem Ereignis zum Abmelden kam dazu.
6. **Zwei knappe Zeitgrenzen in den Kern-Tests:** Die Tests prüfen jetzt die Nachrichten statt der Zeit.

**Hinweise**

7. **Zweiter Start:** Er zeigt jetzt das fragende Fenster, auch wenn zuletzt ein anderes benutzt wurde.
8. **Text der Frage:** Kommt „Exit“ zum Schliessen dazu, sagt sie „Exit“ statt „Close Window“.
9. **Dialoge unter der Frage** konnten ihr Fokus oder Platz nehmen. Behoben mit eigener Ebene und zurückgeholtem Fokus.
   - Der Test dazu fand einen weiteren Fehler: Ging das grosse Feld erst unter der Frage auf, schloss Escape beide. Rückfragen verbrauchen die Taste jetzt ganz.
10. **„Exit“ wartete mit der Frage auf das langsamste Fenster.** Neu höchstens 200 ms. Was während einer verstrichenen Frist entsteht, erfasst eine weitere Runde.
11. **Testlücken** bei Rückfrage, Einstellungen und Suchfenster unter der Frage: geschlossen. Klonen und Verbindung nutzen denselben Weg (`isTopDialog`) und sind nicht eigens geprüft.
12. **Installer ohne PowerShell:** Er schickt zuerst ein weiches `taskkill`, dann blitzt die Frage kurz auf, bevor er hart beendet. Nichts geändert; das Verhalten liegt beim Installer, und die Grenze steht in `offene-punkte.md`.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage.
- **Fenster im Testmodus** sind verborgen und nicht aktivierbar (Ticket 27). Das Schliessen lässt sich über den Hauptprozess auslösen, etwa mit `close()` am Fenster.
- **Ticket 37** ändert ebenfalls die Tabellenansicht (lange Werte). Werden beide nacheinander umgesetzt, baut das spätere auf dem früheren auf.

# 41 – Viele Tabs im Terminal und in „Find“: Leiste scrollt, Titel bleiben einzeilig, Knöpfe bleiben sichtbar

Status: `erledigt` (2026-12-07) · Typ: AFK
Blockiert durch: –
User Stories: keine eigene; ergänzt die Terminal-Tabs (Spezifikation, „Terminal“) und die Trefferlisten in „Find“
Spezifikation: „Terminal“ (Tabs), „Oberfläche“ (Werkzeugfenster, Design: Scrollbalken)

Dieses Ticket kam nach Ticket 34 dazu, auf Wunsch des Nutzers (2026-12-04). Beim Aufnehmen der Bilder für Ticket 34 hat der Agent viele Terminals geöffnet. Dabei fiel auf, dass die Tab-Leiste des Terminals nie scrollt.

## Heutiger Stand

- **Aufbau:** Die Terminal-Tabs stehen in der Kopfzeile des Werkzeugfensters (`ToolWindowHeader`), in `.tool-window-actions` vor dem Knopf „Hide“.
  - Die Leiste `.terminal-tabs` (`src/renderer/terminal/TerminalToolWindow.tsx`) hat `overflow-x: auto` und `min-width: 0`.
  - Der Knopf „+“ („New Terminal“) steht in der Leiste, hinter dem letzten Tab.
  - Die Tabs nutzen die Klasse `.find-tab` der Trefferlisten in „Find“ (`src/renderer/search/FindToolWindow.tsx`, Leiste `.find-tabs`).
- **Beobachtet** (Aufnahmen im Testmodus, Fenster 1298 px breit, 150 %):
  - Mit 15 Terminals schrumpfen die Tabs. Ihre Titel brechen um, etwa „Local“ über „(2)“. Die Leiste wird höher als die Kopfzeile (rund 39 px statt 32 px).
  - Mit 30 Terminals wird die Leiste so breit wie ihr Inhalt (`scrollWidth` = `clientWidth` = 1999 px). Sie scrollt also nie und schiebt die Kopfzeile samt Titel „Terminal“, „+“ und „Hide“ aus dem Fenster.
- **Vermutete Ursache:** `.tool-window-actions` ist ein Flex-Element ohne `min-width: 0` und wächst mit seinem Inhalt. Damit bekommt die Leiste nie weniger Platz, als ihre Tabs brauchen, und `overflow-x: auto` greift nicht. Die Titel brechen um, weil die Tabs schrumpfen dürfen und kein `white-space: nowrap` haben.
- **„Find“:** Die Leiste `.find-tabs` hat kein `overflow`. Mit vielen Trefferlisten verhält sie sich vermutlich gleich; der Agent prüft das.

## Was gebaut wird

- **Leiste scrollt:** Passen die Tabs nicht in die Kopfzeile, scrollt die Leiste waagrecht. Die Kopfzeile bleibt so hoch wie die anderer Werkzeugfenster und im Fenster.
  - Der Titel des Werkzeugfensters und der Knopf „Hide“ bleiben immer sichtbar.
  - „+“ bleibt im Terminal immer erreichbar. Steht er heute in der Leiste, scrollt er mit weg; der Agent stellt ihn neben die Leiste, rechts vom letzten sichtbaren Tab.
- **Tabs:** Jeder Tab behält seine natürliche Breite. Sein Titel bleibt einzeilig und bricht nicht um. Ein sehr langer Titel, etwa nach dem Umbenennen, wird mit „…“ gekürzt; der volle Titel steht im Tooltip.
- **Bedienung wie bei den Datei-Tabs (Ticket 06):**
  - Das Mausrad über der Leiste scrollt sie waagrecht.
  - Ein neuer oder ausgewählter Tab wird in die Leiste gescrollt, etwa nach „+“, nach „Open in Terminal“ oder wenn ein Tab schliesst.
  - Passen nicht alle Tabs hinein, listet ein Pfeil alle Tabs, wie „Show All Tabs“ bei den Datei-Tabs. Ein Klick wählt den Tab.
- **Scrollbalken:** Ob die Leiste einen sichtbaren Balken zeigt, entscheidet der Agent anhand der Kopfzeile. Er hält die Entscheidung im Ticket fest.
  - Ohne Balken wie bei den Datei-Tabs: `scrollbar-width: none` an der Leiste. Der Einheitstest aus Ticket 34 erlaubt ausserhalb des Abschnitts „Scrollbalken“ nur das Verbergen.
  - Mit Balken hat er das Aussehen aus Ticket 34, und die Kopfzeile darf dadurch nicht höher werden.
- **„Find“:** Die Trefferlisten bekommen dasselbe Verhalten, wenn sie heute dasselbe Problem haben. Der Pfeil mit allen Tabs ist dort nicht verlangt.
- **Spezifikation:** Bei „Terminal“ (Tabs) nachführen, wie viele Tabs sich bedienen lassen.

## Ausserhalb des Umfangs

- Tabs per Ziehen umsortieren.
- Die Datei-Tabs im Code-Bereich; sie scrollen schon (Ticket 06).

## Akzeptanzkriterien

- [x] Ein Playwright-Test im Testmodus öffnet so viele Terminals, dass die Tabs nicht mehr hineinpassen (etwa 30), und prüft:
  - die Kopfzeile hat ihre normale Höhe und liegt ganz im Fenster;
  - der Titel „Terminal“, „+“ und „Hide“ sind sichtbar und bedienbar;
  - jeder Titel ist einzeilig;
  - die Leiste scrollt mit dem Mausrad;
  - der aktive bzw. neue Tab ist in der Leiste sichtbar;
  - der Pfeil listet alle Tabs, und ein Klick wählt einen verdeckten Tab.
- [x] Ein Test prüft „Find“ mit vielen Trefferlisten, soweit dort dasselbe Problem bestand: Kopfzeile normal hoch und im Fenster, Titel einzeilig.
- [x] Die bestehenden Tests zum Terminal (`test/ui/terminal.test.ts`) und zu „Find“ bleiben grün.
- [x] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Mit vielen Terminals bleibt die Kopfzeile ruhig; „+“ und „Hide“ sind immer da.
- [ ] Mausrad, Pfeil und Klick auf einen Tab führen schnell zum gesuchten Terminal.
- [ ] Ein langer Name nach dem Umbenennen wird sauber gekürzt.

## Umsetzung (Agent, 2026-12-07)

- **Ursache** wie vermutet: Die Leiste lag in einem Bereich, der mit seinem Inhalt wuchs, und die Tabs durften schrumpfen und umbrechen. „Find“ hatte dasselbe Problem: Mit 16 Trefferlisten ragte die Leiste bis 1'653 px in ein 1'260 px breites Fenster.
- **Aufbau des Kopfs:** Die Tabs stehen jetzt zwischen Titel und Knöpfen und geben als Einzige nach (`ToolWindowHeader`, Eigenschaft `tabs`). „+“ und Pfeil stehen neben der Leiste, rechts vom letzten sichtbaren Tab. Mit wenigen Tabs sieht der Kopf aus wie vorher.
- **Eine Komponente für beide** (`src/renderer/project/ToolWindowTabs.tsx`): Terminal und „Find“ nutzen sie. Den Pfeil hat damit auch „Find“; verlangt war er dort nicht, er kostet aber nichts, und beide verhalten sich gleich. „Git“ hat nur zwei feste Reiter und bleibt, wie es ist.
- **Ein Verhalten für alle Leisten** (`src/renderer/tabStrip.ts`): Mausrad, Überlauf und Einscrollen standen schon bei den Datei-Tabs (Ticket 06) und sind jetzt ein gemeinsamer Hook. Neu ist, dass auch beim Erscheinen des Pfeils eingescrollt wird: Er macht die Leiste schmaler, und der neue Tab im Terminal wäre sonst halb verdeckt. Bei den Datei-Tabs fiel das nie auf, weil sie beim Laden der Datei ohnehin noch einmal einscrollen.
  - **Seit dem Review** springt die Leiste nicht mehr zum aktiven Tab zurück, wenn der Nutzer ihn aus dem Bild gescrollt hat und anderswo Tabs schliesst. Das gilt auch für die Datei-Tabs.
- **Scrollbalken:** keiner, wie bei den Datei-Tabs. Der Kopf ist 32 px hoch und ein Tab 22 px; die 11 px hohe Greiffläche aus Ticket 34 läge auf den Titeln oder machte den Kopf höher. Das Mausrad, der Pfeil und das Einscrollen ersetzen ihn.
- **Kreuz und Mittelklick:**
  - Das Kreuz eines Tabs wählt ihn nicht mehr aus, wie bei den Datei-Tabs. Sonst scrollte ein halb verdeckter Tab beim Druck ins Bild, und das Kreuz rutschte unter der Maus weg.
  - Der Mittelklick, auch auf das Kreuz, startet nicht das eigene Scrollen von Chromium, das es auf scrollbaren Flächen gibt.
  - Trifft der zweite Klick eines Doppelklicks das Kreuz, weil der erste den Tab ins Bild gescrollt hat, gilt er dem Titel: Es wird umbenannt, nicht geschlossen. Zwei schnelle Klicks auf Kreuze schliessen weiter zwei Tabs.
- **Fokus:** Nach dem Kreuz, nach einem Klick auf einen Tab und nach der Liste aller Tabs liegt er im aktiven Terminal bzw. in der Trefferliste.
- **Langer Titel:** höchstens 240 px breit, mit „…“; der volle Titel steht im Tooltip, bei jedem Tab.

### Tests

- **`test/ui/toolWindowTabs.test.ts`**, 6 Tests:
  - **Terminal mit 30 Tabs:** Kopf 32 px hoch und ganz im Fenster; Titel, Leiste, „+“, Pfeil und „Hide“ nebeneinander ohne Überdeckung; alle Titel einzeilig. Nach jedem „+“ ist der neue Tab ganz zu sehen. Dazu Mausrad in beide Richtungen, Pfeil mit 30 Einträgen und Auswahl eines verdeckten Tabs samt Fokus im Terminal, Schliessen des aktiven und eines anderen Tabs, Kreuz am Rand, Mittelklick, Verbergen und „Open in Terminal“.
  - **Langer Name** nach dem Umbenennen.
  - **„Find“** mit 16 Trefferlisten.
  - **Seit dem Review:**
    - Fokus nach Kreuz, Klick und Liste, auch mit Escape, dem aktiven Eintrag und einem Kürzel;
    - Doppelklick auf einen angeschnittenen Tab, Aufräumen ohne Springen, ein schmaleres Fenster;
    - die Liste mit Tastatur und langem Wort.
- **`test/ui/editorKeys.test.ts`:** Der Test zu vielen Datei-Tabs prüft jetzt nach jedem Öffnen, dass der neue Tab ganz zu sehen ist.
- Am Stand vor dem Ticket sind alle drei neuen Tests rot.
- **Gegenproben:** Rot werden sie auch ohne Einscrollen beim Pfeil, ohne Mausrad, mit einem Kreuz, das den Tab auswählt, mit dem eigenen Scrollen von Chromium beim Mittelklick, mit umbrechenden Titeln, mit einer Leiste, die nicht nachgibt, und mit einem Pfeil, der nicht wählt. Zwei blieben grün:
  - Ein eigener Zustand für „Werkzeugfenster wieder sichtbar“ war überflüssig und ist entfernt.
  - `flex: none` an den Tabs sagt nur ausdrücklich, was einzeilige Titel schon bewirken.
  - Zu den Änderungen aus dem Review gibt es 13 weitere. Alle werden rot; eine erst, nachdem der Test zum Fokus geschärft war.

### Testläufe (2026-12-07)

- `npm run typecheck`: sauber, vor und nach dem Review.
- **Vor dem Review:** `npm test` mit 67 Dateien und 633 Tests grün, dazu einzeln die UI-Tests zu Tabs, Terminal, Suche und Tastenkürzeln. Einen vollen UI-Lauf gab es erst nach dem Review.
- **Nach dem Review:**
  - `npm run test:ui` (ab 13:19): 36 Dateien, 137 Tests grün, 1'034 s. Der Rechner war nebenher belastet.
  - `npm test`, erster Lauf: 632 von 633. Rot war „bewertet 100 000 Pfade schnell genug für jeden Tastendruck“ (`search.test.ts`) nach 44 s. Der geprüfte Code ist gegenüber `main` unverändert. Einzeln danach 3 von 3 grün; nachgetragen in `offene-punkte.md` unter „Wackelige Tests“.
  - `npm test`, zweiter Lauf: 67 Dateien, 633 Tests grün.
- **Nach dem Merge auf `main`:** `npm test` zuerst 630 von 633, mit drei zeitkritischen Tests des Kerns, an dem dieses Ticket nichts ändert. Danach dreimal hintereinander 633 Tests grün; Einzelheiten in `offene-punkte.md`.

## Review

Ein zweiter Agent hat den Branch gegen Ticket, Spezifikation und Spielregeln geprüft. Die Befunde sind mit zuerst roten Tests belegt und dann behoben.

**Muss behoben werden**

1. **Das Kreuz eines nicht aktiven Terminals nahm dem aktiven den Fokus,** und die nächsten Tasten gingen ins Leere. Eine Folge davon, dass das Kreuz den Tab nicht mehr auswählt. Behoben: Der Druck auf das Kreuz nimmt niemandem den Fokus.
2. **Ein Doppelklick zum Umbenennen konnte das Terminal schliessen.** Der erste Klick auf einen angeschnittenen Tab scrollt ihn ins Bild, und der zweite traf sein Kreuz. Die Shell endete samt Prozessbaum. Behoben.

**Sollte behoben werden**

3. **Mittelklick auf das Kreuz** startete weiter das Scrollen von Chromium. Behoben.
4. **Die Liste aller Tabs gab den Fokus nicht zurück,** nach Escape, nach der Wahl des aktiven Tabs und in „Find“ nach jeder Wahl. Behoben.
5. **Die Leiste sprang nach jedem geschlossenen Tab zum aktiven zurück.** Beim Aufräumen vieler Tabs störte das. Behoben, auch für die Datei-Tabs.
6. **Ein zweiter Klick auf den Pfeil schloss die Liste nicht.** Behoben, auch bei den Datei-Tabs.
7. **Ein langes Wort sprengte das Menü,** etwa ein Klassenname als Suchtext. Es bricht jetzt um, in allen Menüs.

**Hinweise**

8. **Die lange Liste lag über ihrem Pfeil.** Ein Menü an einem Knopf geht jetzt auf der Seite mit mehr Platz auf und ist höchstens so hoch. Das gilt für alle Menüs an einem Knopf.
9. **Tastatur im langen Menü:** Der hervorgehobene Eintrag kommt ins Bild. Mit der Tastatur geöffnet, ist der erste hervorgehoben.
10. **„Immer ganz zu sehen“ stimmte nicht,** wenn das Fenster schmaler wird. Jetzt scrollt die Leiste nach.
11. **`data-key` an den Datei-Tabs** las niemand mehr. Entfernt.
12. **Gleiche Titel im Menü** lassen sich nicht unterscheiden, und der aktive Tab ist nicht markiert. Nicht geändert: Wer Terminals unterscheiden will, benennt sie um. Dasselbe gilt für eine Shell, die bei offener Liste endet; die Einträge rücken nach, gewählt wird aber immer der Tab, der unter der Maus steht.
13. **Fokus nach einem Klick auf einen Tab:** Er geht jetzt immer in den Inhalt, auch beim schon aktiven Tab und wenn er vorher im Editor oder im Dateibaum lag. In „Find“ wäre er nach der Behebung von Punkt 1 dort geblieben; das fand eine Gegenprobe.
14. **Tests:** Mindestbreite und der Kopf von „Git“ sind nicht eigens geprüft. Ein schmaleres Fenster mit 900 px ist es jetzt.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Im Terminal nur mit cmd als Shell (stellt das Testgerüst ein); kein Kopieren oder Einfügen in Tests.
  - Viele Terminals heisst viele Shell-Prozesse: Der Test schliesst sie wieder bzw. beendet die App sauber. Die Schlussprüfung meldet übrig gebliebene Prozesse.
- **Datei-Tabs als Vorlage:** Waagrechtes Scrollen mit dem Mausrad, „Show All Tabs“ und das Einscrollen des aktiven Tabs stehen in `src/renderer/editor/EditorArea.tsx` (Ticket 06).
- **Ticket 34:** Scrollbalken stehen nur im Abschnitt „Scrollbalken“ von `app.css`; ausserhalb darf ein Element seinen Balken nur verbergen (Einheitstest `test/renderer/editorScrollbars.test.ts`).

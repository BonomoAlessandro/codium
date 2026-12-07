# 41 – Viele Tabs im Terminal und in „Find“: Leiste scrollt, Titel bleiben einzeilig, Knöpfe bleiben sichtbar

Status: `ready-for-agent` · Typ: AFK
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

- [ ] Ein Playwright-Test im Testmodus öffnet so viele Terminals, dass die Tabs nicht mehr hineinpassen (etwa 30), und prüft:
  - die Kopfzeile hat ihre normale Höhe und liegt ganz im Fenster;
  - der Titel „Terminal“, „+“ und „Hide“ sind sichtbar und bedienbar;
  - jeder Titel ist einzeilig;
  - die Leiste scrollt mit dem Mausrad;
  - der aktive bzw. neue Tab ist in der Leiste sichtbar;
  - der Pfeil listet alle Tabs, und ein Klick wählt einen verdeckten Tab.
- [ ] Ein Test prüft „Find“ mit vielen Trefferlisten, soweit dort dasselbe Problem bestand: Kopfzeile normal hoch und im Fenster, Titel einzeilig.
- [ ] Die bestehenden Tests zum Terminal (`test/ui/terminal.test.ts`) und zu „Find“ bleiben grün.
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Mit vielen Terminals bleibt die Kopfzeile ruhig; „+“ und „Hide“ sind immer da.
- [ ] Mausrad, Pfeil und Klick auf einen Tab führen schnell zum gesuchten Terminal.
- [ ] Ein langer Name nach dem Umbenennen wird sauber gekürzt.

## Umsetzung (Agent, 2026-12-07)

- **Ursache** wie vermutet: Die Leiste lag in einem Bereich, der mit seinem Inhalt wuchs, und die Tabs durften schrumpfen und umbrechen. „Find“ hatte dasselbe Problem: Mit 16 Trefferlisten ragte die Leiste bis 1'653 px in ein 1'260 px breites Fenster.
- **Aufbau des Kopfs:** Die Tabs stehen jetzt zwischen Titel und Knöpfen und geben als Einzige nach (`ToolWindowHeader`, Eigenschaft `tabs`). „+“ und Pfeil stehen neben der Leiste, rechts vom letzten sichtbaren Tab. Mit wenigen Tabs sieht der Kopf aus wie vorher.
- **Eine Komponente für beide** (`src/renderer/project/ToolWindowTabs.tsx`): Terminal und „Find“ nutzen sie. Den Pfeil hat damit auch „Find“; verlangt war er dort nicht, er kostet aber nichts, und beide verhalten sich gleich. „Git“ hat nur zwei feste Reiter und bleibt, wie es ist.
- **Ein Verhalten für alle Leisten** (`src/renderer/tabStrip.ts`): Mausrad, Überlauf und Einscrollen standen schon bei den Datei-Tabs (Ticket 06) und sind jetzt ein gemeinsamer Hook. Für die Datei-Tabs ändert sich nichts. Neu ist nur, dass auch beim Erscheinen des Pfeils eingescrollt wird: Er macht die Leiste schmaler, und der neue Tab im Terminal wäre sonst halb verdeckt. Bei den Datei-Tabs fiel das nie auf, weil sie beim Laden der Datei ohnehin noch einmal einscrollen.
- **Scrollbalken:** keiner, wie bei den Datei-Tabs. Der Kopf ist 32 px hoch und ein Tab 22 px; die 11 px hohe Greiffläche aus Ticket 34 läge auf den Titeln oder machte den Kopf höher. Das Mausrad, der Pfeil und das Einscrollen ersetzen ihn.
- **Kreuz und Mittelklick:**
  - Das Kreuz eines Tabs wählt ihn nicht mehr aus, wie bei den Datei-Tabs. Sonst scrollte ein halb verdeckter Tab beim Druck ins Bild, und das Kreuz rutschte unter der Maus weg.
  - Der Mittelklick startet nicht mehr das eigene Scrollen von Chromium, das es auf scrollbaren Flächen gibt.
- **Langer Titel:** höchstens 240 px breit, mit „…“; der volle Titel steht im Tooltip, bei jedem Tab.

### Tests

- **`test/ui/toolWindowTabs.test.ts`**, 3 Tests:
  - **Terminal mit 30 Tabs:** Kopf 32 px hoch und ganz im Fenster; Titel, Leiste, „+“, Pfeil und „Hide“ nebeneinander ohne Überdeckung; alle Titel einzeilig. Nach jedem „+“ ist der neue Tab ganz zu sehen. Dazu Mausrad in beide Richtungen, Pfeil mit 30 Einträgen und Auswahl eines verdeckten Tabs samt Fokus im Terminal, Schliessen des aktiven und eines anderen Tabs, Kreuz am Rand, Mittelklick, Verbergen und „Open in Terminal“.
  - **Langer Name** nach dem Umbenennen.
  - **„Find“** mit 16 Trefferlisten.
- **`test/ui/editorKeys.test.ts`:** Der Test zu vielen Datei-Tabs prüft jetzt nach jedem Öffnen, dass der neue Tab ganz zu sehen ist.
- Am Stand vor dem Ticket sind alle drei neuen Tests rot.
- **Gegenproben:** Rot werden sie auch ohne Einscrollen beim Pfeil, ohne Mausrad, mit einem Kreuz, das den Tab auswählt, mit dem eigenen Scrollen von Chromium beim Mittelklick, mit umbrechenden Titeln, mit einer Leiste, die nicht nachgibt, und mit einem Pfeil, der nicht wählt. Zwei blieben grün:
  - Ein eigener Zustand für „Werkzeugfenster wieder sichtbar“ war überflüssig und ist entfernt.
  - `flex: none` an den Tabs sagt nur ausdrücklich, was einzeilige Titel schon bewirken.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Im Terminal nur mit cmd als Shell (stellt das Testgerüst ein); kein Kopieren oder Einfügen in Tests.
  - Viele Terminals heisst viele Shell-Prozesse: Der Test schliesst sie wieder bzw. beendet die App sauber. Die Schlussprüfung meldet übrig gebliebene Prozesse.
- **Datei-Tabs als Vorlage:** Waagrechtes Scrollen mit dem Mausrad, „Show All Tabs“ und das Einscrollen des aktiven Tabs stehen in `src/renderer/editor/EditorArea.tsx` (Ticket 06).
- **Ticket 34:** Scrollbalken stehen nur im Abschnitt „Scrollbalken“ von `app.css`; ausserhalb darf ein Element seinen Balken nur verbergen (Einheitstest `test/renderer/editorScrollbars.test.ts`).

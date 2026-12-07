# 42 – Etwas mehr Abstand zwischen den Datei-Tabs

Status: `erledigt` (2026-12-07) · Typ: HITL
Blockiert durch: –
User Stories: ergänzt „Editor und Tabs“ und „Oberfläche und Werkzeugfenster“ (Stil des neuen IntelliJ)
Spezifikation: „Oberfläche“ (Design), „Editor, Tabs und Speichern“

Dieses Ticket kam nach Ticket 41 dazu, auf Wunsch des Nutzers (2026-12-07). Er will den Abstand zwischen den einzelnen Datei-Tabs über dem Editor ein wenig vergrössern, zum Beispiel zwischen „DatabaseResource.java“ und „common.js“.

Typ HITL, weil es ums Aussehen geht und „ein wenig“ sich am Bild entscheidet. Der Agent legt zuerst Bilder vor, der Nutzer wählt, erst dann wird eingebaut.

## Heutiger Stand

- **Aufbau:** Die Datei-Tabs (`.editor-tab` in `src/renderer/styles/app.css`, gezeichnet in `src/renderer/editor/EditorArea.tsx`) stehen in der Leiste `.editor-tabs` ohne Abstand nebeneinander.
- **Runde Fläche:** Der aktive Tab und der unter der Maus haben seit Ticket 25 eine runde Fläche (`.editor-tab::before`). Sie ist links und rechts um 1 px eingerückt (`inset: 5px 1px`).
- **Gemessen** im verborgenen Testfenster (2026-12-07), mit „DatabaseResource.java“, „common.js“ (aktiv), „README.md“ und „pom.xml“:

  | Abstand | heute |
  |---|---|
  | zwischen zwei Tabs | 0 px |
  | zwischen den runden Flächen zweier Tabs | 2 px |
  | vom Ende des Namens bis zum nächsten Symbol | 40 px |
  | vom sichtbaren Kreuz bis zum nächsten Symbol | 16 px |

  Die 40 px enthalten den Platz für das Kreuz, das nur am aktiven Tab und unter der Maus zu sehen ist.

## Was gebaut wird

- **Mehr Abstand zwischen den Tabs:** Die Flächen benachbarter Tabs rücken etwas auseinander. Wie viel, entscheidet der Nutzer am Bild.
  - Vorgeschlagen sind 4, 6 und 8 px zwischen den Flächen, dazu der heutige Stand mit 2 px.
  - Der Agent empfiehlt eine Variante und begründet sie.
- **Innen bleibt alles gleich:** Abstände zwischen Symbol, Name und Kreuz, Höhe, Rundung und Farben der Tabs.
- **Ablage:** Der Wert steht als Design-Variable in `tokens.css`, nicht als feste Zahl in `app.css`.
- **Kein toter Streifen:** Ein Klick zwischen zwei Flächen wählt weiter einen Tab, wie heute. Der Abstand entsteht also besser innerhalb der Tabs als durch eine Lücke zwischen ihnen. Weicht der Agent davon ab, begründet er es im Ticket.
- **Bilder (HITL):**
  - Aufnahmen aus dem verborgenen Testfenster, über Playwright im Testmodus, nie vom Desktop.
  - Ablage nach der Spielregel zu Bildern: Seite `entwuerfe/42-abstand-datei-tabs/index.html`, nicht versioniert, nach Abschluss gelöscht.
  - Zu sehen sind heute und jede Variante, bei 100 % und 150 %, jeweils mit:
    - dem aktiven Tab in der Mitte;
    - einem zweiten Tab unter der Maus direkt daneben, weil sich dann zwei Flächen gegenüberstehen;
    - einem angehefteten Tab und einem mit Git-Farbe.
  - Dazu eine Aufnahme mit so vielen Tabs, dass der Pfeil „Show All Tabs“ erscheint: Mit mehr Abstand passen etwas weniger hinein.
  - Der Nutzer entscheidet:
    - den Abstand;
    - ob die Tabs im Terminal und in „Find“ gleich behandelt werden (siehe „Ausserhalb des Umfangs“).

  Die Entscheidung kommt ins Ticket, in Worten.
- **Spezifikation:** Den Abstand bei „Oberfläche“ (Design) nachführen.

## Ausserhalb des Umfangs

- Die Tabs im Kopf von „Terminal“, „Find“ und „Git“ (heute 2 px Abstand), soweit der Nutzer sie auf den Bildern nicht dazunimmt. (Er hat sie dazugenommen, siehe „Entscheidung“.)
- Höhe, Farben und Symbole der Tabs.
- Eine Einstellung für den Abstand.

## Akzeptanzkriterien

- [x] Die Bilder wurden dem Nutzer vorgelegt, und seine Entscheidung steht im Ticket.
- [x] Ein Playwright-Test im Testmodus misst den freigegebenen Abstand zwischen den Flächen zweier benachbarter Tabs, und dass ein Klick dazwischen einen Tab wählt.
- [x] Der Wert steht als Design-Variable in `tokens.css`.
- [x] Viele Tabs verhalten sich wie bisher: Die Leiste scrollt, ein neuer oder ausgewählter Tab ist ganz zu sehen, und der Pfeil listet alle (Tickets 06 und 41, `test/ui/editorKeys.test.ts`).
- [x] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Mit mehreren offenen Dateien sind die Tabs klar voneinander getrennt, auch wenn die Maus neben dem aktiven Tab steht.
- [ ] Die Leiste wirkt nicht zu locker, und es passen noch genug Tabs hinein.
- [ ] Die Tabs in „Terminal“, „Find“ und „Git“ haben denselben Abstand.

## Entscheidung (2026-12-07)

Dem Nutzer lagen Bilder mit 2 px (heute), 4, 6 und 8 px vor, bei 100 % und 150 %, mit vielen Tabs und für das Terminal.

- **Abstand:** 6 px, wie vom Agenten empfohlen. Bei 4 px ist der Unterschied zu heute kaum zu sehen, bei 8 px wirkt die Leiste locker.
- **Werkzeugfenster:** Auch ihre Tabs bekommen denselben Abstand, „alles soll einheitlich sein“. Das gilt für „Terminal“, „Find“ und „Git“.

## Umsetzung (Agent, 2026-12-07)

- **Eine Variable:** `--tab-gap: 6px` in `tokens.css` gilt für beide Arten von Tab-Leisten.
- **Datei-Tabs** (`.editor-tab`): Die Fläche ist auf jeder Seite um die Hälfte des Abstands eingerückt, der Innenabstand des Tabs ist um ebenso viel grösser. Die Tabs stossen weiter aneinander, und Symbol, Name und Kreuz stehen in der Fläche, wo sie standen. Die erste Fläche beginnt wie bisher 5 px neben dem Rand der Leiste.
- **Werkzeugfenster** (`.find-tab`): derselbe Aufbau mit einer eigenen Fläche (`::before`) statt einer Lücke zwischen den Tabs. Die 2 px dort waren bisher ein toter Streifen; jetzt trifft auch hier jeder Klick einen Tab. Rechts der letzten Fläche, vor „+“ bzw. „Hide“, sind es dadurch 5 px statt 2 px.
- **Höchstbreiten:** Bei den Datei-Tabs begrenzen die 320 px nur den Inhalt, der Abstand ändert daran nichts. In den Werkzeugfenstern zählte der Rand mit; die Fläche ist dort weiter höchstens 240 px breit, der Abstand kommt dazu.
- **Platz:** Jeder Tab ist 4 px breiter als vorher. Im Testfenster passten bei vielen Tabs in allen Varianten gleich viele ganz ins Bild, nämlich sechs.

### Tests

- **`test/ui/tabGap.test.ts`**, 2 Tests, zuerst rot mit dem alten Abstand:
  - Datei-Tabs: 6 px zwischen allen Flächen, auch zwischen dem aktiven und dem unter der Maus, keine Lücke zwischen den Tabs, Innenabstände wie bisher, und ein Klick knapp links und rechts der Mitte wählt den linken bzw. rechten Tab.
  - Dasselbe für „Terminal“, „Find“ und „Git“.
  - In allen vier Leisten (seit dem Review): Gefärbt ist nur die Fläche des aktiven Tabs bzw. des Datei-Tabs unter der Maus, nie der Abstand daneben, und Name, Symbol und Kreuz liegen über ihr.
- **`test/ui/toolWindowTabs.test.ts`:** Die Höchstbreite von 240 px wird jetzt an der Fläche gemessen.
- **Gegenproben:** 7, alle rot: Variable auf 4 px, Abstand als Lücke zwischen den Tabs (beide Leisten), Innenabstand ohne Zuwachs, erste Fläche eingerückt, Fläche ohne Abstand, Höchstbreite ohne den Abstand. Dazu 4 zum Review, ebenfalls rot: Farbe am ganzen Tab, aktiver Tab ohne Farbe, Inhalt unter der Fläche (beide Leisten).

### Testläufe (2026-12-07, nach dem Review)

- `npm run typecheck`: sauber.
- `npm test`: 67 Dateien, 633 Tests grün.
- `npm run test:ui`, 37 Dateien mit 139 Tests:
  - Erster und zweiter Lauf: je 138 von 139. Beide Male hing Playwright 30 s beim ersten Klick nach dem Start, in `tabGap.test.ts` auf „Terminal“ und in `layout.test.ts` auf den Projektnamen. Mit dem Abstand hat das nichts zu tun; die Ursache ist nicht gefunden. Messungen dazu stehen in `offene-punkte.md` unter „Wackelige Tests“.
  - Dritter Lauf (ab 15:44): 139 von 139 grün, 708 s.

## Review

Ein zweiter Agent hat den Branch gegen Ticket, Spezifikation und Spielregeln geprüft. In der App fand er keinen Fehler.

1. **Der Test prüfte in den Werkzeugfenstern nur die Lage der Fläche, nicht, ob sie zu sehen ist.** Mit der Farbe am ganzen Tab, ohne Farbe oder mit verdecktem Inhalt blieb er grün. Behoben, auch für die Datei-Tabs.
2. **In „Abnahme von Hand“ fehlte der Punkt zu den Werkzeugfenstern,** der in der Prüfliste schon stand. Ergänzt.
3. **Der grössere Abstand vor „+“ und „Hide“** stand nicht im Ticket. Ergänzt; das Aussehen bleibt, es wirkt ruhiger als vorher.
4. **Schon vorher so:** Bei sehr langen Dateinamen ist der Schliessen-Knopf im Datei-Tab nur 12 statt 18 px breit. Nicht geändert, weil dieses Ticket innen nichts ändert; nachgetragen in `offene-punkte.md`.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Aufnahmen nur vom verborgenen Testfenster über Playwright, nie vom Desktop.
  - Keine echten Eingaben an den Desktop.
- **Einfachster Weg, zu prüfen:** die Fläche (`.editor-tab::before`) seitlich stärker einrücken und die Innenabstände des Tabs um denselben Betrag erhöhen. Dann bleibt innen alles gleich, und die Tabs stossen weiter aneinander.
- **Höchstbreite:** `.editor-tab` ist höchstens 320 px breit. Wächst der Innenabstand, bleibt bei sehr langen Namen etwas weniger Platz für den Text; die Höchstbreite allenfalls mitziehen.
- **Ticket 41:** Das Scrollen und Einscrollen der Leiste steht in `src/renderer/tabStrip.ts` und gilt auch für Terminal und „Find“.

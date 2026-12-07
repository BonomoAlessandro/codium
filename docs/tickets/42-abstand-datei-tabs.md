# 42 – Etwas mehr Abstand zwischen den Datei-Tabs

Status: `ready-for-human` · Typ: HITL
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

- Die Tabs im Kopf von „Terminal“, „Find“ und „Git“ (heute 2 px Abstand), soweit der Nutzer sie auf den Bildern nicht dazunimmt.
- Höhe, Farben und Symbole der Tabs.
- Eine Einstellung für den Abstand.

## Akzeptanzkriterien

- [ ] Die Bilder wurden dem Nutzer vorgelegt, und seine Entscheidung steht im Ticket.
- [ ] Ein Playwright-Test im Testmodus misst den freigegebenen Abstand zwischen den Flächen zweier benachbarter Tabs, und dass ein Klick dazwischen einen Tab wählt.
- [ ] Der Wert steht als Design-Variable in `tokens.css`.
- [ ] Viele Tabs verhalten sich wie bisher: Die Leiste scrollt, ein neuer oder ausgewählter Tab ist ganz zu sehen, und der Pfeil listet alle (Tickets 06 und 41, `test/ui/editorKeys.test.ts`).
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Mit mehreren offenen Dateien sind die Tabs klar voneinander getrennt, auch wenn die Maus neben dem aktiven Tab steht.
- [ ] Die Leiste wirkt nicht zu locker, und es passen noch genug Tabs hinein.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Aufnahmen nur vom verborgenen Testfenster über Playwright, nie vom Desktop.
  - Keine echten Eingaben an den Desktop.
- **Einfachster Weg, zu prüfen:** die Fläche (`.editor-tab::before`) seitlich stärker einrücken und die Innenabstände des Tabs um denselben Betrag erhöhen. Dann bleibt innen alles gleich, und die Tabs stossen weiter aneinander.
- **Höchstbreite:** `.editor-tab` ist höchstens 320 px breit. Wächst der Innenabstand, bleibt bei sehr langen Namen etwas weniger Platz für den Text; die Höchstbreite allenfalls mitziehen.
- **Ticket 41:** Das Scrollen und Einscrollen der Leiste steht in `src/renderer/tabStrip.ts` und gilt auch für Terminal und „Find“.

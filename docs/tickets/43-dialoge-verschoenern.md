# 43 – Schönere Dialoge, zum Beispiel beim Löschen einer Datei

Status: `ready-for-human` · Typ: HITL
Blockiert durch: –
User Stories: 32 (Löschen nach einer Rückfrage), 114, 132; ergänzt „Oberfläche und Werkzeugfenster“ (Stil des neuen IntelliJ)
Spezifikation: „Oberfläche“ (Design, Rückfragen), Präzisierung 29

Dieses Ticket kam nach Ticket 42 dazu, auf Wunsch des Nutzers (2026-12-07): Die modalen Dialoge sollen schöner werden, etwa der beim Löschen einer Datei.

Typ HITL, weil es ums Aussehen geht. Der Agent legt zuerst Bilder vor, der Nutzer wählt, erst dann wird eingebaut.

## Heutiger Stand

Angesehen und gemessen im verborgenen Testfenster (2026-12-07), mit „Delete“ und „Rename“ für `common.js`:

- **Doppelte Angaben:** „Delete“ sagt dreimal fast dasselbe: den Titel „Delete“, den Satz „Delete file “common.js”? It is moved to the Recycle Bin.“ und darunter eine Liste mit dem einen Eintrag `common.js`.
- **Liste wie ein Eingabefeld:** Die Liste der betroffenen Einträge (`.dialog-items`) hat dieselbe Fläche und Rundung wie das Feld in „Rename“ (`.dialog-input`). Mit einem Eintrag sieht sie aus, als könnte man hineinschreiben.
- **Gefährliches sieht harmlos aus:** „Delete“ hat dasselbe Blau wie „Rename“ oder „OK“.
- **Wenig Gliederung:** Titel und Text sind gleich gross (13 px), der Titel ist nur fetter. Ein Symbol gibt es nicht, auch nicht vor den Dateien.

**Wo die Dialoge herkommen:**

- **Gemeinsame Rückfragen** in `src/renderer/popup/Dialogs.tsx` (`AskDialog` mit Knöpfen, `TextDialog` mit Eingabefeld). 16 Stellen benutzen sie:

  | Bereich | Titel |
  |---|---|
  | Dateibaum | „Delete“, „Rename“, „New File“, „New Directory“, „Copy“ |
  | Git | „Rollback Changes“, „Conflict Markers“, „Abort Merge“ bzw. „Abort Rebase“, „Checkout Failed“, „Create New Branch“, „Rename Branch“, „Delete Branch“ |
  | Datenbank | „Delete Connection“, „Password for …“, „Unsaved Changes“ |
  | Fenster und Projekte | „Close Window“ bzw. „Exit“, „Remove Recent Project“ |

- **Eigene Dialoge** mit demselben Rahmen (`.dialog`): Einstellungen (`SettingsDialog.tsx`), Klonen (`CloneDialog.tsx`), Verbindung (`ConnectionDialog.tsx`) und der Zelleditor (`TableView.tsx`).
- **Aussehen:** Abschnitt „Rückfragen“ in `src/renderer/styles/app.css`.

## Was gebaut wird

- **Ein gemeinsames Aussehen für alle Dialoge.** Geändert wird an den gemeinsamen Bausteinen, nicht an jeder Stelle einzeln.
- **Vorgeschlagen sind zwei Varianten,** dazu der heutige Stand:
  - **A, aufgeräumt:**
    - Der Titel ist die Frage selbst („Delete “common.js”?“) und etwas grösser.
    - Darunter steht gedämpft, was passiert („The file is moved to the Recycle Bin.“).
    - Die Liste erscheint nur, wenn sie mehr sagt als der Titel: bei mehreren Einträgen, oder wenn der Ordner sonst nicht zu erkennen ist. Sie sieht nicht mehr wie ein Eingabefeld aus.
  - **B, mit Symbol:** wie A, dazu links ein Symbol für die Art der Frage (Warnung, Frage), wie in den Meldungsdialogen von IntelliJ.
- **In beiden Varianten:**
  - **Gefährliche Knöpfe sind rot,** also die, die etwas löschen oder verwerfen: „Delete“, „Rollback“, „Discard …“ und ähnliche. Der Agent geht alle 16 Stellen durch und hält im Ticket fest, welche Knöpfe dazugehören.
  - **Dateien und Ordner in der Liste** tragen das Symbol, das sie im Dateibaum haben (Tickets 32 und 35).
  - **Abstände** von Titel, Text, Feld und Knöpfen sind in allen Dialogen gleich, auch in den vier eigenen.
- **Das Verhalten bleibt, wie es ist:**
  - welcher Knopf vorgewählt ist, Enter, Escape, Tab und die Reihenfolge der Knöpfe;
  - lange Listen scrollen, lange Namen brechen um;
  - die Rückfrage beim Schliessen liegt über jedem anderen Dialog (Ticket 38);
  - Fehler und Hinweise im Dialog, etwa „already exists“ oder der Hinweis beim Umbenennen einer Java-Datei.
- **Ablage:** Neue Farben, Grössen und Abstände stehen als Design-Variablen in `tokens.css`.
- **Texte** bleiben Englisch, wie die ganze Oberfläche.
- **Bilder (HITL):**
  - Aufnahmen aus dem verborgenen Testfenster, über Playwright im Testmodus, nie vom Desktop.
  - Ablage nach der Spielregel zu Bildern: Seite `entwuerfe/43-dialoge-verschoenern/index.html`, nicht versioniert, nach Abschluss gelöscht.
  - Zu sehen sind heute, A und B nebeneinander, bei 100 % und 150 %, jeweils mit:
    - „Delete“ für eine Datei, für einen Ordner und für viele Einträge;
    - „Rename“, auch mit einem Fehler unter dem Feld;
    - „Rollback Changes“ und „Close Window“ mit offenen Tabellen-Änderungen;
    - einem der eigenen Dialoge, zum Beispiel den Einstellungen.
  - Der Nutzer entscheidet:
    - die Variante;
    - ob die Dialoge oben im Fenster bleiben (heute 14 % der Höhe) oder in die Mitte rücken.

  Die Entscheidung kommt ins Ticket, in Worten.
- **Spezifikation:** Das Aussehen der Dialoge bei „Oberfläche“ nachführen.

## Ausserhalb des Umfangs

- Neue Rückfragen, oder bestehende weglassen.
- „Nicht mehr fragen“ als Häkchen.
- Menüs, Suchfenster, Branch-Menü und Meldungen unten rechts.
- Der Ordnerdialog von Windows.
- Aufbau und Inhalt der Einstellungen, des Klon-Dialogs und der Verbindung; nur Rahmen, Titel, Abstände und Knöpfe ziehen mit.

## Akzeptanzkriterien

- [ ] Die Bilder wurden dem Nutzer vorgelegt, und seine Entscheidung steht im Ticket.
- [ ] Alle 16 Rückfragen und die vier eigenen Dialoge haben das freigegebene Aussehen; die Liste im Ticket nennt für jede Rückfrage, ob ihr bestätigender Knopf rot ist.
- [ ] Playwright-Tests im Testmodus prüfen:
  - „Delete“ für eine einzelne Datei nennt ihren Namen nur einmal, für mehrere Einträge nennt die Liste alle mit ihrem Symbol;
  - der rote Knopf beim Löschen, der blaue beim Umbenennen;
  - vorgewählter Knopf, Enter und Escape wie bisher.
- [ ] Text und Knöpfe haben genug Kontrast (mindestens 4,5:1), auch die Schrift auf dem roten Knopf; die Werte stehen im Ticket.
- [ ] Für Screenreader bleiben Titel und Text mit dem Dialog verbunden (`aria-labelledby`, `aria-describedby`).
- [ ] Ein sehr langer Dateiname und eine lange Liste sprengen den Dialog nicht, auch nicht in einem kleinen Fenster.
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Eine Datei, einen Ordner und mehrere Einträge löschen: Der Dialog ist auf einen Blick zu verstehen und gefällt.
- [ ] „Rename“, „New File“, „Rollback…“ und die Einstellungen passen im Aussehen dazu.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Aufnahmen nur vom verborgenen Testfenster über Playwright, nie vom Desktop.
  - Keine echten Eingaben an den Desktop.
- **Schnittstelle:** `AskButton` kennt heute nur `primary`. Nötig ist wohl eine Angabe wie `danger` am Knopf; sie sagt nichts darüber, welcher Knopf vorgewählt ist. `items` sind heute reine Texte; für die Symbole braucht es den Pfad und ob es ein Ordner ist.
- **Bestehende Tests** finden Dialoge über Titel und Texte. Wird der Titel zur Frage, müssen sie mitziehen. Dabei nur die Suche nach dem Dialog anpassen, nicht die geprüfte Wirkung.
- **Ticket 44** (Verschieben per Drag-and-drop) bringt eine weitere Rückfrage auf denselben Bausteinen. Wer als Zweites kommt, zieht sie nach.

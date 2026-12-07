# 46 – Markdown-Vorschau: Code-Blöcke schöner dargestellt und besser eingefärbt

Status: `ready-for-human` · Typ: HITL
Blockiert durch: –
User Stories: ergänzt die Markdown-Vorschau (Ticket 23)
Spezifikation: „Markdown-Vorschau“ (Code-Blöcke, Aussehen)

Dieses Ticket kam nach Ticket 45 dazu, auf Wunsch des Nutzers (2026-12-07): Code in der Vorschau einer `.md`-Datei, zum Beispiel JavaScript, soll schöner formatiert und farblich besser dargestellt sein.

Typ HITL, weil es ums Aussehen geht. Der Agent legt zuerst Bilder vor, der Nutzer wählt, erst dann wird eingebaut.

## Heutiger Stand

Die Vorschau (`src/renderer/markdown/MarkdownPreview.tsx`) färbt Code-Blöcke mit `monaco.editor.colorize` in der Sprache nach den drei Backticks. Angesehen und gemessen im verborgenen Testfenster (2026-12-07), dieselben Zeilen JavaScript in der Vorschau und als `code.js` im Editor:

**Farben**

| Block | Vorschau heute |
|---|---|
| `js`, `javascript` | Schlüsselwörter, Texte, Zahlen und Kommentare farbig; Funktions- und Methodennamen in der Grundfarbe, im Editor sind sie bei der Deklaration blau |
| `jsx` | `<App name="x">` ohne Farbe für das Tag |
| ohne Angabe nach den Backticks | ganz ohne Farbe |
| `{.js}` (Schreibweise anderer Werkzeuge) | ganz ohne Farbe |

Der Unterschied zum Editor kommt daher, dass der Editor zusätzlich die semantischen Farben des Sprachservers bekommt. Für einen Block in einer `.md`-Datei gibt es keinen.

**Darstellung**

- **Leere Zeilen am Ende:** Unter jedem eingefärbten Block steht leerer Raum. Ein einzeiliger Block ist dadurch etwa dreimal so hoch wie nötig.
- **Zeilenabstand:** rund 22 px statt 18 px im Editor; Code wirkt auseinandergezogen.
- **Ligaturen:** `=>` und `===` erscheinen als ein Zeichen, im Editor nicht.
- **Keine Angabe der Sprache** und kein Knopf zum Kopieren.
- **Eingerückte Code-Blöcke** (vier Leerzeichen statt Backticks) haben laut Code keinen eigenen Rahmen, sondern das Aussehen von Code im Text.

## Was gebaut wird

- **Darstellung,** in jedem Fall:
  - kein leerer Raum am Ende eines Blocks;
  - Zeilenabstand, Schrift und Ligaturen wie im Editor;
  - eingerückte Blöcke sehen aus wie die mit Backticks;
  - lange Zeilen scrollen weiter im Block.
- **Der Code selbst bleibt unverändert.** Codium ordnet ihn nicht neu an, bricht nicht um und ändert keine Einrückung. „Formatiert“ meint hier die Darstellung.
- **Farben, zwei Varianten zur Wahl,** dazu der heutige Stand:
  - **A, wie im Editor:** Deklarierte Funktions- und Methodennamen sind blau, Tags in JSX wie in HTML. Die Vorschau sieht damit aus wie dieselbe Datei im Code-Bereich.
  - **B, farbiger:** wie A, dazu aufgerufene Funktionen, Eigenschaften und Klassennamen in eigenen Farben aus dem Schema „Dark“.
- **Sprachen:** JavaScript, TypeScript, JSX und TSX stehen im Vordergrund. Der Agent prüft daneben Java, JSON, HTML, CSS, SQL, Shell, YAML und XML und hält im Ticket fest, was sich für sie ändert.
- **Sprachangabe:** Auch `{.js}` und `js{1,3}` werden erkannt, ebenso übliche Namen, die Monaco nicht kennt. Der Agent prüft, welche das sind, etwa für Shell und Textausgaben.
- **Bilder (HITL):**
  - Aufnahmen aus dem verborgenen Testfenster, über Playwright im Testmodus, nie vom Desktop.
  - Ablage nach der Spielregel zu Bildern: Seite `entwuerfe/46-markdown-vorschau-code/index.html`, nicht versioniert, nach Abschluss gelöscht.
  - Zu sehen sind heute, A und B nebeneinander, dazu dieselben Zeilen im Editor, jeweils mit:
    - einem längeren JavaScript-Block mit Funktionen, Klasse, Kommentaren und Textvorlagen;
    - JSX, JSON und Shell;
    - einem einzeiligen Block, einem mit langer Zeile und einem ohne Sprachangabe.
  - Der Nutzer entscheidet:
    - die Farben (A oder B);
    - die Fläche der Blöcke: heute heller als die Seite, oder dunkel mit feinem Rand wie der Editor;
    - ob oben rechts im Block die Sprache und beim Darüberfahren ein Knopf „Copy“ steht;
    - ob Codium bei Blöcken **ohne** Sprachangabe die Sprache errät. Das gibt Farbe, wo heute keine ist, kann aber danebenliegen, zum Beispiel bei Ausgaben aus dem Terminal.

  Die Entscheidung kommt ins Ticket, in Worten.
- **Spezifikation:** „Code-Blöcke“ und „Aussehen“ im Abschnitt „Markdown-Vorschau“ nachführen.

## Ausserhalb des Umfangs

- Code neu formatieren (wie Prettier), in der Vorschau oder in der Datei.
- Farben im Code-Bereich selbst ändern, auch die der `.md`-Datei links.
- Sprachfunktionen in der Vorschau: Fehler, Tooltips, Springen.
- Zeilennummern, hervorgehobene Zeilen, Code ausführen.
- Mermaid-Diagramme, Tabellen, Überschriften und der übrige Text der Vorschau.

## Akzeptanzkriterien

- [ ] Die Bilder wurden dem Nutzer vorgelegt, und seine Entscheidungen stehen im Ticket.
- [ ] Playwright-Tests im Testmodus prüfen an der Vorschau:
  - die freigegebenen Farben für Schlüsselwort, Text, Zahl, Kommentar und Funktionsnamen in JavaScript und für ein Tag in JSX;
  - ein einzeiliger Block ist nur eine Zeile hoch, plus Innenabstand;
  - Zeilenabstand wie im Editor;
  - ein eingerückter Block sieht aus wie einer mit Backticks;
  - der Text des Blocks ist Zeichen für Zeichen der aus der Datei, auch beim Markieren und Kopieren.
- [ ] Einheitstests decken das Erkennen der Sprachangabe ab, auch `{.js}`, Grossschreibung und unbekannte Namen.
- [ ] Code mit HTML darin, etwa `<script>` oder `<img onerror=…>`, erscheint als Text und wird nie zu HTML.
- [ ] Beim Tippen flackern die Farben nicht, und die Vorschau bleibt flüssig; gemessen mit einer `.md`-Datei mit vielen Code-Blöcken, im Speicher erzeugt.
- [ ] Das synchrone Scrollen vom Editor zur Vorschau stimmt weiter, auch mit den niedrigeren Blöcken.
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Eine eigene `.md`-Datei mit JavaScript öffnen: Der Code ist gut zu lesen und gefällt.
- [ ] Auch Blöcke in anderen Sprachen und ohne Sprachangabe sehen ordentlich aus.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Aufnahmen nur vom verborgenen Testfenster über Playwright, nie vom Desktop.
  - Keine echten Eingaben an den Desktop.
- **Leere Zeilen:** Vermutlich endet der Inhalt eines Blocks mit einem Zeilenumbruch, und `colorize` hängt an jede Zeile noch einen `<br/>` an. Zuerst belegen, dann beheben.
- **Bessere Farben ohne Sprachserver,** zu prüfen:
  - das Ergebnis von Monaco nachbearbeiten oder eine eigene Monarch-Sprache nur für die Vorschau, wie `jsonLanguage.ts` für JSON;
  - eine Bibliothek, die Code-Blöcke einfärbt. Dann nennt das Ticket Grösse, Lizenz und was sich beim Start ändert, und die Farben kommen weiter aus `SCHEME` in `src/renderer/editor/theme.ts`.
- **Sicherheit:** Die eingefärbten Blöcke kommen nach dem Bereinigen durch DOMPurify ins Dokument (`code.innerHTML`). Wer den Weg ändert, muss den Code selbst sicher maskieren.
- **Verzögerung:** `colorize` antwortet später; bis dahin steht der Code ohne Farbe da. Beim Tippen entsteht die Vorschau jedes Mal neu. Ein Zwischenspeicher nach Sprache und Inhalt hilft gegen Flackern, wie es ihn für Diagramme schon gibt (`PreviewCache`).

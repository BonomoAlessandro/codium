# 37 – Datenbank: Lange Werte gekürzt anzeigen, vollständig mit einem Griff

Status: `ready-for-agent` · Typ: AFK
Blockiert durch: –
User Stories: 164, 171 (Datenbank), ergänzt 161 (grosse Tabellen laden schnell)
Spezifikation: „Datenbank“ (Tabelleninhalt, Lange Werte, Bearbeiten)

Dieses Ticket kam nach Ticket 36 dazu, auf Entscheid des Nutzers zum offenen Punkt „Sehr grosse Werte im Tabelleninhalt“ (2026-11-30). Seine Vorgabe: In der Tabellenansicht soll eine gekürzte Fassung langer Werte stehen. Den vollständigen Inhalt will er aber schnell und einfach sehen können.

## Heutiger Stand

- **Laden:** Der Datenbank-Dienst (`src/main/core/database/databaseService.ts`) lädt je Seite 500 Zeilen, jede Zelle vollständig in ihrer Textdarstellung. Ein Wert im Megabyte-Bereich, etwa ein grosses JSON, kommt je Seite ganz in die Oberfläche. Das stand seit dem Review von Ticket 21 in den offenen Punkten.
- **Anzeige:** `src/renderer/database/TableView.tsx` schreibt den Wert unverändert in die Zelle.
  - NULL erscheint grau als „null“.
  - Binäre Spalten erscheinen als „binary, N bytes“.
- **Grosses Feld:** Mit Rechtsklick, „Open Editor“, öffnet sich ein grösseres Feld (`ValueEditor`), bei JSON mit Farben.
  - Ein Doppelklick bearbeitet die Zelle in der Zeile.
  - Ein mehrzeiliger Wert öffnet beim Doppelklick gleich das grosse Feld, weil ein einzeiliges Feld die Zeilenumbrüche verlöre.
- **Neu zeichnen:** Beim Tippen in einer Zelle werden alle Zeilen der Seite neu gezeichnet, ohne Memoisierung. Das stand ebenfalls in den offenen Punkten.
- **Fremde Änderung:** Ein Update trifft die Zeile nur, wenn Primärschlüssel und die ursprünglichen Werte der geänderten Spalten noch stimmen (Spezifikation, „Fremde Änderung“). Heute sind die ursprünglichen Werte die geladenen.

## Was gebaut wird

- **Gekürzt laden:**
  - Der Datenbank-Dienst holt je Zelle nur den Anfang des Werts. Der Agent wählt die Länge, etwa 1'000 Zeichen, und begründet sie.
  - Er weiss je Zelle, ob gekürzt wurde, möglichst auch die volle Länge. Gekürzt wird in der Abfrage selbst, damit grosse Werte gar nicht erst übertragen werden.
  - Das gilt auch für json und jsonb.
  - Binäre Spalten bleiben, wie sie sind.
- **Gekürzt anzeigen:**
  - Eine gekürzte Zelle ist als gekürzt erkennbar, etwa mit „…“ am Ende.
  - Was nicht in die Spaltenbreite passt, endet ebenfalls mit „…“.
  - Die Zeilenhöhe bleibt einzeilig, auch bei Zeilenumbrüchen im Wert.
- **Vollständig sehen, schnell und einfach:**
  - Ein Doppelklick auf eine gekürzte Zelle öffnet das grosse Feld mit dem vollständigen Wert. Bei mehrzeiligen Werten ist das schon heute so.
  - Dazu ein Tastenkürzel auf der ausgewählten Zelle. Der Agent sieht nach, welches IntelliJ im Data Editor dafür nutzt (etwa Shift + Enter), und prüft es gegen die Tastenbelegung von Codium.
  - Rechtsklick „Open Editor“ bleibt.
  - Das grosse Feld lädt den vollständigen Wert nach. Solange es lädt, zeigt es das an, und ein Fehler erscheint als Meldung.
  - Bei Views und Tabellen ohne Primärschlüssel lässt sich die Zeile womöglich nicht sicher wiederfinden. Der Agent wählt einen Weg, etwa dieselbe Abfrage mit Sortierung, Filter und Versatz für genau diese Zeile. Er begründet ihn im Ticket. Lässt sich die Zeile nicht eindeutig bestimmen, sagt das Feld das klar, statt einen fremden Wert zu zeigen.
- **Bearbeiten:**
  - Ein gekürzter Wert wird nie gekürzt gespeichert.
  - Eine gekürzte Zelle lässt sich nicht in der Zeile bearbeiten, sondern nur im grossen Feld mit dem vollständigen Wert.
  - Die Prüfung auf fremde Änderungen bleibt richtig, auch wenn ein ursprünglicher Wert nur gekürzt geladen ist. Der Agent wählt den Weg, etwa den vollständigen Wert beim Öffnen des Felds als ursprünglichen Wert merken oder in SQL über einen Hash vergleichen, und begründet ihn.
  - Wird in einer Zeile mit gekürztem Wert eine andere Spalte geändert, bleibt der gekürzte Wert unangetastet.
- **Flüssig tippen:** Beim Tippen in einer Zelle werden nicht mehr alle Zeilen der Seite neu gezeichnet. Der Agent misst das vorher und nachher mit einer Seite aus 500 Zeilen und nennt die Werte im Ticket.
- **Spezifikation:** Im Abschnitt „Datenbank“ unter Tabelleninhalt, Lange Werte und Bearbeiten nachführen. Den offenen Punkt in `docs/offene-punkte.md` streichen.

## Ausserhalb des Umfangs

- Binäre Werte ansehen oder herunterladen.
- Ein Wert-Panel neben der Tabelle, das der Auswahl folgt, wie in IntelliJ. Ein Vorschlag dazu darf ins Ticket.
- Andere Datenbanken als PostgreSQL.

## Akzeptanzkriterien

- [ ] Ein Test gegen das Test-PostgreSQL prüft:
  - Ein Wert über der Grenze (Text und jsonb, je einige MB) kommt gekürzt und als gekürzt markiert.
  - Ein Wert unter der Grenze kommt vollständig.
  - NULL, leerer Text und binäre Spalten verhalten sich wie bisher.
- [ ] Ein Test prüft das Nachladen des vollständigen Werts:
  - für eine Tabelle mit Primärschlüssel;
  - für eine View bzw. eine Tabelle ohne Primärschlüssel nach dem gewählten Weg, samt dem Fall, dass die Zeile nicht eindeutig ist.
- [ ] Ein Test prüft das Speichern:
  - Der im grossen Feld geänderte lange Wert landet vollständig in der Datenbank.
  - Eine Änderung an einer anderen Spalte derselben Zeile lässt den langen Wert unverändert.
  - Eine inzwischen fremd geänderte lange Zelle bricht das Speichern mit klarer Meldung ab.
- [ ] Ein Playwright-Test im Testmodus prüft:
  - Eine gekürzte Zelle zeigt die Markierung.
  - Doppelklick und Tastenkürzel öffnen das grosse Feld mit dem vollständigen Wert.
  - Eine gekürzte Zelle lässt sich nicht in der Zeile bearbeiten.
- [ ] Die Messung zum Neuzeichnen beim Tippen steht im Ticket, vorher und nachher.
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Eine Tabelle mit grossen JSON-Werten öffnet und blättert ohne spürbare Verzögerung. Die Zellen zeigen den Anfang mit „…“.
- [ ] Doppelklick bzw. das Tastenkürzel zeigt den vollständigen Wert, bei JSON mit Farben.
- [ ] Einen langen Wert ändern und mit „Submit“ speichern: In der Datenbank steht der vollständige neue Wert.

## Umsetzung (Agent, 2026-12-04)

### Gekürzt laden

- **Grenze: 1'000 Zeichen** (`DB_CELL_PREFIX` in `src/shared/types.ts`, gemeinsam für Kern und Oberfläche).
  - Eine Zelle ist höchstens 320 px breit und zeigt damit rund 40 Zeichen. 1'000 Zeichen reichen also weit für die Anzeige.
  - Übliche Werte bleiben ganz, etwa `varchar(255)`, Namen, Adressen und kurze Notizen. Sie lassen sich darum weiter in der Zeile bearbeiten, ohne Nachladen.
  - Eine Seite bleibt beschränkt: höchstens 500 Zeilen × Spalten × 1'000 Zeichen, statt beliebig vieler Megabyte.
- **In der Abfrage:**
  - `db.tableRows` fragt die Seite wie bisher ab, mit Filter, Sortierung, LIMIT und OFFSET, aber als innere Abfrage über die rohen Spalten.
  - Eine äussere Abfrage kürzt mit `left(spalte::text, 1000)` und misst mit `char_length(spalte::text)`. Die Länge kommt nur bei gekürzten Zellen, sonst NULL.
  - So werden nur die Zeilen der Seite in Text umgewandelt und gemessen, nicht alle Zeilen vor dem Sortieren. Der Plan in PostgreSQL zeigt die Projektion über dem Limit.
  - Die Reihenfolge bleibt, weil die äussere Abfrage nur projiziert, ohne Join und ohne Gruppierung.
  - Im Ergebnis steht `truncated` mit Zeile, Spalte und voller Länge.
- **Nicht gekürzt:**
  - **Der Primärschlüssel:** Mit ihm findet das Speichern die Zeile; ein gekürzter Schlüssel träfe keine oder die falsche.
  - **Binäre Spalten:** Sie zeigen weiter ihre Länge.
  - **Sechs Typen**, deren `::text` anders aussieht als die Textdarstellung, die PostgreSQL schickt: boolean, char(n), inet, cidr, name und "char". Sie sind kurz.
  - Gemessen mit dem Test-PostgreSQL:
    - boolean: `::text` gibt `true`, PostgreSQL schickt `t`;
    - inet: `10.0.0.1/32` statt `10.0.0.1`;
    - char(n): ohne Füllzeichen.
- **Mitgefundener Fehler aus Ticket 21:** Die Prüfung auf fremde Änderungen verglich `spalte::text` mit dem geladenen Wert. Ein Update auf einer boolean- oder inet-Spalte traf darum nie und brach stets mit „changed or deleted in the meantime“ ab; die Probe gegen das Test-PostgreSQL zeigte 0 Treffer. Diese Typen vergleicht der Dienst jetzt im eigenen Typ (`CAST($n AS typ)`), wie bisher schon char(n) (`OWN_TEXT_CAST`). Weil das Ticket verlangt, dass diese Prüfung richtig bleibt, ist es hier behoben, mit Test.

### Gekürzt anzeigen

- Eine gekürzte Zelle zeigt ihren Anfang und dahinter eine Marke „…“ auf grauem Grund. Die Marke bleibt sichtbar, auch wenn die Spalte den Anfang abschneidet, der dann wie bisher mit „…“ endet. So unterscheidet sich ein gekürzt geladener Wert von einem bloss abgeschnittenen.
- Der Tooltip nennt die volle Länge, etwa „200,018 characters, shortened here. Double-click or press Shift+Enter to see the full value.“
- Die Zeile bleibt einzeilig; Zeilenumbrüche im Wert fallen in der Zelle weg, wie bisher.
- Ein im grossen Feld geänderter Wert über 1'000 Zeichen erscheint ebenso gekürzt, mit Marke.

### Vollständig sehen

- **Tastenkürzel Shift + Enter.** In IntelliJ und DataGrip heisst die Aktion im Data Editor „Open in Value Editor“ (früher „Maximize“). Laut Hilfe von DataGrip, Seite „Cells“ (Fassungen 2021.3 bis 2026.3), liegt sie dort auf Shift + Enter.
  - Geprüft gegen Codium: Die Tastenbelegung kennt Shift + Enter nicht. In der Tabelle gab es bisher nur Ctrl + Enter („Submit“).
  - Im Feld einer Zelle übernimmt Shift + Enter die Eingabe wie Enter; das grosse Feld öffnet es nur, wenn keine Zelle bearbeitet wird.
- **Doppelklick** auf eine lange Zelle öffnet das grosse Feld statt des Felds in der Zeile, wie schon bei mehrzeiligen Werten. „Open Editor“ bleibt.
- **Nachladen:** Das grosse Feld lädt den vollständigen Wert mit `db.cellValue`.
  - Solange es lädt, zeigt es „Loading the full value…“; ein Fehler steht im Feld.
  - Der geladene Wert bleibt für die Seite gemerkt.
  - Das geht auch in Views und schreibgeschützten Tabellen, dort zum Lesen.
- **Die Zeile wiederfinden:**
  - **Mit Primärschlüssel:** über ihn und den geladenen Anfang samt Länge des gesuchten Werts. Hat sich die Zeile seit dem Laden geändert, sagt das Feld das, statt einen anderen Wert zu zeigen.
  - **Ohne Primärschlüssel** (Views, Tabellen ohne oder mit binärem Schlüssel): über alle geladenen Werte der Zeile, wie beim Speichern verglichen; gekürzte über Anfang und Länge, binäre über ihre Länge.
  - **Warum nicht über Sortierung, Filter und Versatz:** Dieselbe Abfrage mit demselben Versatz wäre unsicher. Ohne eindeutige Sortierung darf PostgreSQL die Zeilen jedes Mal anders liefern, etwa mit `synchronize_seqscans` bei grossen Tabellen, oder nach einer Änderung dazwischen.
  - **Mehrere Zeilen mit denselben geladenen Werten:** Der Dienst gruppiert die passenden Zeilen nach `md5(spalte::text)`.
    - Ein Hash heisst derselbe Wert, auch bei mehreren gleichen Zeilen; dann gilt dieser Wert.
    - Zwei Hashes heissen verschiedene Werte, die Zeile lässt sich nicht bestimmen. Das Feld sagt dann: „Several rows show the same values here but differ in this column, so Codium cannot tell which one this is. The full value is not shown.“
    - Keine passende Zeile heisst geändert oder gelöscht.

### Bearbeiten

- **Nicht in der Zeile:** Eine lange Zelle lässt sich nur im grossen Feld bearbeiten, mit dem vollständigen Wert. Gespeichert wird so immer der ganze Wert, nie der Anfang.
- **Fremde Änderung über einen Hash:**
  - `db.cellValue` liefert zum Wert `md5(spalte::text)`.
  - Der Änderungssatz trägt für gekürzt geladene Spalten statt des ursprünglichen Werts diesen Hash (`originalHashes`), und das Update prüft `md5(spalte::text) = $hash`.
  - **Warum ein Hash** statt des vollständigen Werts als ursprünglichem: Der Wert ginge sonst bei jedem Speichern ein zweites Mal über die Leitung, und die Oberfläche müsste ihn zusätzlich zum neuen Wert halten. Der Hash erkennt jede Änderung, auch hinter den ersten 1'000 Zeichen. MD5 dient hier nur zum Vergleichen, nicht zum Schutz.
  - **Ursprünglich** ist der Wert beim Öffnen des Felds. Was der Nutzer dort sieht, ersetzt er. Zwischen Laden der Seite und Öffnen greift die Prüfung über Anfang und Länge.
- **Set NULL** auf einer gekürzten Zelle lädt zuerst den Hash des vollständigen Werts; ein Fehler dabei erscheint als Meldung.
- **Andere Spalte derselben Zeile:** Das Update setzt nur die geänderten Spalten, der lange Wert bleibt unangetastet.
- Ein Änderungssatz mit einer gekürzten Zelle ohne geladenen Hash wird nicht geschickt; die Meldung nennt Spalte und Zeile. Das kommt nur vor, wenn ein Fehler in der Oberfläche den Weg über das grosse Feld umgeht.

### Flüssig tippen

- **Umbau:** Die Zeilen sind eine eigene, memoisierte Komponente (`TableRow`). Sie bekommt nur ihre eigenen Angaben:
  - geladene Werte, Änderungen und gekürzte Zellen der Zeile;
  - die ausgewählte Spalte und die Eingabe, nur in der betroffenen Zeile;
  - gleichbleibende Handler, die über eine Referenz den aktuellen Stand sehen.

  Beim Tippen zeichnet so nur die bearbeitete Zeile neu.
- **Messung:**
  - Aufbau: verborgenes Testfenster, Seite mit 500 Zeilen × 9 Spalten (4'500 Zellen), Feld in Zeile 250.
  - Je Lauf 80 Tastendrücke als Eingabe-Ereignis; ausgewertet die letzten 60.
  - „React“ ist die Zeit bis zum Ende des Ereignisses, also das Neuzeichnen durch React. „Mit Layout“ erzwingt danach Stil und Layout.

  | | React, Median | React, p90 | mit Layout, Median | mit Layout, p90 |
  |---|---|---|---|---|
  | vorher (3 Läufe) | 4,1–5,1 ms | 6,1–7,7 ms | 6,7–7,9 ms | 9,4–12,1 ms |
  | nachher (5 Läufe) | 0,8–3,1 ms | 1,0–4,4 ms | 3,0–14,0 ms | 3,7–20,5 ms |

  - Der jeweils höchste Wert nachher stammt aus dem ersten Lauf gleich nach dem Bauen: 3,1 bzw. 14,0 ms Median.
  - Ohne ihn liegt nachher React bei 0,8–0,9 ms (p90 1,0–1,4 ms) und mit Layout bei 3,0–3,7 ms (p90 3,7–5,9 ms).
  - Das Neuzeichnen durch React wird damit etwa fünfmal schneller. Was bleibt, ist vor allem das Layout der Tabelle mit 4'500 Zellen.

### Vorschlag (ausserhalb des Umfangs): Wert-Panel

IntelliJ zeigt im Data Editor auf Wunsch ein Panel neben der Tabelle, das den Wert der ausgewählten Zelle vollständig zeigt und der Auswahl folgt. In Codium ginge das mit derselben Anfrage `db.cellValue`: ein Bereich rechts in der Tabellenansicht, ein- und ausblendbar, mit Monaco schreibgeschützt und mit JSON-Farben. Er lädt mit kurzer Verzögerung nach, wenn die Auswahl auf einer gekürzten Zelle stehen bleibt. Das wäre ein eigenes Ticket.

### Tests

- **Langsamer Lauf** (gegen das Test-PostgreSQL), `test/slow/databaseLongValues.test.ts`, 5 Tests:
  - **Gekürzt laden:** Text (3 MB), jsonb und json gekürzt, mit Länge. Die Seite ist kleiner als 20 KB. Ein Wert mit genau 1'000 Zeichen kommt ganz, sein letztes Zeichen ausserhalb von ASCII; die Test-Datenbank hat die Kodierung WIN1252. NULL, leerer Text und binär wie bisher; boolean, inet und char(n) in ihrer Textdarstellung. Ein langer Primärschlüssel ist nicht gekürzt. Der Filter wirkt auf den ganzen Wert.
  - **Nachladen über den Primärschlüssel:** Wert und Hash. Eine inzwischen geänderte oder gelöschte Zeile gibt eine Meldung; binäre Werte werden abgelehnt.
  - **Ohne Primärschlüssel:** eine View und eine Tabelle ohne Schlüssel. Eine passende Zeile, zwei gleiche Zeilen, zwei Zeilen gleich bis über die Grenze und verschieden danach (Meldung), eine gelöschte Zeile.
  - **Speichern:** Ein langer Wert (2 MB) landet vollständig. Eine andere Spalte lässt den langen Wert und das JSON unverändert. Eine fremde Änderung nur hinter der Grenze bricht ab, auch für die andere Zeile im selben Satz. Ungültige Hashes und unbekannte Spalten werden abgelehnt.
  - **Eigener Typ:** boolean, inet und char(n) treffen beim Speichern ihre Zeile; eine fremd geänderte Adresse bricht weiter ab.
  - Die 6 Tests aus Ticket 21 (`databaseTables.test.ts`) bleiben grün.
- **Oberfläche:** `test/ui/databaseLongValues.test.ts`, 3 Tests.
  - Marke, Tooltip mit Länge, einzeilige Zeile.
  - Doppelklick auf Text und Shift + Enter auf jsonb öffnen das grosse Feld mit dem vollständigen Wert; die Marke am Ende steht nur im vollständigen. Ein Feld in der Zeile gibt es dabei nicht; kurze Zellen bearbeitet der Doppelklick weiter in der Zeile.
  - Der vollständige Wert in einer View, schreibgeschützt.
  - Ein langer Wert, im grossen Feld geändert und mit Ctrl + Enter gespeichert, steht vollständig in der Datenbank. Eine fremde Änderung danach bricht mit Meldung ab, und der Änderungssatz bleibt offen.
- **Gegenproben** (eine Stelle zurückgebaut, der passende Test wird rot):
  - ohne Kürzen in der Abfrage: 4 der 5 langsamen Tests;
  - ohne Hash-Vergleich beim Speichern: der Test zum Speichern;
  - boolean und inet wieder mit `::text`: die Tests zum Laden und zum eigenen Typ. Der Test zum eigenen Typ nahm seine ursprünglichen Werte zuerst aus derselben Abfrage und hielt dieser Gegenprobe nicht stand; jetzt nimmt er feste Werte.
  - ohne Prüfung auf mehrdeutige Zeilen: der Test ohne Primärschlüssel;
  - lange Werte wieder in der Zeile bearbeitbar: alle 3 Oberflächen-Tests;
  - ohne Shift + Enter: der erste Oberflächen-Test.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage. Grosse Werte in der Test-Datenbank sind keine Dateien und unbedenklich.
- **Werte als Text:** Die Spezifikation verlangt Werte in ihrer Textdarstellung, ohne Umwandlung in JavaScript-Zahlen oder -Daten. Das Kürzen geschieht auf dieser Textdarstellung.
- **Ticket 38** ändert ebenfalls die Tabellenansicht (Rückfrage beim Schliessen). Werden beide nacheinander umgesetzt, baut das spätere auf dem früheren auf.

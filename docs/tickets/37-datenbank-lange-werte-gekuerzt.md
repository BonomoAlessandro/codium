# 37 – Datenbank: Lange Werte gekürzt anzeigen, vollständig mit einem Griff

Status: `erledigt` (2026-12-04) · Typ: AFK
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

- [x] Ein Test gegen das Test-PostgreSQL prüft:
  - Ein Wert über der Grenze (Text und jsonb, je einige MB) kommt gekürzt und als gekürzt markiert.
  - Ein Wert unter der Grenze kommt vollständig.
  - NULL, leerer Text und binäre Spalten verhalten sich wie bisher.
- [x] Ein Test prüft das Nachladen des vollständigen Werts:
  - für eine Tabelle mit Primärschlüssel;
  - für eine View bzw. eine Tabelle ohne Primärschlüssel nach dem gewählten Weg, samt dem Fall, dass die Zeile nicht eindeutig ist.
- [x] Ein Test prüft das Speichern:
  - Der im grossen Feld geänderte lange Wert landet vollständig in der Datenbank.
  - Eine Änderung an einer anderen Spalte derselben Zeile lässt den langen Wert unverändert.
  - Eine inzwischen fremd geänderte lange Zelle bricht das Speichern mit klarer Meldung ab.
- [x] Ein Playwright-Test im Testmodus prüft:
  - Eine gekürzte Zelle zeigt die Markierung.
  - Doppelklick und Tastenkürzel öffnen das grosse Feld mit dem vollständigen Wert.
  - Eine gekürzte Zelle lässt sich nicht in der Zeile bearbeiten.
- [x] Die Messung zum Neuzeichnen beim Tippen steht im Ticket, vorher und nachher.
- [x] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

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
- **In der Abfrage:** `db.tableRows` arbeitet in drei Stufen.
  - **Innen** die Seite wie bisher, mit Filter, Sortierung, LIMIT und OFFSET, über die rohen Spalten.
  - **Darüber** eine Zwischenabfrage mit `OFFSET 0`: Sie wandelt jeden Wert einmal in seine Textdarstellung um. `OFFSET 0` hält PostgreSQL davon ab, die Stufe aufzulösen; sonst wiederholte es die Umwandlung für jede Verwendung, bei jsonb dreimal (Review).
  - **Aussen** kürzt `left(…, 1000)`, und `NULLIF(GREATEST(char_length(…), 1000), 1000)` misst. Die Längen kommen in einem einzigen Array, eine Spalte mehr statt einer je Spalte.
  - So werden nur die Zeilen der Seite umgewandelt, und jede nur einmal. Der Plan in PostgreSQL zeigt die Umwandlung über dem Limit.
  - Die Reihenfolge bleibt, weil die Stufen nur projizieren, ohne Join und ohne Gruppierung.
  - Im Ergebnis steht `truncated` mit Zeile, Spalte und voller Länge.
- **Nicht gekürzt:**
  - **Der Primärschlüssel:** Mit ihm findet das Speichern die Zeile; ein gekürzter Schlüssel träfe keine oder die falsche.
  - **Binäre Spalten:** Sie zeigen weiter ihre Länge.
- **Textdarstellung statt `::text`:** Kürzen, Messen, Wiederfinden und Vergleichen nutzen die Textdarstellung, wie PostgreSQL sie schickt.
  - In SQL ist das die Ausgabefunktion des Typs über `concat(spalte)`, mit `num_nulls(spalte) = 1` für NULL (`outputText` im Dienst).
  - `IS NULL` taugt dafür nicht: Ein Composite-Wert mit lauter NULL-Feldern ist `IS NULL`, aber kein NULL. Er wird als `(,)` geschickt.
  - Gemessen mit dem Test-PostgreSQL gibt `::text`:
    - bei boolean `true`, PostgreSQL schickt aber `t`;
    - bei inet `10.0.0.1/32` statt `10.0.0.1`;
    - bei char(n) den Wert ohne Füllzeichen;
    - bei xml eine Deklaration `<?xml version="1.0"?>`, die die Ausgabe weglässt (Review).
  - Der erste Stand verglich solche Typen über eine feste Liste im eigenen Typ; xml fehlte darin, und für xml gibt es keinen Gleichheitsoperator. Die Textdarstellung braucht keine Liste.
- **Mitgefundener Fehler aus Ticket 21:** Die Prüfung auf fremde Änderungen verglich `spalte::text` mit dem geladenen Wert.
  - Ein Update auf einer boolean-, inet- oder xml-Spalte (mit Deklaration) traf darum nie und brach stets mit „changed or deleted in the meantime“ ab. Die Probe gegen das Test-PostgreSQL zeigte 0 Treffer.
  - Jetzt vergleicht der Dienst die Textdarstellung. Das Ticket verlangt, dass diese Prüfung richtig bleibt; deshalb ist der Fehler hier behoben, mit Test.

### Gekürzt anzeigen

- Eine gekürzte Zelle zeigt ihren Anfang und dahinter eine Marke „…“ auf grauem Grund. Die Marke bleibt sichtbar, auch wenn die Spalte den Anfang abschneidet, der dann wie bisher mit „…“ endet. So unterscheidet sich ein gekürzt geladener Wert von einem bloss abgeschnittenen.
- Der Tooltip nennt die volle Länge, etwa „200,018 characters, shortened here. Double-click or press Shift+Enter to see the full value.“
- Die Zeile bleibt einzeilig; Zeilenumbrüche im Wert fallen in der Zelle weg, wie bisher.
- Ein im grossen Feld geänderter Wert über 1'000 Zeichen erscheint ebenso gekürzt, mit Marke.
- Ein geladener, ungekürzter Wert trägt nie die Marke, auch wenn er in JavaScript mehr als 1'000 Einheiten hat (Emoji zählen dort doppelt) oder ein langer Primärschlüssel ist (Review).

### Vollständig sehen

- **Tastenkürzel Shift + Enter.** In IntelliJ und DataGrip heisst die Aktion im Data Editor „Open in Value Editor“ (früher „Maximize“). Laut Hilfe von DataGrip, Seite „Cells“ (Fassungen 2021.3 bis 2026.3), liegt sie dort auf Shift + Enter.
  - Geprüft gegen Codium: Die Tastenbelegung kennt Shift + Enter nicht. In der Tabelle gab es bisher nur Ctrl + Enter („Submit“).
  - Im Feld einer Zelle übernimmt Shift + Enter die Eingabe wie Enter; das grosse Feld öffnet es nur, wenn keine Zelle bearbeitet wird.
- **Doppelklick** auf eine lange Zelle öffnet das grosse Feld statt des Felds in der Zeile, wie schon bei mehrzeiligen Werten. „Open Editor“ bleibt.
- **Nachladen:** Das grosse Feld lädt den vollständigen Wert mit `db.cellValue`.
  - Solange es lädt, zeigt es „Loading the full value…“; ein Fehler steht im Feld.
  - Der geladene Wert bleibt für die Seite gemerkt.
  - Das geht auch in Views, schreibgeschützten Tabellen und gelöschten Zeilen, dort zum Lesen.
  - Nach dem Schliessen bleibt der Fokus in der Tabelle, sodass ein weiteres Shift + Enter gleich wieder geht (Review).
- **Die Zeile wiederfinden:**
  - **Mit Primärschlüssel:** über ihn und den geladenen Anfang samt Länge des gesuchten Werts. Hat sich die Zeile seit dem Laden geändert, sagt das Feld das, statt einen anderen Wert zu zeigen.
  - **Ohne Primärschlüssel** (Views, Tabellen ohne oder mit binärem Schlüssel): über alle geladenen Werte der Zeile, wie beim Speichern verglichen; gekürzte über Anfang und Länge, binäre über ihre Länge.
  - **Warum nicht über Sortierung, Filter und Versatz:** Dieselbe Abfrage mit demselben Versatz wäre unsicher. Ohne eindeutige Sortierung darf PostgreSQL die Zeilen jedes Mal anders liefern, etwa mit `synchronize_seqscans` bei grossen Tabellen, oder nach einer Änderung dazwischen.
  - **Mehrere Zeilen mit denselben geladenen Werten:** Eine einzige Abfrage sammelt die passenden Zeilen und zählt ihre verschiedenen Werte über den Hash. Das ist ein Durchlauf durch die Tabelle; der erste Stand brauchte zwei (Review).
    - Ein Wert heisst derselbe Wert, auch bei mehreren gleichen Zeilen; dann gilt dieser.
    - Mehrere Werte heissen, dass sich die Zeile nicht bestimmen lässt. Das Feld sagt dann: „Several rows show the same values here but differ in this column, so Codium cannot tell which one this is. The full value is not shown.“
    - Keine passende Zeile heisst geändert oder gelöscht.
    - Ungekürzte Spalten stehen in der Bedingung zuerst; sie scheiden die meisten Zeilen aus, bevor lange Werte umgewandelt werden.

### Bearbeiten

- **Nicht in der Zeile:** Eine lange Zelle lässt sich nur im grossen Feld bearbeiten, mit dem vollständigen Wert. Gespeichert wird so immer der ganze Wert, nie der Anfang.
- **Fremde Änderung über einen Hash:**
  - `db.cellValue` liefert zum Wert den MD5-Hash seiner Textdarstellung.
  - Der Änderungssatz trägt für gekürzt geladene Spalten statt des ursprünglichen Werts diesen Hash (`originalHashes`), und das Update prüft den Hash der Textdarstellung gegen ihn.
  - **Warum ein Hash** statt des vollständigen Werts als ursprünglichem: Der Wert ginge sonst bei jedem Speichern ein zweites Mal über die Leitung, und die Oberfläche müsste ihn zusätzlich zum neuen Wert halten. Der Hash erkennt jede Änderung, auch hinter den ersten 1'000 Zeichen. MD5 dient hier nur zum Vergleichen, nicht zum Schutz.
  - **Ursprünglich** ist der Wert beim Öffnen des Felds. Was der Nutzer dort sieht, ersetzt er. Zwischen Laden der Seite und Öffnen greift die Prüfung über Anfang und Länge.
- **Set NULL** auf einer gekürzten Zelle lädt zuerst den vollständigen Wert samt Hash; ein Fehler dabei erscheint als Meldung. Nur den Hash zu laden wäre sparsamer, ist aber nicht gebaut (siehe „Bekannte Grenzen“).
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

- **Langsamer Lauf** (gegen das Test-PostgreSQL), `test/slow/databaseLongValues.test.ts`, 6 Tests:
  - **Gekürzt laden:** Text (3 MB), jsonb und json gekürzt, mit Länge. Die Seite ist kleiner als 20 KB. Ein Wert mit genau 1'000 Zeichen kommt ganz, sein letztes Zeichen ausserhalb von ASCII; die Test-Datenbank hat die Kodierung WIN1252. NULL, leerer Text und binär wie bisher; boolean, inet und char(n) in ihrer Textdarstellung. Ein langer Primärschlüssel ist nicht gekürzt. Der Filter wirkt auf den ganzen Wert.
  - **Nachladen über den Primärschlüssel:** Wert und Hash. Eine inzwischen geänderte oder gelöschte Zeile gibt eine Meldung; binäre Werte werden abgelehnt.
  - **Ohne Primärschlüssel:** eine View und eine Tabelle ohne Schlüssel. Eine passende Zeile, zwei gleiche Zeilen, zwei Zeilen gleich bis über die Grenze und verschieden danach (Meldung), eine gelöschte Zeile.
  - **Speichern:** Ein langer Wert (2 MB) landet vollständig. Eine andere Spalte lässt den langen Wert und das JSON unverändert. Eine fremde Änderung nur hinter der Grenze bricht ab, auch für die andere Zeile im selben Satz. Ungültige Hashes und unbekannte Spalten werden abgelehnt.
  - **Textdarstellung:** boolean, inet, char(n), xml mit Deklaration und ein Composite-Wert mit lauter NULL-Feldern treffen beim Speichern ihre Zeile. Die ursprünglichen Werte sind fest vorgegeben, wie PostgreSQL sie schickt. Eine fremd geänderte Adresse bricht weiter ab.
  - **UTF8 (seit dem Review):** eine eigene Datenbank in UTF8. Ein Emoji als 1'000. Zeichen bleibt ganz (in JavaScript zwei Einheiten), gezählt wird nach Zeichen. Ein Wert mit genau 1'000 Zeichen samt Emoji kommt vollständig. Nachladen und Hash stimmen mit Node überein, Speichern mit Hash.
  - Die 6 Tests aus Ticket 21 (`databaseTables.test.ts`) bleiben grün.
- **Oberfläche:** `test/ui/databaseLongValues.test.ts`, 5 Tests.
  - Marke ganz innerhalb der Zelle (Umrisse verglichen), Tooltip mit Länge, einzeilige Zeile.
  - Doppelklick auf Text und Shift + Enter auf jsonb öffnen das grosse Feld mit dem vollständigen Wert; die Marke am Ende steht nur im vollständigen. Ein Feld in der Zeile gibt es dabei nicht; kurze Zellen bearbeitet der Doppelklick weiter in der Zeile.
  - Der vollständige Wert in einer View, schreibgeschützt.
  - Ein langer Wert, im grossen Feld geändert und mit Ctrl + Enter gespeichert, steht vollständig in der Datenbank. Eine fremde Änderung danach bricht mit Meldung ab, und der Änderungssatz bleibt offen.
  - Seit dem Review:
    - „Loading the full value…“, solange die Tabelle gesperrt ist;
    - die Meldung im Feld bei einer inzwischen geänderten Zeile, ohne Editor;
    - „Set NULL“ auf einer gekürzten Zelle speichert NULL;
    - Shift + Enter auf einer Auswahl, deren Zeile es nicht mehr gibt, öffnet nichts und lässt das Fenster ganz;
    - der Fokus bleibt nach dem Schliessen in der Tabelle.
- **Gegenproben** (eine Stelle zurückgebaut, der passende Test wird rot), wiederholt auf dem Stand nach dem Review:
  - ohne Kürzen in der Abfrage: 5 der 6 langsamen Tests;
  - ohne Hash-Vergleich beim Speichern: der Test zum Speichern;
  - Vergleich wieder mit `::text`: der Test zur Textdarstellung. Im ersten Stand nahm dieser Test seine ursprünglichen Werte aus der Seite und hielt einer ähnlichen Gegenprobe nicht stand; jetzt sind sie fest.
  - ohne Prüfung auf mehrdeutige Zeilen: der Test ohne Primärschlüssel;
  - lange Werte wieder in der Zeile bearbeitbar: die Oberflächen-Tests mit Doppelklick;
  - ohne Shift + Enter: die Tests mit Shift + Enter;
  - ein Fehler beim Nachladen nicht im Feld: der Test zu Laden und Fehler;
  - ohne Schutz vor veralteter Auswahl: Das Fenster stürzt ab, der Test dazu wird rot.

### Testläufe (2026-12-04, nacheinander, allein auf dem Rechner)

- `npm run typecheck`: sauber, vor und nach dem Review.
- Vor dem Review:
  - `npm test` (ab 14:28): 66 Dateien, 611 Tests grün;
  - `npm run test:ui` (ab 14:30): 34 Dateien, 121 Tests grün, 555 s.
- Nach dem Review:
  - `npm test`: 66 Dateien, 611 Tests grün;
  - `npm run test:ui` (ab 15:11): 34 Dateien, 123 Tests grün, 549 s;
  - `npm run test:slow` (ab 15:21): 11 Dateien, 50 Tests grün, 154 s, darunter die 6 neuen und die 6 Tests aus Ticket 21 zur Datenbank.
- Keine Meldung der Schlussprüfung.
- Die Mess- und Probeskripte lagen unversioniert im Zwischenspeicher der Sitzung und sind gelöscht.

## Review

Ein zweiter Agent hat den Branch gegen Ticket, Spezifikation und Spielregeln geprüft. SQL-Injection fand er keine: Bezeichner laufen über `quoteIdent`, Werte, Längen und Hashes über Parameter. Die Befunde und was daraus wurde:

**Muss behoben werden**

1. **Shift + Enter auf einer Zeile, die es nicht mehr gibt, brachte das Fenster zum Absturz.** Etwa nach „Add Row“ und „Revert“ oder nach dem Speichern einer neuen 501. Zeile: Die Auswahl blieb stehen, das grosse Feld las die fehlende Zeile, und ohne Error Boundary war das Projektfenster leer.
   - **Behoben:**
     - Das grosse Feld öffnet nur für vorhandene Zeilen.
     - Neues Laden setzt Auswahl, Menü und Feld zurück; „Revert“ nimmt eine Auswahl auf neuen Zeilen weg.
     - `valueAt` übersteht eine fehlende Zeile.
   - **Test:** „Add Row“, „Revert“, Shift + Enter. Ohne die Schutzstellen stürzt das Fenster ab, und der Test wird rot.

**Sollte behoben werden**

2. **UI-Test, Doppelklick während des Neuladens:** Er wartet jetzt, bis die Tabelle nicht mehr lädt (`aria-busy`). Eingearbeitet.
3. **UI-Test und Zeilenumbruch in Monaco:** Der Vergleich entfernt jetzt auch die Zeilenwechsel des Umbruchs. Eingearbeitet.
4. **Lange jsonb-Werte wurden bis zu dreimal umgewandelt:** einmal zum Kürzen, zweimal zum Messen; PostgreSQL legt gleiche Ausdrücke nicht zusammen. Eingearbeitet: Eine Zwischenstufe mit `OFFSET 0` wandelt jeden Wert einmal um. Die Länge kommt aus einem einzigen Ausdruck, die Längen aller Spalten in einem Array; das löst auch Hinweis 16.
5. **Laden, Fehler im Feld und „Set NULL“ ungetestet:** Eingearbeitet, ein UI-Test für alle drei. Gesperrte Tabelle: „Loading the full value…“. Von aussen geänderte Zeile: Meldung im Feld ohne Editor. „Set NULL“ auf einer gekürzten Zelle: In der Datenbank steht NULL.

**Hinweise**

6. **Ungekürzte Werte mit Marke:** Ein langer Primärschlüssel oder Text mit Emoji (in JavaScript mehr als 1'000 Einheiten) erschien als gekürzt. Eingearbeitet: Geladene, unveränderte Zellen gelten nur als lang, wenn die Seite sie gekürzt hat.
7. **xml: Wert und Hash in verschiedener Darstellung.** `::text` behält bei xml eine Deklaration, die die Ausgabe weglässt. Eingearbeitet, und zwar grundsätzlich: Statt `::text` und der festen Liste von Typen mit eigenem Vergleich nutzt der Dienst überall die Textdarstellung, wie PostgreSQL sie schickt (`concat` mit `num_nulls`). Das gilt für Kürzen, Messen, Wiederfinden, Hash und den Vergleich beim Speichern. Mit Test für xml mit Deklaration und einen Composite-Wert mit lauter NULL-Feldern.
8. **Wettlauf beim Nachladen:** Fiel ein Doppelklick zwischen das Laden einer neuen Seite und ihr Zeichnen, konnte der Wert der alten Zeile unter der neuen landen. Eingearbeitet: Das Nachladen gilt nur für die Seite, aus der es seine Werte nahm (`pageRef`).
9. **Views mit wechselnden Werten** (`now()`, Aggregate ohne Ordnung) melden immer „changed or deleted in the meantime“. Festgehalten in `offene-punkte.md`, „Bekannte Grenzen“.
10. **Grosse Tabellen ohne Primärschlüssel:** Zwei volle Durchläufe je Nachladen; „Cancel“ bricht die Abfrage nicht ab und belegt eine der drei Verbindungen.
    - **Teils eingearbeitet:** Eine einzige Abfrage mit einem Durchlauf, ungekürzte Bedingungen zuerst.
    - **Als Grenze festgehalten:** dass „Cancel“ die Abfrage nicht abbricht und der Pool klein ist. Eine Zeitgrenze für die Abfrage brauchte eine eigene Verbindung mit `SET LOCAL statement_timeout`; das lohnt sich für diesen Randfall nicht.
11. **`md5()` fehlt im FIPS-Modus.** Als Grenze festgehalten. sha256 bräuchte eine Umwandlung in Bytes (`convert_to`) und PostgreSQL 11; der Fall ist für die eigene Datenbank des Nutzers selten.
12. **„Set NULL“ lädt den ganzen Wert für den Hash.** Verworfen und als Grenze festgehalten. Eine Variante nur für den Hash bräuchte einen zweiten Zwischenspeicher in der Oberfläche. Der Fall ist selten, und der Wert ist danach für die Seite gemerkt.
13. **UTF8 ungetestet:** Eingearbeitet. Ein langsamer Test mit eigener UTF8-Datenbank und einem Emoji genau an der Grenze.
14. **Sichtbarkeit der Marke:** `isVisible` übersieht Abschneiden. Eingearbeitet: Der Test vergleicht die Umrisse von Marke und Zelle.
15. **Kleinigkeiten:**
    - Der Fokus geht nach dem Schliessen des Felds zurück in die Tabelle.
    - Der Doppelklick öffnet lange Werte auch in gelöschten Zeilen zum Lesen, wie der Tooltip es sagt.
    - Eingearbeitet, mit Test für den Fokus.
16. **Mehr als 830 kürzbare Spalten** überschritten die Grenze von PostgreSQL für Spalten im Ergebnis. Erledigt mit Punkt 4: Die Längen kommen in einer einzigen Spalte.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage. Grosse Werte in der Test-Datenbank sind keine Dateien und unbedenklich.
- **Werte als Text:** Die Spezifikation verlangt Werte in ihrer Textdarstellung, ohne Umwandlung in JavaScript-Zahlen oder -Daten. Das Kürzen geschieht auf dieser Textdarstellung.
- **Ticket 38** ändert ebenfalls die Tabellenansicht (Rückfrage beim Schliessen). Werden beide nacheinander umgesetzt, baut das spätere auf dem früheren auf.

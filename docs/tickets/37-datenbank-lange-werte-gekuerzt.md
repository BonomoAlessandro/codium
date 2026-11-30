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

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage. Grosse Werte in der Test-Datenbank sind keine Dateien und unbedenklich.
- **Werte als Text:** Die Spezifikation verlangt Werte in ihrer Textdarstellung, ohne Umwandlung in JavaScript-Zahlen oder -Daten. Das Kürzen geschieht auf dieser Textdarstellung.
- **Ticket 38** ändert ebenfalls die Tabellenansicht (Rückfrage beim Schliessen). Werden beide nacheinander umgesetzt, baut das spätere auf dem früheren auf.

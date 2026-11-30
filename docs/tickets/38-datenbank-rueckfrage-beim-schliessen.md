# 38 – Datenbank: Rückfrage beim Schliessen des Fensters und bei „Exit“ mit offenen Tabellen-Änderungen

Status: `ready-for-agent` · Typ: AFK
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

- [ ] Ein Playwright-Test im Testmodus mit dem Test-PostgreSQL prüft:
  - Mit offener Änderung in einer Tabelle zeigt das Schliessen des Fensters die Rückfrage mit dem Namen der Tabelle.
  - „Cancel“ lässt Fenster und Änderung bestehen.
  - „Discard“ schliesst das Fenster.
- [ ] Ein Test prüft dasselbe für „Exit“, auch mit zwei Fenstern, von denen eines offene Änderungen hat: Abbrechen schliesst keines.
- [ ] Ein Test prüft, dass ohne offene Änderungen keine Rückfrage kommt und das Fenster schliesst wie bisher.
- [ ] Ein Test prüft die Frist bei einer Oberfläche, die nicht antwortet, soweit sich das im Testmodus nachstellen lässt.
- [ ] Die bestehenden Tests zum Schliessen, Beenden und Wiederöffnen bleiben grün.
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Eine Zelle ändern, ohne zu speichern, und das Fenster über das X schliessen: Codium fragt nach. „Cancel“ behält die Änderung.
- [ ] Dasselbe mit „Exit“ aus dem Projektmenü.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage.
- **Fenster im Testmodus** sind verborgen und nicht aktivierbar (Ticket 27). Das Schliessen lässt sich über den Hauptprozess auslösen, etwa mit `close()` am Fenster.
- **Ticket 37** ändert ebenfalls die Tabellenansicht (lange Werte). Werden beide nacheinander umgesetzt, baut das spätere auf dem früheren auf.

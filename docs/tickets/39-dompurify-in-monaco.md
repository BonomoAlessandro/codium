# 39 – Monacos eingebaute dompurify-Kopie auf die aktuelle Version heben

Status: `ready-for-agent` · Typ: AFK
Blockiert durch: –
User Stories: keine eigene
Spezifikation: Abhängigkeiten, Build (`build.mjs`)

Dieses Ticket kam nach Ticket 36 dazu, auf Entscheid des Nutzers zum offenen Punkt „dompurify“ (2026-11-30). Seine Vorgabe: „ja behebe das“.

## Heutiger Stand

- **Meldung:** `npm audit` meldete am 2026-11-22 eine Lücke mittlerer Stufe in dompurify bis 3.4.16, dazu weitere mittlere Meldungen, darunter minimatch. `npm audit fix --force` würde Monaco wechseln, also ein Breaking Change.
- **Eigene Kopie:** Codium nutzt dompurify `^3.4.17` für die Markdown-Vorschau. Installiert ist 3.4.17, nicht betroffen.
- **Monacos Kopie:** monaco-editor 0.57.0 nennt dompurify `3.4.15` mit fester Version als Abhängigkeit. Deshalb liegt eine zweite Kopie unter `node_modules/monaco-editor/node_modules/dompurify`. Diese meldet `npm audit`.
- **Was tatsächlich im Bundle landet** (Befund des Koordinators, vom Agenten zu bestätigen):
  - Monaco bindet dompurify nicht über das Paket ein. Es bringt eine eigene, eingebettete Kopie mit: `esm/vs/base/browser/dompurify/dompurify.js` mit Kopfzeile `DOMPurify 3.4.15`.
  - Darauf verweisen `esm/vs/base/browser/domSanitize.js` und `markdownRenderer.js` relativ (`import purify from './dompurify/dompurify.js'`).
  - Ein `overrides` in `package.json` allein beruhigt also nur `npm audit`. In der App liefe weiter 3.4.15.
- **Wofür Monaco es braucht:** Es reinigt damit HTML aus Markdown, etwa in Hover-Texten, in der Dokumentation zu Vorschlägen und in Meldungen.

## Was gebaut wird

- **Monaco nutzt in der App die aktuelle dompurify-Version:**
  - Der Agent lenkt beim Bauen den Import von Monacos eingebetteter Kopie auf das Paket `dompurify` von Codium um, etwa mit einem kleinen Plugin bzw. Alias in `build.mjs` für esbuild.
  - Dateien unter `node_modules` werden dafür nicht verändert.
  - Bevor er umlenkt, prüft er, dass die Schnittstelle passt: Standard-Export, Hooks, die Monaco nutzt (etwa `afterSanitizeAttributes`), und `sanitize` mit Monacos Optionen.
- **`npm audit` beruhigen:**
  - Über `overrides` in `package.json` verwendet auch Monacos Paket die eigene dompurify-Version, etwa mit `"monaco-editor": { "dompurify": "$dompurify" }`.
  - Gibt es eine neuere 3.x als 3.4.17, die weitere Lücken schliesst, hebt der Agent die eigene Abhängigkeit mit. Eine neue Hauptversion kommt nicht in Frage.
- **Weitere Meldungen von `npm audit`:**
  - Der Agent listet sie im Ticket, vorher und nachher, und ordnet jede ein: in der App ausgeliefert oder nur Werkzeug für Entwicklung und Build.
  - Er behebt sie nur, wenn es ohne Breaking Change und ohne neue Pakete geht. Die übrigen kommen in die offenen Punkte.
- **Schutz vor Rückfall:**
  - Ein Test bzw. eine Prüfung im Build stellt fest, dass im gebauten Renderer-Bundle keine dompurify-Kopie unter der Version von Codium steckt, etwa über die Kopfzeile `@license DOMPurify x.y.z`.
  - Bringt ein späteres Monaco-Update wieder eine alte Kopie mit, fällt das auf.
- **Doku:** Den offenen Punkt „dompurify“ in `docs/offene-punkte.md` streichen. Wo die Spezifikation oder das README Abhängigkeiten oder den Build beschreibt, die Umlenkung kurz nennen.

## Ausserhalb des Umfangs

- Ein Wechsel der Monaco-Version.
- Neue npm-Pakete, auch keine Hilfen wie patch-package.

## Akzeptanzkriterien

- [ ] Das gebaute Renderer-Bundle enthält dompurify nur in der Version von Codium (mindestens 3.4.17); ein automatischer Test oder eine Prüfung im Build stellt das sicher.
- [ ] `npm audit --registry=https://registry.npmjs.org/` meldet dompurify nicht mehr. Die übrigen Meldungen stehen im Ticket, vorher und nachher, mit Einordnung.
- [ ] Jedes `resolved` in `package-lock.json` zeigt auf `https://registry.npmjs.org/`.
- [ ] Hover-Texte mit Markdown in Monaco erscheinen weiter; die bestehenden UI-Tests zu Hover und Vorschlägen sind grün. Ein Test prüft zusätzlich, dass Monaco gefährliches HTML in einem Hover-Text weiter entfernt, etwa `<img onerror>` oder einen `javascript:`-Link, soweit sich das im Testmodus einfach herbeiführen lässt.
- [ ] Die Markdown-Vorschau funktioniert wie bisher; ihre Tests sind grün.
- [ ] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Beim Überfahren von Code in einer TypeScript-Datei erscheint die Dokumentation formatiert wie bisher.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage.
- **npm:**
  - Bei jedem Aufruf, der etwas installiert oder prüft, `--registry=https://registry.npmjs.org/` angeben.
  - `%USERPROFILE%\.npmrc` nicht lesen. Eine Warnung von npm über einen unbekannten Eintrag darin ist bekannt und hier nicht zu beheben.

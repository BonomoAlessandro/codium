# 39 – Monacos eingebaute dompurify-Kopie auf die aktuelle Version heben

Status: `erledigt` (2026-11-30) · Typ: AFK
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

- [x] Das gebaute Renderer-Bundle enthält dompurify nur in der Version von Codium (mindestens 3.4.17); ein automatischer Test oder eine Prüfung im Build stellt das sicher.
- [x] `npm audit --registry=https://registry.npmjs.org/` meldet dompurify nicht mehr. Die übrigen Meldungen stehen im Ticket, vorher und nachher, mit Einordnung.
- [x] Jedes `resolved` in `package-lock.json` zeigt auf `https://registry.npmjs.org/`.
- [x] Hover-Texte mit Markdown in Monaco erscheinen weiter; die bestehenden UI-Tests zu Hover und Vorschlägen sind grün. Ein Test prüft zusätzlich, dass Monaco gefährliches HTML in einem Hover-Text weiter entfernt, etwa `<img onerror>` oder einen `javascript:`-Link, soweit sich das im Testmodus einfach herbeiführen lässt.
- [x] Die Markdown-Vorschau funktioniert wie bisher; ihre Tests sind grün.
- [x] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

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

## Umsetzung (Agent, 2026-11-30)

**Vorweg:** Der Befund des Koordinators stimmt, mit einer kleinen Berichtigung: Nur `domSanitize.js` importiert die eingebettete Kopie (`import purify from './dompurify/dompurify.js'`). `markdownRenderer.js` und `ui/button/button.js` benutzen sie über `domSanitize.js` (`sanitizeHtml`, `safeSetInnerHtml`); in `markdownRenderer.js` kommt dompurify nur in Kommentaren vor. Das gebaute `dist/renderer/renderer.js` vom 2026-11-27 enthielt zwei Kopien, `@license DOMPurify 3.4.15` (Monaco) und `3.4.17` (Markdown-Vorschau); `mermaid.js` enthielt 3.4.17, der Editor-Worker keine. Die Kopie unter `node_modules/monaco-editor/node_modules/dompurify`, die `npm audit` meldete, landete nie im Bundle.

### Schnittstelle geprüft (vor dem Umlenken)

Monaco braucht von DOMPurify, alles in 3.5.0 vorhanden und gleich in der Bedeutung:

| Was Monaco benutzt | Wo | 3.5.0 |
|---|---|---|
| Standard-Export als fertige Instanz (`purify.addHook`, `purify.sanitize`) | `domSanitize.js` | ja; zusätzlich aufrufbar für eine neue Instanz (`DOMPurify(window)`) |
| Hook `afterSanitizeAttributes(node)`: prüft `href`, `src`, `poster` gegen die erlaubten Schemata | `hookDomPurifyHrefAndSrcSanitizer` | ja |
| Hook `uponSanitizeElement(node, data)` mit `data.tagName`, `data.allowedTags` | `replaceWithPlainTextHook` | ja |
| Hook `uponSanitizeAttribute(node, e)` mit `e.attrName`, `e.attrValue`, `e.keepAttr` | erlaubte Attribute mit Bedingung (`style`, `class`) | ja |
| `removeAllHooks()` nach jedem Aufruf | `doSanitizeHtml` | ja |
| `sanitize(text, cfg)` mit `ALLOWED_TAGS`, `ALLOWED_ATTR`, `ALLOW_UNKNOWN_PROTOCOLS`, `RETURN_DOM_FRAGMENT`, `RETURN_TRUSTED_TYPE`, `TRUSTED_TYPES_POLICY` | `doSanitizeHtml`, `sanitizeSurvivingStalePolicy` | ja; `javascript:` und `data:` bleiben auch mit `ALLOW_UNKNOWN_PROTOCOLS` verboten |

Monaco übergibt immer Text, nie DOM-Knoten. Die Verhaltensänderungen von 3.4.18 und 3.5.0 betreffen `SAFE_FOR_TEMPLATES`, `IN_PLACE`, `CUSTOM_ELEMENT_HANDLING`, DOM-Knoten als Eingabe und `sanitize()` aus einem Hook heraus; nichts davon benutzen Monaco, die Markdown-Vorschau (Text, `FORBID_TAGS`, `FORBID_ATTR`, `ADD_ATTR`, für das SVG von Mermaid `USE_PROFILES` mit `FORBID_*`) oder Mermaid (Text, Hooks `beforeSanitizeAttributes` und `afterSanitizeAttributes`, in seiner eigenen Datei `mermaid.js`). Die neue Warnung von 3.4.18 für `USE_PROFILES` zusammen mit `ALLOWED_TAGS` bzw. `ALLOWED_ATTR` trifft die Vorschau nicht.

### Entscheidungen

- **dompurify 3.5.0 statt 3.4.17** (`^3.5.0`): Für 3.4.17 kennt die Registry keine Meldung mehr (geprüft über die Abfrage, die `npm audit` benutzt). 3.4.18 und 3.5.0 schliessen laut ihren Release-Notizen aber weitere Lücken: weitere Umgehungen von `SAFE_FOR_TEMPLATES`, Lücken bei `IN_PLACE`, einen Absturz, wenn ein Hook `uponSanitizeAttribute` mehrere Attribute entfernt, und einen `sanitize()`-Aufruf aus einem Hook, der die Einstellungen des äusseren Aufrufs ersetzte. 3.5.0 ist dieselbe Hauptversion, und laut DOMPurify gibt es kein weiteres 3.4.x. Mermaid 12.3.0 verlangt `^3.4.17` und nutzt dieselbe Kopie.
- **Umlenkung mit einem Plugin für esbuild** (`monacoUsesCodiumDompurify` in `scripts/monacoDompurify.mjs`, eingebunden in `build.mjs` beim Bündeln der Oberfläche), nicht mit `alias`: `alias` von esbuild gilt nur für Paketnamen, nicht für relative Pfade wie `./dompurify/dompurify.js`. Das Plugin greift nur bei Importen aus Dateien von `monaco-editor` und fängt auch einen späteren Import des Pakets selbst (`dompurify`) ab. Seit dem Review liest es vor dem Umlenken die Kopfzeile der eingebetteten Kopie und bricht ab, wenn sie neuer ist als die von Codium oder keine Version erkennen lässt (siehe „Review“).
- **Eigene Instanz für Monaco:** Monaco bekommt `DOMPurify()` aus dem Paket von Codium (bis zum Review `DOMPurify(window)`), also wie bisher eine Instanz für sich allein. Ohne Argument nimmt DOMPurify das globale `window`, wie Monacos eigene Kopie. Monaco setzt seine Hooks bei jedem Aufruf neu und entfernt danach alle (`removeAllHooks`); auf der Standard-Instanz des Pakets träfe das künftig auch andere Nutzer derselben Datei. Heute gäbe es keinen: Die Markdown-Vorschau hat ihre eigene Instanz, Mermaid liegt in `mermaid.js`. Wie bisher legt jede Instanz bei Bedarf ihre eigene Trusted-Types-Richtlinie an; die Sicherheitsrichtlinie in `index.html` schränkt Trusted Types nicht ein.
- **Prüfung im Build** (`assertOnlyCodiumDompurify`, nach jedem `node build.mjs`, also auch bei `npm start`, `npm run test:ui`, `npm run test:packaged` und `npm run dist`): Für die JavaScript-Dateien, die esbuild laut seiner Metadatei für die drei Bündel der Oberfläche schreibt (`renderer.js`, `mermaid.js`, `editor.worker.js`), gilt:
  - Jede Kopfzeile `@license DOMPurify x.y.z` nennt genau die Version des Pakets von Codium (`node_modules/dompurify`). Gleichheit statt „nicht darunter“, weil auch eine neuere zweite Kopie eine zweite Kopie wäre. esbuild behält diese Kopfzeilen beim Verkleinern (am Dateiende).
  - `renderer.js` muss die Kopfzeile enthalten, sonst prüfte die Suche nichts (etwa wenn jemand die Lizenzkommentare abstellt).
  - Laut der Metadatei von esbuild (`metafile`) kommt jede gebündelte Datei unter `node_modules` mit „dompurify“ im Pfad aus `node_modules/dompurify/`. So fällt auch eine Kopie ohne Kopfzeile auf, etwa eine verschachtelte unter Mermaid. Eigene Dateien ausserhalb von `node_modules` zählen nicht (seit dem Review).

  Bei einem Befund bricht das Bauen mit einer Liste ab, die Datei und Version bzw. Quelle nennt.
- **`overrides`:** `"monaco-editor": { "dompurify": "$dompurify" }`. Ein `npm install` allein liess die vorhandene Kopie unter Monaco liegen (`npm ls` zeigte sie als „invalid“). Erst `npm install monaco-editor@^0.57.0 --save-dev` löste Monacos Abhängigkeiten neu auf und entfernte sie; Monaco bleibt 0.57.0, die Angabe in `package.json` ist unverändert.
- **Nebenbei in `package-lock.json`:** npm hat bei `@embedded-postgres/windows-x64` das `"optional": true` entfernt. Das Paket ist eine direkte Entwicklungsabhängigkeit; npm schreibt das so, sobald es die Datei neu berechnet. Unter Windows ohne Wirkung. Alle 584 `resolved` zeigen auf `https://registry.npmjs.org/`.

### `npm audit` vorher und nachher

Jeweils `npm audit --registry=https://registry.npmjs.org/` am 2026-11-30.

**Vorher:** 8 Meldungen (2 niedrig, 6 mittel).

| Paket | Stufe | Installiert unter | Einordnung |
|---|---|---|---|
| dompurify ≤ 3.4.16 (GHSA-p98j-92pf-mc4p, GHSA-6688-9rhm-gjv2, GHSA-c6gr-qvv4-5v3f, GHSA-cg2g-xh64-v4q7, GHSA-mrv2-3pqr-j5jr) | niedrig (am 2026-11-22 noch als mittel gemeldet) | `node_modules/monaco-editor/node_modules/dompurify` (3.4.15) | **in der App**: dieselbe Version steckte als eingebettete Kopie in `renderer.js`. Die Meldungen betreffen `IN_PLACE`, `SAFE_FOR_TEMPLATES` und den XHTML-Modus, die Monaco nicht benutzt; behoben wird trotzdem, wie entschieden. |
| monaco-editor 0.57.0 | niedrig | `node_modules/monaco-editor` | in der App; nur wegen seiner dompurify-Abhängigkeit |
| minimatch 7.0.0 bis 11.0.0 (GHSA-g3hv-75wg-m249, Rechenlast mit bösartigen Suchmustern) | mittel | `node_modules/minimatch` (10.2.6), `node_modules/@electron/universal/node_modules/minimatch` (9.0.9) | **nur Werkzeug für den Installer** (electron-builder) |
| @electron/universal, app-builder-lib, dmg-builder, electron-builder, electron-builder-squirrel-windows | mittel | – | nur Werkzeug für den Installer; nur wegen minimatch |

**Nachher:** 6 Meldungen (alle mittel), genau die minimatch-Kette aus electron-builder 26.18.0. dompurify und monaco-editor sind weg.

**minimatch nicht behoben:** Behoben ist die Lücke erst in minimatch 11.0.1. `app-builder-lib` verlangt `^10.2.5`, `@electron/universal` 2.0.3 (fest verlangt) `^9.0.3`; auch electron-builder 26.18.1 und die Vorabversion 27.0.0-alpha.15 verlangen noch minimatch 10. Ein `overrides` auf minimatch 11 wäre für beide ein Sprung über eine Hauptversion, `npm audit fix --force` würde electron-builder auf 25.1.0 zurückstufen; beides sind Breaking Changes. Die Suchmuster stammen aus der eigenen `package.json`. Steht jetzt unter „Zu entscheiden“ in `docs/offene-punkte.md`, mit dem Vorschlag, auf ein electron-builder mit minimatch 11 zu warten.

### Geänderte Dateien

- `build.mjs`: Plugin beim Bündeln der Oberfläche, `metafile` für die drei Bündel der Oberfläche, Prüfung nach dem Bauen.
- `scripts/monacoDompurify.mjs` (neu) mit `scripts/monacoDompurify.d.mts`: Plugin, Version des eigenen Pakets, Prüfung.
- `package.json`, `package-lock.json`: dompurify `^3.5.0`, `overrides`, Monacos Kopie entfernt.
- `test/main/monacoDompurify.test.ts` (neu), `test/ui/typescript.test.ts` (neuer Test).
- `README.md` (Abschnitt „Entwicklung“), `docs/specs/codium-v1.md` („Auslieferung und Abhängigkeiten“), `docs/offene-punkte.md` (Punkt „dompurify“ gestrichen, Punkt „minimatch in electron-builder“ neu).

### Tests

- **Schnell, `test/main/monacoDompurify.test.ts`:**
  - Codium hat dompurify mindestens 3.4.17.
  - Das Plugin am echten Monaco: `domSanitize.js` wird wie in `build.mjs` (verkleinert, für den Browser) gebündelt. Mit Plugin kommt DOMPurify aus `node_modules/dompurify/`, Monacos Kopie ist nicht unter den Eingaben, die einzige Kopfzeile nennt die Version von Codium, und die Prüfung findet nichts. **Gegenprobe ohne Plugin:** Monacos Kopie ist im Bündel, und die Prüfung meldet sie über ihre Quelle. Bringt ein Update von Monaco die Kopie unter anderem Pfad oder anders importiert mit, wird dieser Test rot.
  - Seit dem Review: Abbruch bei einer neueren eingebetteten Kopie (nachgebautes Monaco im Temp-Ordner), der Versionsvergleich und die Vorprüfung der eingebetteten Kopie als reine Funktionen, die Prüfung nach dem Bauen über die Metadatei.
  - Die Prüfung selbst: fremde ältere und neuere Version (auch Vorabversion), fehlende Pflicht-Kopfzeile, Kopie ohne Kopfzeile über ihre Quelle (auch mit Pfaden in Windows-Schreibweise), eigene Dateien mit „dompurify“ im Namen, eine Datei ohne DOMPurify ohne Pflicht.
- **UI, `test/ui/typescript.test.ts`, „zeigt beim Überfahren die Dokumentation formatiert; Monaco entfernt gefährliches HTML und fremde Links daraus“:** Eine Funktion mit JSDoc, darin `**fett**`, `` `Code` ``, ein `<img src=… onerror=…>`, ein Web-Link, ein `javascript:`-Link und ein Link `foo://bar`. Die Maus fährt über den Aufruf, der Hover kommt vom mitgelieferten nativen TypeScript-Server. Geprüft wird im Hover:
  - `strong` und `code` erscheinen, der Web-Link bleibt ein Link (`data-href`);
  - der `javascript:`-Link und `foo://bar` sind nur noch Text, kein Attribut enthält `javascript:` oder `foo:`;
  - kein Bild, kein Ereignis-Attribut, und das `onerror` lief nicht.

  Den `javascript:`-Link entfernt DOMPurify selbst (sein `href` fällt weg), und Monaco verwirft danach in `rewriteRenderedLinks` (`markdownRenderer.js`, um Zeile 377) jeden Link ohne `href` oder mit `javascript:` bzw. `data:` ohnehin; dieser Fall hinge also nicht an DOMPurify allein. Dass Monacos Hook an der umgelenkten Instanz greift, zeigt erst `foo://bar`: DOMPurify lässt es mit Monacos Einstellung `ALLOW_UNKNOWN_PROTOCOLS` durch, entfernt wird es von Monacos Hook `afterSanitizeAttributes`. **Gegenprobe:** Mit einer Instanz, deren `addHook` nichts tut, wurde der Test rot (der Link „Open“ blieb mit `data-href="foo://bar"`).

  Grenze: Codium gibt Hover-Texte und die Dokumentation zu Vorschlägen mit `supportHtml: false` weiter. Dann lässt Monaco rohes HTML wie das `<img onerror>` schon beim Umwandeln des Markdowns weg, vor DOMPurify. Rohes HTML bis zu DOMPurify lässt sich in der App ohne eigene Testschalter im Produktionscode nicht herbeiführen; DOMPurify prüft hier das HTML, das aus dem Markdown entsteht (Tags, Attribute, Links).
- **Bestehende Tests:** Einen UI-Test für Hover-Texte gab es bisher nicht; ihren Inhalt prüft nur der langsame Lauf über den Kern (`language.hover`), ohne Monaco. Vorschläge prüft `test/ui/typescriptNavigation.test.ts` („… zeigt mit Ctrl + Leertaste Vorschläge“), die Markdown-Vorschau samt `<script>`, `<img onerror>` und Mermaid `test/ui/markdown.test.ts`. Beide einzeln grün nach der Umstellung, dazu im vollen Lauf.

### Testläufe vor dem Review (2026-11-30, allein im Checkout; durch die Läufe im Abschnitt „Review“ ersetzt)

- `npm run typecheck`: grün.
- `npm test`: grün, 63 Dateien, 585 Tests (48,6 s). Vorher waren vier volle Läufe auf dem Branch rot, jeweils nur in „bewertet 100 000 Pfade schnell genug für jeden Tastendruck“ (`test/main/search.test.ts`, Zeitlimit 30 s, unter Last 31 bis 40 s; allein 7,9 s und grün), einmal zusätzlich mit EPERM beim Löschen eines Temp-Ordners in `test/main/languageServerLog.test.ts` (einzeln grün). Auf dem Rechner liefen nebenher andere Programme mit hoher Last. Ein Lauf auf `main` und einer auf dem Branch ohne den neuen Test waren grün, danach auch der volle Lauf mit ihm; das Bündeln im neuen Test braucht etwa 0,1 s. Kein Zusammenhang mit diesem Ticket.
- `npm run test:ui`: grün, 30 Dateien, 111 Tests (392 s), keine Meldung der Schlussprüfung. Kein Standby im Lauf: Die letzten Ereignisse Kernel-Power 506/507 vor und nach dem Lauf stammen von 08:39, der Lauf ging von 10:20 bis 10:27. Das Bauen davor lief mit der Prüfung; `renderer.js` und `mermaid.js` enthalten nur `@license DOMPurify 3.5.0`, der Editor-Worker keine Kopie.
- Einzeln vorher: `test/ui/typescript.test.ts` (2 Tests), `test/ui/markdown.test.ts` und `test/ui/typescriptNavigation.test.ts` (zusammen 5 Tests) grün.

### Prüfliste „Abnahme von Hand“

Wie oben unter „Abnahme von Hand“, etwas genauer: In einer TypeScript-Datei mit der Maus über einen Aufruf fahren, dessen Dokumentation Markdown enthält (etwa **fett** oder `Code`); sie erscheint formatiert wie bisher, Web-Links darin lassen sich anklicken.

## Review

Ein zweiter Agent hat den Branch gegen Ticket, Spezifikation und Spielregeln geprüft: keine Fehler, ein Punkt sollte behoben werden, dazu Kleinigkeiten. Eingearbeitet ist alles, verworfen nichts.

- **Stilles Herabstufen** (sollte behoben werden): Brächte ein späteres Monaco eine neuere eingebettete Kopie mit als Codium (etwa 3.6.x gegen 3.5.0), hätte das Plugin trotzdem auf die ältere Version von Codium umgelenkt; weder die Prüfung im Build noch die Tests noch `npm audit` hätten angeschlagen. Behoben wie vorgeschlagen: Vor dem Umlenken eines relativen Imports liest das Plugin die Kopfzeile der eingebetteten Datei (`embeddedDompurifyProblem`). Ist sie neuer als die Version von Codium, bricht esbuild ab mit „Monaco bringt DOMPurify X mit, Codium hat Y: das Paket dompurify auf mindestens X heben …“ samt Pfad der Datei. Ohne erkennbare Kopfzeile bricht es ebenfalls ab, weil sich dann nicht prüfen lässt, ob die Umlenkung herabstuft. Gleich alt oder älter: umlenken wie bisher. Den Vergleich macht `compareVersions` nach SemVer, mit Vorabversionen (3.6.0-rc.1 liegt vor 3.6.0). Tests: der Vergleich und die Vorprüfung als reine Funktionen, dazu ein nachgebautes Monaco im Temp-Ordner mit einer Kopie eine Nebenversion über der von Codium, an dem das Bauen mit dieser Meldung abbricht. **Gegenprobe:** Mit ausgeschaltetem Abbruch lief das Bauen durch, der Test war rot.
- **`DOMPurify()` statt `DOMPurify(window)`:** wie Monacos eigene Kopie. Ohne Argument nimmt DOMPurify das globale `window` und gibt in einem Bündel ohne `window` keinen ReferenceError.
- **Gegenprobe im Test an derselben Version:** Die Gegenprobe ohne Plugin verlangte eine Kopfzeile mit anderer Version als die von Codium und wäre rot geworden, wenn Monaco einmal dieselbe Version einbettet. Sie prüft jetzt nur noch, dass Monacos Kopie unter den Eingaben ist und die Prüfung sie über ihre Quelle meldet.
- **Bündel nur über ihre Lage zugeordnet:** `build.mjs` holte die Ergebnisse über ihre Stelle in `Promise.all` und nannte die Dateinamen ein zweites Mal. Jetzt hat jedes Bündel einen Namen (`main`, `preload`, `renderer`, `mermaid`, `worker`), und die Prüfung nimmt die JavaScript-Dateien und ihre Eingaben aus `metafile.outputs`; findet sie keine, meldet sie das. Test mit nachgebauter Metadatei (eine CSS-Datei daneben wird nicht geprüft).
- **„dompurify“ in jedem Pfad:** Die Prüfung der Quellen hätte auch bei einer eigenen Datei wie `src/renderer/markdown/dompurifyConfig.ts` abgebrochen. Sie sieht jetzt nur Pfade unter `node_modules` an. Die Kopfzeile erkennt auch Vorabversionen (`3.6.0-rc.1`). Beides im Test.
- **`javascript:`-Links im Ticket genauer:** Sie entfernt Monaco nach DOMPurify ohnehin selbst (`rewriteRenderedLinks`); dass Monacos Hook an der umgelenkten Instanz greift, deckt der Fall `foo://bar` ab. Unter „Tests“ ergänzt.

Nicht eingearbeitet: nichts. Nicht gemacht wurde, wie vorgegeben, ein `npm ci` in einer sauberen Kopie (Tausende Dateien).

**Testläufe nach dem Review** (2026-11-30, nacheinander und allein im Checkout). typecheck und `npm test` liefen im Vordergrund; der UI-Lauf schrieb in eine Log-Datei, auf sein Ende wurde aktiv gewartet.

| Lauf | Ergebnis | Dauer |
|---|---|---|
| `npm run typecheck` | grün | wenige Sekunden |
| `npm test` | 589 von 589 grün (63 Dateien) | 40 s |
| `npm run test:ui`, erster Lauf (10:47 bis 10:58) | 110 von 111: rot „schiebt mit Ctrl + Shift + K bei Fokus im Editor einen neuen Branch …“ (`remote.test.ts`), der Doppelklick auf `a.txt` hing 30 s bei „performing dblclick action“ | 628 s |
| `test/ui/remote.test.ts` einzeln, dreimal | einmal rot (ein anderer Test der Datei, „zeigt bei einem abgelehnten Push den Hinweis …“, Zeitlimit 90 s ohne einzelnen Schritt), zweimal 3 von 3 grün | je etwa 100 s |
| `npm run test:ui`, zweiter Lauf (11:04 bis 11:12) | 111 von 111 grün (30 Dateien) | 459 s |

Kein Standby in den UI-Läufen: Vor beiden Läufen war das letzte Ereignis Kernel-Power 506/507 von 08:39; nach dem zweiten Lauf kam ein 506 um 11:12:11, nach seinem Ende (11:12:05). Keine Meldung der Schlussprüfung, danach keine `codium-*`-Ordner im Temp-Ordner. Das Bild des roten Tests ist das unter „Wackelige Tests“ in `docs/offene-punkte.md` beschriebene (ein Doppelklick kommt in der App nicht an); `remote.test.ts` berührt weder Monacos Markdown noch DOMPurify, und die Änderungen aus dem Review ändern zur Laufzeit nichts (`DOMPurify()` und `DOMPurify(window)` ergeben im Fenster dieselbe Instanz).

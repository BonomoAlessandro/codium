# 35 – Symbole für JSON-, JavaScript-, JSX- und Markdown-Dateien wie in IntelliJ

Status: `erledigt` (2026-12-04) · Typ: HITL
Blockiert durch: –
User Stories: ergänzt „Dateibaum“ und „Oberfläche und Werkzeugfenster“ (Stil des neuen IntelliJ)
Spezifikation: „Oberfläche“ (Design), Dateibaum

Dieses Ticket kam nach Ticket 32 dazu, auf Wunsch des Nutzers. Seit Ticket 32 zeigen Java-Dateien im Projektbaum ein Symbol je Art. Der Nutzer will nun, dass auch `.json`-, `.jsx`- und `.js`-Dateien so dargestellt werden wie in IntelliJ. Wichtig ist ihm ausserdem, dass `.md`-Dateien gleich behandelt werden.

Typ HITL, weil es um Symbole geht. Der Agent legt zuerst Bilder vor, der Nutzer gibt frei oder gibt Rückmeldung, erst dann wird eingebaut.

## Heutiger Stand

- **Symbole im Baum:** Im Dateibaum (`src/renderer/project/ProjectView.tsx`) tragen Java-Dateien seit Ticket 32 das Symbol ihrer Art (`JavaKindIcon`, `FileTypeIcon` in `src/renderer/project/`, Farben `--java-*` in `tokens.css`). Alle übrigen Dateien tragen dasselbe allgemeine Symbol (`FileIcon` aus `src/renderer/icons.tsx`).
- **Weitere Orte:** Dieselben Symbole erscheinen in den Datei-Tabs, in „Recent Files“ (Ctrl + E) und in „Go to File“. So hat es der Nutzer bei Ticket 32 entschieden.
- **In IntelliJ** haben JSON, JavaScript, JSX (React) und Markdown je ein eigenes, farbiges Symbol. Die Namen erscheinen dort mit Endung, anders als bei Java-Klassen.

## Was gebaut wird

- **Eigene Symbole** im Stil des neuen IntelliJ „Dark“ für:
  - `.json`;
  - `.js`, auch `.mjs` und `.cjs`;
  - `.jsx`;
  - `.md`, auch `.markdown`.
- **Herkunft der Symbole:**
  - Gestalt und Farben lehnen sich an IntelliJ an; der Agent sieht dort nach und nennt die Quelle im Ticket.
  - Die Symbole sind selbst gezeichnet. Werte übernehmen ist in Ordnung, Dateien aus IntelliJ nicht.
- **Ablage:**
  - Die Farben stehen als Design-Variablen in `tokens.css`.
  - Die Symbole liegen bei den übrigen, in derselben Grösse wie heute, 16 px im Baum.
- **Endung bleibt:** Der Name zeigt weiter die Endung, etwa `package.json`, `App.jsx` oder `README.md`, wie in IntelliJ.
- **Erkennung:**
  - Das Symbol folgt der Endung, ohne Rücksicht auf Gross- und Kleinschreibung.
  - Den Inhalt der Datei liest Codium dafür nicht, anders als bei Java.
- **Wo:**
  - überall dort, wo seit Ticket 32 die Java-Symbole stehen: Dateibaum, Datei-Tabs, „Recent Files“ und „Go to File“;
  - der Nutzer kann auf den Bildern anders entscheiden.
- **Git-Farben:** Wie bei Ticket 32 färben sie nur den Namen; das Symbol behält seine Farbe.
- **Weitere Dateitypen (Frage an den Nutzer):**
  - Der Agent darf auf der Bilderseite vorschlagen, gleich weitere häufige Typen mitzunehmen, etwa `.ts`, `.tsx`, `.css`, `.html`, `.xml`, `pom.xml`, `.properties`, `.yml`/`.yaml` und `.gitignore`.
  - Dazu zeigt er Entwürfe der Symbole. Der Nutzer entscheidet, was in dieses Ticket kommt.
- **Bilder (HITL):**
  - Aufnahmen aus dem verborgenen Testfenster, über Playwright im Testmodus, nie vom Desktop.
  - Ablage nach der Spielregel zu Bildern: Seite `entwuerfe/35-dateisymbole/index.html`, nicht versioniert, nach Abschluss gelöscht.
  - Zu sehen ist ein Baum mit je einer Datei jedes Typs, dazu Java-Dateien und gewöhnliche Dateien, heute und neu. Ebenso Tabs, „Recent Files“ und „Go to File“.
  - Dazu jedes Symbol einzeln vergrössert, und nach Möglichkeit ein Bildschirmfoto aus IntelliJ, das der Nutzer liefern kann.
  - Der Nutzer entscheidet anhand der Bilder:
    - die Symbole;
    - die Orte;
    - ob weitere Dateitypen dazukommen.

  Die Entscheidung kommt ins Ticket, in Worten.
- **Spezifikation:** In den Abschnitten „Oberfläche“ (Design) und Dateibaum nachführen.

## Ausserhalb des Umfangs

- Besondere Ordner (Quellordner, Testordner, Ressourcen) und kompakte Pakete im Baum.
- Weitere Dateitypen, soweit der Nutzer sie auf den Bildern nicht ausdrücklich dazunimmt.

## Akzeptanzkriterien

- [x] Die Bilder (heute, neu, nach Möglichkeit IntelliJ) wurden dem Nutzer vorgelegt, und seine Entscheidung steht im Ticket.
- [x] Ein Einheitstest prüft die Zuordnung von Endung zu Symbol:
  - `.json`, `.js`, `.mjs`, `.cjs`, `.jsx`, `.md`, `.markdown` und die freigegebenen weiteren Typen;
  - Gross- und Kleinschreibung, etwa `README.MD`;
  - Dateien ohne Endung;
  - Java bleibt bei den Symbolen aus Ticket 32.
- [x] Ein Playwright-Test im Testmodus prüft im Baum je eine `.json`-, `.js`-, `.jsx`- und `.md`-Datei mit ihrem Symbol und vollem Namen samt Endung.
- [x] Je ein Test für Tabs, „Recent Files“ und „Go to File“, soweit freigegeben.
- [x] Die Farben der Symbole stehen als Design-Variablen in `tokens.css`.
- [x] `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] In einem echten Projekt sehen JSON-, JavaScript-, JSX- und Markdown-Dateien im Baum aus wie in IntelliJ.
- [ ] Die Symbole sind bei 100 % und 150 % klar, auch auf der ausgewählten Zeile, und passen in Tabs, „Recent Files“ und „Go to File“.

## Befund zu IntelliJ (Agent, 2026-12-04)

Gelesen in den öffentlichen Quellen von JetBrains (intellij-community auf GitHub, Zweig `master`, Commit `3c48c335`, am 2026-12-04). Übernommen werden nur Gestalt und Farbwerte, keine Dateien.

- **Symbole der Dateitypen im neuen Design „Dark“:** `platform/icons/src/expui/fileTypes/*_dark.svg`, alle 16 px.
  - JSON `json_dark.svg`: geschweifte Klammern, `#B589EC`.
  - JavaScript `javaScript_dark.svg`: Feld 12 × 12 mit Radius 2 in `#F2C55C`, „JS“ in `#1E1F22`.
  - TypeScript `typeScript_dark.svg`: dasselbe Feld in `#548AF7`, „TS“ in Weiss.
  - Markdown `markdown_dark.svg`: „M“ und Pfeil nach unten, `#548AF7`.
  - CSS `css.svg` (ohne eigene dunkle Fassung): Feld in `#663399` mit eckiger Ecke oben links, „CSS“ in Weiss.
  - HTML `html_dark.svg`: „< >“, `#57965C`. XML `xml_dark.svg`: „</>“, `#C77D55`.
  - Properties `properties_dark.svg`: Zahnrad, `#CED0D6`.
  - YAML `yaml_dark.svg`: Blatt mit Rand `#DB5C5C` auf `#402929`, „Y“ in `#CED0D6`.
- **`.gitignore`:** `IgnoreLanguage.getIcon` (`platform/vcs-impl/…/ignore/lang/IgnoreLanguage.java`) liefert `AllIcons.Vcs.Ignore_file`. Im neuen Design ist das `expui/fileTypes/ignored_dark.svg`, ein durchgestrichener Kreis, `#CED0D6` auf `#43454A` (Zuordnung in `PlatformIconMappings.json`).
- **`pom.xml`:** `MavenIconProvider` (`plugins/maven/…/utils/MavenIconProvider.java`) zeigt für die Datei eines Maven-Projekts `RepositoryLibraryLogo`, im neuen Design das „m“ von Maven in `#548AF7` (`plugins/maven/…/images/expui/build/mavenProject_dark.svg`). IntelliJ tut das nur in einem als Maven eingelesenen Projekt; Codium kennt keine Maven-Projekte und richtet sich nur nach dem Namen.
- **JSX und TSX** stehen nicht im offenen Code; das JavaScript-Plugin ist nicht quelloffen. Gelesen auf der öffentlichen Symbolseite von JetBrains (intellij-icons.jetbrains.design, Satz `JavaScriptCoreIcons`, `icons/expui/fileTypes/jsx_dark.svg` und `tsx_dark.svg`): das Atom von React, JSX in `#D6AE58`, TSX in `#548AF7`.

## Entscheidung des Nutzers (2026-12-04)

Vorgelegt wurde die Seite `entwuerfe/35-dateisymbole/index.html`. Zu sehen waren die Symbole einzeln (vergrössert, in 16 px, auf der Auswahl, bei 100 % und 150 %, neben denen von IntelliJ) sowie Baum, Datei-Tabs, „Recent Files“ und „Go to File“, heute und neu. Ein Bildschirmfoto aus IntelliJ gab es nicht; zum Vergleich dienten die Original-Symbole aus den Quellen.

- **Symbole:** Beim ersten Entwurf waren die Buchstaben in JS, TS und CSS noch nicht ganz sauber. Sie sind neu gezeichnet: grösser, mit geraden Enden wie in einer Schrift, Stämme und Balken auf ganzen Pixeln. So hat der Nutzer sie freigegeben („nun sind sie sauber“).
- **Orte:** an allen vier Orten, also Dateibaum, Datei-Tabs, „Recent Files“ und „Go to File“.
- **Weitere Typen:** alle vorgeschlagenen kommen dazu: TypeScript (`.ts`, `.mts`, `.cts`), TSX, CSS, HTML (`.html`, `.htm`), XML, `pom.xml`, `.properties`, YAML (`.yml`, `.yaml`) und `.gitignore`.

## Umsetzung (Agent, 2026-12-04)

- **Zuordnung:** `fileTypeOf(name)` in `src/renderer/project/fileTypes.ts`, eine reine Funktion. Sie nimmt den letzten Teil eines Pfads (beide Trennzeichen) und schreibt ihn klein. Zuerst gelten ganze Namen (`pom.xml` geht `.xml` vor, `.gitignore`), dann die Endung nach dem letzten Punkt, auch wenn er am Anfang steht: `.md` allein ist Markdown, wie in IntelliJ (`FileUtilRt.getExtension`) und wie im Editor von Codium (seit dem Review). Nachgeschlagen wird in `Map`s, damit Namen wie `constructor` keinen Eintrag aus dem Prototyp von Object treffen; das fand der Einheitstest, mit einem Objekt wäre das Symbol dabei abgestürzt. Java gehört nicht dazu, dort bleibt Ticket 32.
- **Symbole:** `FileTypeSymbol` in `src/renderer/icons.tsx`, Klasse `file-type-icon` und `data-file-type`. Gezeichnet ist alles selbst, meist als Linien. Die Buchstaben in JS, TS und CSS sind Linien mit geraden Enden; in JS und TS liegen Stämme und Balken bei 100 % auf ganzen Pixeln, „CSS“ ist schmaler und mit Strich 1,1 etwas kräftiger, wie in IntelliJ. Die Farben kommen nur aus den Design-Variablen `--filetype-*` in `tokens.css`: Linie oder Fläche je Typ, dazu `-text` für Schrift auf einer Fläche und `-fill` für eine Fläche hinter einer Linie. Wie bei Java übernehmen die Symbole nicht die Textfarbe; eine Git-Farbe färbt so nur den Namen.
- **Orte:**
  - Im Baum zeichnet `ProjectView` für Dateien ausser Java `NonJavaFileIcon`, also das Symbol des Typs oder das allgemeine Dateisymbol. Der Name bleibt ganz.
  - In den Listen gilt `FileTypeIcon`: Datei-Tabs, „Recent Files“ und „Go to File“.
  - Andere Listen (Änderungsansicht, Trefferlisten in „Find“) behalten das allgemeine Symbol, wie bei Ticket 32. Ebenso Dokument-Tabs (etwa das README von Codium über „Open README“), Vergleichs- und Tabellen-Tabs sowie Klassen aus Bibliotheken (seit dem Review festgehalten).
- **Spezifikation nachgeführt:** User Story 25; „Oberfläche“, Design (Symbole weiterer Dateitypen); „Dateien, Dateiüberwachung und Suche“ (weitere Dateitypen im Baum).

### Tests

- **Einheitstests:** `test/renderer/fileTypes.test.ts`, 10 Tests.
  - Zuordnung aller Endungen und Namen.
  - Gross- und Kleinschreibung, Pfade mit beiden Trennzeichen und mit Punkt im Ordner.
  - Dateien ohne Endung oder mit anderer Endung; die Endung nach einem Punkt am Anfang (`.md`).
  - Namen aus dem Prototyp von Object.
  - Java bleibt bei Ticket 32.
  - Je Typ ein eigenes Symbol nur mit seinen Variablen; die Buchstaben mit geraden Enden auf ganzen Pixeln.
  - Die Werte in `tokens.css`, ohne weitere Variablen.
- **Oberfläche:** `test/ui/fileTypeSymbols.test.ts`, 4 Tests.
  - Baum: jeder Typ mit Symbol und vollem Namen samt Endung, das allgemeine Symbol für `LICENSE` und `notes.txt`, Java mit dem Symbol der Art. Die Farben der Symbole. Die Git-Farbe nur am Namen (geändert und nicht versioniert), auch auf der ausgewählten Zeile einer geänderten Datei.
  - Je ein Test für Datei-Tabs (mit der Git-Farbe am Titel), „Recent Files“ und „Go to File“.
- **Gegenproben** (eine Stelle zurückgebaut, der passende Test wird rot):
  - Baum mit dem allgemeinen Symbol: der Test zum Baum wird rot, die drei übrigen bleiben grün.
  - Listen mit dem allgemeinen Symbol: die drei Tests zu Tabs, „Recent Files“ und „Go to File“ werden rot.
  - Nachschlagen in einem Objekt statt einer `Map`: der Einheitstest zum Prototyp wird rot.


### Testläufe (2026-12-04, nacheinander, allein auf dem Rechner)

- `npm run typecheck`: sauber, vor und nach dem Review.
- `npm run test:ui` vor dem Review (ab 13:27): 33 Dateien, 118 Tests grün, 522 s.
- `npm test` nach dem Review (ab 13:36): 66 Dateien, 611 Tests grün.
- `npm run test:ui` nach dem Review (ab 13:38): 33 Dateien, 118 Tests grün, 469 s. Keine Meldung der Schlussprüfung.
- **Bilder:** Die Aufnahmen lagen unversioniert unter `entwuerfe/35-dateisymbole/`: Symbole einzeln, Schrift vergrössert, Baum, Tabs, „Recent Files“ und „Go to File“, heute und neu. Der Nutzer hat sie nach der Überarbeitung der Schrift freigegeben. Nach dem Abschluss wurde der Ordner gelöscht, ebenso die Aufnahme- und Vergleichsskripte.

## Review

Ein zweiter Agent hat den Branch gegen Ticket, Entscheidung des Nutzers, Spezifikation, Spielregeln und die Vorlage aus Ticket 32 geprüft. Befunde zum Beheben gab es keine. Eingearbeitet sind:

- **Tests ohne Wackeln:**
  - „Recent Files“ prüfte die Liste sofort nach dem Öffnen; sie kommt aber erst danach vom Kern. Jetzt wartet der Test auf den ersten Eintrag.
  - Der Baum-Test wartet auf eine Zeile in jedem Ordner, weil die Ordner nebeneinander gelesen werden.
- **`.md` allein ist Markdown:** Vorher galt ein Punkt nur am Anfang nicht als Endung. IntelliJ nimmt die Endung nach dem letzten Punkt, und der Editor von Codium färbt `.md` als Markdown und bietet die Vorschau. Jetzt gilt dasselbe für das Symbol. Ein Einheitstest kam dazu; `.env` und `.eslintrc` bleiben ohne Typ.
- **Aussage zum Pixelraster:** Kommentar, Spezifikation und Ticket sagten, auch „CSS“ liege auf ganzen Pixeln. Das stimmt nur für JS und TS; „CSS“ ist mit Strich 1,1 schmaler gezeichnet, wie freigegeben. Die Aussage ist nachgeführt, die Zeichnung bleibt.
- **Git-Farbe auf der Auswahl:** Der Test wählte `package.json`, eine Datei ohne Git-Zustand. Jetzt wählt er die geänderte `app.js` und prüft auf der Auswahl beide: Name blau, Symbol gelb.
- **Namen und Kommentare:** `PlainFileIcon` heisst `NonJavaFileIcon`, weil es auch Symbole von Typen zeichnet. Die Köpfe von `FileTypeIcon.tsx` und `ProjectView.tsx` sind nachgeführt.
- **Grenzen** in `offene-punkte.md` unter „Bekannte Grenzen“:
  - `pom.xml` trägt überall das „m“ von Maven, IntelliJ nur in einem eingelesenen Maven-Projekt.
  - `package.json` trägt die Klammern von JSON, IntelliJ Ultimate das Symbol von npm. Das ist ein möglicher Folgepunkt; das Symbol steht in der Symbolliste von JetBrains, im Satz `JavaScriptLanguageIcons`.
- **Ausnahmen festgehalten:** Dokument-, Vergleichs- und Tabellen-Tabs behalten das allgemeine Symbol, wie bei Ticket 32. Das steht jetzt im Ticket und in der Spezifikation.
- **Farbwerte** bei Markdown, TypeScript und `pom.xml` in der Spezifikation ergänzt.

Zur Kenntnis, ohne Änderung:
- Das CSS-Feld (`#663399`) hebt sich von der fokussierten Auswahl kaum ab.
- Die Fläche des `.gitignore`-Symbols hat dieselbe Farbe wie die nicht fokussierte Auswahl.

Beides ist wie in IntelliJ, und der Nutzer hat es auf der Auswahl gesehen und freigegeben. Die Prüfliste der Abnahme nennt die Auswahl ausdrücklich.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Aufnahmen nur vom verborgenen Testfenster über Playwright, nie vom Desktop.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage.
- **Ticket 34:** Es ändert die Scrollbalken in der ganzen App, also auch im Dateibaum. Werden beide nacheinander umgesetzt, baut das spätere auf dem früheren auf.

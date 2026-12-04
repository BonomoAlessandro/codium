# 34 – Scrollbalken in der ganzen App wie im Code-Bereich, 9 px breit

Status: `erledigt` (2026-12-04) · Typ: AFK
Blockiert durch: –
User Stories: keine eigene; ergänzt 24 (dunkel im Stil des neuen IntelliJ)
Spezifikation: „Oberfläche“ (Design, Scrollbalken), Code-Farben (`src/renderer/editor/theme.ts`)

Dieses Ticket kam nach Ticket 32 dazu, auf Wunsch des Nutzers. Ticket 28 hat die Scrollbalken der Monaco-Editoren an IntelliJ angeglichen. Die übrigen Scrollbalken waren ausserhalb des Umfangs. Der Nutzer sagt nun: Der Scrollbalken im Projektbaum ist zu breit, und seine Farbe passt nicht. Auch der im Code-Bereich ist noch nicht ganz gut.

Er wünscht sich für beide dasselbe:
- die Farbe wie im Code-Bereich;
- die Breite der Kapsel, die der Code-Bereich beim Darüberfahren hat (9 px).

## Entscheidungen des Nutzers (2026-11-26)

Auf drei Rückfragen hat der Nutzer so geantwortet:

1. **Umfang:** alle Scrollbalken der App, nicht nur der Projektbaum („Alle Scrollbalken“).
2. **Breite:** Die Kapsel ist immer 9 px breit, in Ruhe wie beim Darüberfahren, auch im Code-Bereich („Immer 9 px“). Beim Darüberfahren wird sie nur heller, nicht breiter.
3. **Ausblenden:** Ausserhalb des Code-Bereichs bleiben die Scrollbalken sichtbar, solange es etwas zu scrollen gibt („Immer sichtbar“). Der Code-Bereich blendet die Kapsel weiter aus wie seit Ticket 28.

## Heutiger Stand

- **Code-Bereich und alle Monaco-Editoren** (Ticket 28, `EDITOR_SCROLLBAR` in `theme.ts`):
  - Rand 16 px: Greiffläche 10 px, 1 px Abstand, Streifen 5 px.
  - Kapsel 6 px in Ruhe, 9 px beim Darüberfahren und Ziehen; waagrecht 12 px.
  - Farben `#a6a6a647` in Ruhe, `#a6a6a659` beim Darüberfahren, `#a6a6a66b` beim Ziehen.
  - Die Kapsel blendet aus, wenn nicht gescrollt wird.
- **Alles ausserhalb von Monaco** hat den Standard-Scrollbalken von Chromium im dunklen Schema: 15 px breit, mit sichtbarer Spur, eckig und in Chromiums Grau. Laut Bericht zu Ticket 28 betrifft das:
  - den Dateibaum;
  - die Werkzeugfenster: Änderungsansicht, „Find“, Git-Log mit Graph und Dateiliste, Git-Konsole, Datenbank-Baum und Tabellen;
  - die Markdown-Vorschau;
  - die Suchfenster: „Go to File“, „Find in Files“, „Recent Files“, zweimal Shift;
  - das Branch-Dropdown, Menüs, Dialoge und Meldungen.
- **Sonderfälle:**
  - Das Terminal zeigt den Scrollbalken von xterm.js 6. Er ist gebaut wie der von VS Code: eckig, rund 14 px breit.
  - Die Datei-Tabs scrollen ohne sichtbaren Balken; die Terminal-Tabs nutzen `scrollbar-width: thin`.
  - Die Vorschlags- und Hover-Listen in Monaco haben eckige Schieber, aber schon die neuen Farben.

## Was gebaut wird

- **Ein Aussehen für alle Scrollbalken** der App, wie der Code-Bereich:
  - Kapsel, also ganz gerundet;
  - keine sichtbare Spur, kein Schatten;
  - Farben wie im Code-Bereich: in Ruhe, beim Darüberfahren und beim Ziehen.
- **Breite:** Die Kapsel ist überall 9 px breit, waagrecht 9 px hoch, in Ruhe wie beim Darüberfahren.
  - **Greiffläche:** Sie ist mindestens so gross wie die Kapsel und lässt sich gut treffen und ziehen.
  - **Rand des Code-Bereichs:** Bei 9 px in einer Greiffläche von 10 px liegen die Kanten auf halben Pixeln, wie das Review von Ticket 28 bemerkt hat. Der Agent darf die Greiffläche anpassen, etwa auf 11 px mit 1 px Rand je Seite. Er begründet das im Ticket. Der Streifen von 5 px für die Markierungen bleibt.
- **Verhalten:**
  - Im Code-Bereich und in den übrigen Monaco-Editoren blendet die Kapsel weiter aus, wenn nicht gescrollt wird. Nur die Breite ändert sich.
  - Überall sonst bleibt der Schieber sichtbar, solange es etwas zu scrollen gibt. Beim Darüberfahren wird er heller, beim Ziehen noch heller.
- **Wo:**
  - überall, wo die App scrollt: alle Orte aus „Heutiger Stand“;
  - das Terminal (xterm.js) und die Listen in Monacos Vorschlags- und Hover-Fenstern;
  - die Datei-Tabs dürfen ohne sichtbaren Balken bleiben. Bekommen die Terminal-Tabs einen sichtbaren Balken, gilt dort dasselbe Aussehen.
- **Eine Stelle für die Werte:**
  - Farben und Masse stehen an einer Stelle, die Monaco und CSS gemeinsam nutzen, etwa `EDITOR_SCROLLBAR` in `theme.ts` und Design-Variablen `--scrollbar-*` in `tokens.css`, die daraus gesetzt werden oder umgekehrt.
  - Die Regel für die Scrollbalken ausserhalb von Monaco steht einmal zentral in `app.css` und nicht je Liste.
- **Platz:** Die schmaleren Scrollbalken geben in den Listen Platz frei. Nichts darf dadurch springen oder abgeschnitten werden, etwa rechtsbündige Inhalte, Spalten der Datenbank-Tabellen oder der Graph im Git-Log.
- **Bilder zur Kontrolle:**
  - Der Agent nimmt Bilder des eingebauten Stands aus dem verborgenen Testfenster auf, nach der Spielregel zu Bildern: Seite `entwuerfe/34-scrollbalken/index.html`, nicht versioniert.
  - Zu sehen sind Code-Bereich, Projektbaum, ein Werkzeugfenster, Terminal und ein Suchfenster, jeweils in Ruhe und beim Darüberfahren.
  - Der Koordinator zeigt sie dem Nutzer vor dem Merge. Eine Freigabe ist nicht nötig; Rückmeldungen werden eingearbeitet.
- **Spezifikation:** Die Zeile zu den Scrollbalken unter „Oberfläche“, Design, nachführen. Die Abweichung von Ticket 28 (Kapsel in Ruhe 6 → 9 px) kommt mit Verweis auf dieses Ticket in Ticket 28 und in die Spezifikation.

## Ausserhalb des Umfangs

- Native Fenster von Windows, etwa die Ordnerauswahl, sowie Installer und Deinstallierer.
- Ein Schalter in den Einstellungen für die Breite oder das Ausblenden.

## Akzeptanzkriterien

- [x] **Projektbaum:** Ein Playwright-Test im Testmodus prüft den Projektbaum mit so vielen Einträgen, dass er scrollt:
  - die Kapsel ist 9 px breit;
  - der Radius ist mindestens die halbe Breite;
  - keine sichtbare Spur;
  - die Farben in Ruhe und beim Darüberfahren;
  - der Schieber ist ohne Scrollen sichtbar;
  - Ziehen scrollt den Baum.
- [x] **Code-Bereich:** Ein Playwright-Test prüft, dass die Kapsel in Ruhe (während des Scrollens) und beim Darüberfahren 9 px breit ist. Die bestehenden Tests aus Ticket 28 sind angepasst; Ausblenden, Streifen und Markierungen funktionieren weiter.
- [x] **Weitere Orte:** Je eine Prüfung der Breite und der Farbe in Ruhe:
  - im Terminal;
  - im Git-Log oder in der Änderungsansicht;
  - in der Markdown-Vorschau;
  - in einem Suchfenster („Go to File“ oder „Find in Files“).
- [x] **Eine Stelle für die Werte:** Ein Einheitstest prüft, dass die Werte nur an der zentralen Stelle stehen, also keine festen Farben oder Breiten für Scrollbalken anderswo in `app.css`.
- [x] **Bilder:** Die Bilder des eingebauten Stands wurden dem Nutzer gezeigt; Rückmeldungen sind eingearbeitet oder als neue Tickets erfasst. (2026-12-04: „es sieht nun gut aus“; keine Änderungen.)
- [x] **Läufe:** `npm run typecheck`, `npm test` und `npm run test:ui` sind grün.

## Abnahme von Hand

- [ ] Die Scrollbalken im Projektbaum, in den Werkzeugfenstern, im Terminal, in den Suchfenstern und in der Markdown-Vorschau sehen aus wie im Code-Bereich: gleiche Farbe, 9 px breit, rund, ohne Spur.
- [ ] Im Code-Bereich ist die Kapsel auch in Ruhe 9 px breit und blendet weiter aus. Ausserhalb bleibt sie sichtbar.
- [ ] Die Kapsel lässt sich überall gut greifen; nichts ist abgeschnitten oder verrutscht.
- [ ] Bei 150 % Skalierung sind die Kapseln scharf.

## Hinweise

- **Spielregeln:**
  - Die App nur über die Testläufe bzw. `launchCodium` starten, nie direkt.
  - Aufnahmen nur vom verborgenen Testfenster über Playwright, nie vom Desktop.
  - Keine echten Eingaben an den Desktop.
  - Keine Messungen oder Proben mit Tausenden Dateien auf der Platte ohne Rückfrage. Für einen scrollenden Baum genügen einige Dutzend Einträge.
- **Chromium-Scrollbalken:** In Chromium lässt sich die Kapsel mit `::-webkit-scrollbar`, `::-webkit-scrollbar-thumb` (Radius, transparenter Rand bzw. `background-clip`) und `::-webkit-scrollbar-track` gestalten. Setzt man `scrollbar-width` oder `scrollbar-color` am selben Element, ignoriert Chromium die `::-webkit-scrollbar`-Regeln. Der Agent klärt, was in Electron 45 trägt.
- **Terminal:** xterm.js 6 zeichnet seinen Scrollbalken selbst, ähnlich wie Monaco. Er lässt sich über CSS an seinem Schieber bzw. über die Optionen von xterm gestalten.
- **Ticket 33** ändert das Branch-Dropdown. Werden beide nacheinander umgesetzt, baut das spätere auf dem früheren auf.

## Umsetzung (Agent, 2026-12-04)

- **Werte an einer Stelle:** `SCROLLBAR` in `src/renderer/editor/theme.ts` (bisher `EDITOR_SCROLLBAR`, jetzt für die ganze App): Kapsel 9 px, Greiffläche 11 px, Abstand der Kapsel zu den Enden 2 px, Streifen der Editoren 5 px, Zeiten (800 ms sichtbar nach dem Scrollen, 100 ms ein, 300 ms aus) und die drei Farben, unverändert aus Ticket 28. Die Breite fürs Darüberfahren (`thumbHover`) und die Zeit fürs Breiterwerden entfallen.
  - Daraus kommen die CSS-Variablen `--scrollbar-*` (`scrollbarCssVariables`). `main.tsx` setzt sie beim Start jedes Fensters auf `:root`, weil sie für alle Scrollbalken gelten (bisher setzte `monaco.ts` die `--editor-scrollbar-*`).
  - Monaco bekommt die Farben weiter als `scrollbarSlider.*` und die Masse als Optionen (`editorScrollbarOptions`). Das Terminal bekommt die Breite als Option (`terminalScrollbarOptions`), siehe unten.
  - `tokens.css` verweist darauf.
- **Greiffläche 11 px statt 10 px:** Die Kapsel von 9 px liegt mit 1 px Rand je Seite auf ganzen Pixeln. In einer Greiffläche von 10 px lägen ihre Kanten auf halben Pixeln, wie das Review von Ticket 28 bemerkt hat.
  - Im Rand der Editoren entfällt dafür der Abstand von 1 px zwischen Greiffläche und Streifen; der Rand der Greiffläche trennt jetzt Kapsel und Streifen. So bleibt der Rand 16 px breit, und die Textfläche der Editoren behält ihre Breite.
  - Der waagrechte Balken der Editoren ist 11 px statt 12 px hoch, aus demselben Grund (9 px in 12 px gäbe halbe Pixel).
- **Ein Abschnitt in app.css** („Scrollbalken (Ticket 28 und 34)“, ersetzt den Abschnitt aus Ticket 28) für alle Scrollbalken, ohne eigene Werte:
  - **Chromium** (alles ausser Monaco und dem Terminal): `::-webkit-scrollbar` 11 px breit bzw. hoch; Spur, Ecke und Hintergrund durchsichtig; keine Pfeile. Der Schieber selbst ist die Kapsel: ringsum ein durchsichtiger Rand von 1 px (`background-clip: padding-box`), Radius `--radius-pill`, beim Darüberfahren (`:hover`) und Ziehen (`:active`) heller.
    - Den restlichen Abstand zu den Enden (1 px, zusammen 2 px wie in Monaco) gibt die Spur mit ihrem Aussenabstand (`margin` an `::-webkit-scrollbar-track`). Ein breiterer Rand oben und unten würde die Enden flacher als halbrund machen, weil der innere Radius der äussere minus den Rand ist (Review).
    - Electron 45 wendet die Regeln an (im Test am Bild geprüft). Chromium übergeht sie an einem Element mit `scrollbar-width` oder `scrollbar-color`; beides kommt in app.css nur noch als `scrollbar-width: none` an den Datei-Tabs vor, die ohne sichtbaren Balken bleiben.
    - Die Terminal-Tabs hatten `scrollbar-width: thin`; das entfällt, ihr Balken sieht jetzt aus wie alle.
    - Die Scrollbalken von Chromium blenden nicht aus. Sie erscheinen, sobald es etwas zu scrollen gibt, wie bisher. Einen Übergang der Farbe gibt es bei ihnen nicht; Chromium animiert die Scrollbalken-Pseudo-Elemente nicht.
  - **Monaco und Terminal:** Beide zeichnen ihren Balken selbst im DOM (xterm.js 6 nutzt dasselbe ScrollableElement aus VS Code). Der Schieber ist durchsichtig, die Kapsel ist ein `::before` darin, rechts bzw. unten mit dem Rand der Greiffläche. Gegriffen wird auf dem ganzen Schieber.
    - Das gilt auch für die Listen in Monacos Vorschlags-, Hover- und Peek-Fenstern. Ihr Balken ist 10 px breit, die Kapsel liegt dann links bündig mit 1 px Rand rechts, die Kanten wieder auf ganzen Pixeln (in den Aufnahmen gemessen: Balken 10 px, Kapsel 9 px, links 0, rechts 1 px).
    - In noch schmaleren Balken von Monaco (6 px im Fenster eines Fehlers, F8) wird die Kapsel schmaler (`min()`), statt abgeschnitten zu werden (Review).
    - Diese Listen blenden ihren Balken weiter so aus wie Monaco (sichtbar beim Scrollen und mit der Maus über der Liste). Sie gehören zum Code-Bereich, für den das Ausblenden bleibt.
  - **Editoren:** Rand, Streifen, Ausblenden und die Vergleichsansicht wie in Ticket 28; die Kapsel ist in jedem Zustand 9 px breit.
  - Ausserhalb des Abschnitts darf ein Element seinen Balken nur verbergen (Einheitstest).
- **Terminal** (`src/renderer/terminal/terminalScrollbar.ts`):
  - Breite: xterm.js macht den Balken so breit wie seine Übersichtsleiste (`overviewRuler.width`, sonst 14 px); FitAddon rechnet mit derselben Breite. Codium setzt sie auf 11 px. Die Leiste bleibt leer, weil das Terminal keine Dekorationen hat. Ihre Linie von 1 px am linken Rand (Farbe `overviewRulerBorder`) war in den ersten Aufnahmen zu sehen; sie ist jetzt durchsichtig.
  - Sichtbar, solange es etwas zu scrollen gibt: xterm.js hat dafür keine Option und blendet den Balken sonst kurz nach dem Scrollen aus. Codium setzt deshalb die Sichtbarkeit seines ScrollableElement auf „Visible“, über private Felder (`_core._viewport._scrollableElement.updateOptions`). Der Balken erscheint dann, sobald er gebraucht wird, und fehlt sonst. Fehlen die Felder nach einem Update von xterm.js, bleibt dessen Ausblenden; der Oberflächentest wird dann rot.
  - Die Farben des Schiebers in `terminalTheme` sind durchsichtig; die Kapsel zeichnet app.css.
- **Platz:** Die Balken ausserhalb von Monaco sind 11 statt 15 px breit. Keine Stelle im Renderer rechnet mit der Breite der Scrollbalken (gesucht nach `clientWidth`, `offsetWidth`, `scrollWidth`); die Oberflächentests zu Datenbank-Tabellen, Git-Log und Werkzeugfenstern laufen unverändert.
- **Tests:**
  - `test/renderer/editorScrollbars.test.ts` (8 Tests): Masse aus diesem Ticket, Farben und ihre Stufen, Farben an Monaco, Optionen der Editoren, Optionen und Farben des Terminals, Variablen an app.css. Im Abschnitt stehen keine festen Längen, Zeiten oder Farben, nur die `--scrollbar-*` und `--radius-pill`. Ausserhalb des Abschnitts gibt es keine Regeln für `::-webkit-scrollbar` ausser `display: none`, kein `scrollbar-color`, kein `scrollbar-width` ausser `none` und keine Regeln für Monacos oder xterms Balken. Auch die übrigen Dateien des Renderers (Komponenten, tokens.css) setzen kein `scrollbar-width`, `scrollbar-color` bzw. `scrollbarWidth`, `scrollbarColor` und kein `::-webkit-scrollbar`; ein Inline-Stil würde die Kapsel an seinem Element still abschalten (Review).
  - `test/renderer/pixels.test.ts` (4 Tests, seit dem Review): Der PNG-Decoder liest selbst gebaute Bilder mit allen fünf Zeilenfiltern in RGB und RGBA richtig und lehnt andere Formate ab; die Mischfarbe stimmt.
  - `test/ui/scrollbars.test.ts` (Ticket 28, angepasst): Greiffläche 11 px direkt neben dem Streifen; Kapsel in Ruhe, beim Darüberfahren, beim Ziehen und beim Scrollen 9 px mit 1 px Rand je Seite; waagrecht 11 px hoch mit 9 px Kapsel; Vergleichsansicht 9 px auch beim Darüberfahren. Ausblenden, Streifen und Markierungen wie bisher.
  - `test/ui/scrollbarsEverywhere.test.ts` (neu, 2 Tests), mit einem Git-Projekt aus 60 geänderten Dateien und einer langen Markdown-Datei:
    - Projektbaum: ohne Scrollen und nach 1,5 s sichtbar; Greiffläche 11 px, Kapsel 9 px, Radius oben gleich der halben Breite, Abstand zum oberen Ende 2 px, keine Spur, Farbe in Ruhe; beim Darüberfahren heller und gleich breit; Ziehen scrollt den Baum.
    - Den Radius misst der Test an der Fläche, die oben an einem Rechteck gleicher Breite fehlt (zwei Ecken mit Radius r lassen (2 − π/2) · r² frei), nach Deckung gewichtet. Gemessen bei 150 %: Breite 9,33 px, Radius 4,59 px, Abstand zum Ende 2,02 px, Farbe `#444447` (`#a6a6a647` auf `#1e1f22`).
    - Breite und Farbe in Ruhe in der Änderungsansicht, in der Markdown-Vorschau und in „Go to File“.
    - Terminal: kein Balken, solange es nichts zu scrollen gibt; nach 80 Zeilen Ausgabe sichtbar, auch nach 1,5 s ohne Scrollen; Balken 11 px, Kapsel 9 px mit 1 px Rand, rund, Farbe in Ruhe, beim Darüberfahren heller.
  - **Prüfung am Bild:** Die Pseudo-Elemente von Chromium liefern über `getComputedStyle` nichts. `test/support/pixels.ts` nimmt deshalb den Balken über die Entwicklerwerkzeuge der Seite auf (`Page.captureScreenshot`, verborgenes Testfenster) und dekodiert das PNG in Node.
    - Der Ausschnitt liegt auf ganzen Gerätepixeln; sonst rechnet Chromium das Bild um und verwischt die Kanten.
    - Die Testfenster laufen hier mit 150 %. Die Kapsel ist dann 13,5 Gerätepixel breit, Chromium zeichnet 14. Die Tests lassen deshalb weniger als ein Gerätepixel Abweichung zu, bei 100 % also keine. Dasselbe gilt für die Greiffläche von Elementen an gebrochener Lage (Markdown-Vorschau: 16 Gerätepixel, also 10,67 px).
    - Die Aufnahme liest Bildpunkte nur innerhalb des Bildes und bricht mit klarer Meldung ab, wenn sich bei einem Massstab kein Ausschnitt auf ganze Gerätepixel legen lässt (Review).
    - Gegenprobe: Mit eckiger Kapsel von 6 px und sichtbarer Spur war der Test des Projektbaums rot.
- **Bekannte Grenzen:**
  - Monacos Kontextmenü im Editor liegt in einem Shadow DOM, das app.css nicht erreicht. Sein Schieber bleibt Monacos eckiger von 7 px. Er erscheint nur, wenn das Menü höher ist als das Fenster.
  - Beim Darüberfahren werden die Balken von Chromium nur heller, wenn die Maus auf der Kapsel selbst steht. Bei Monaco und im Terminal genügt der Balken; Chromium kann die Kapsel nicht nach dem Darüberfahren über den Balken gestalten. In den Editoren ist das seit Ticket 28 so festgelegt.
  - Die Terminal-Tabs scrollen nie waagrecht, auch nicht mit 30 Terminals: Die Tabs schrumpfen, ihre Titel brechen um („Local“ / „(2)“), und schliesslich wird die Leiste breiter als die Kopfzeile und schiebt sie aus dem Fenster. Das kommt nicht aus diesem Ticket (es hat dort nur `scrollbar-width: thin` entfernt, das die Breite nicht ändert); einen Balken gibt es dort deshalb nicht zu sehen. Beobachtet in den Aufnahmen; auf Wunsch des Nutzers als [Ticket 41](41-werkzeugfenster-tabs-ueberlauf.md) erfasst.
- **Bilder des eingebauten Stands:** `entwuerfe/34-scrollbalken/index.html` (nicht versioniert, nach dem Abschluss gelöscht), aufgenommen mit dem Skript daneben (`aufnahmen/`). Zu sehen sind eine Übersicht sowie Code-Bereich, Projektbaum, Änderungsansicht, Terminal und Markdown-Vorschau, jeweils in Ruhe und beim Darüberfahren. Dazu kommen der waagrechte Balken im Code-Bereich, „Go to File“ und Monacos Vorschlagsliste.
- **Testläufe (2026-12-04, nacheinander, allein auf dem Rechner):** `npm run typecheck` sauber; `npm test` 64 Dateien, 596 Tests grün; `npm run test:ui` 32 Dateien, 114 Tests grün (582 s), keine Meldung der Schlussprüfung.

## Review

Ein zweiter Agent hat den Branch gegen Ticket, Spezifikation, Spielregeln und Ticket 28 geprüft, nur lesend; keine Muss-Befunde.

Eingearbeitet:
- **Radius im Test** (sollte behoben werden): Der Test des Projektbaums prüfte nur „gerundet“ (oberste Zeile schmaler als die Mitte), nicht „Radius mindestens die halbe Breite“; eine Kapsel mit Radius 3 px wäre grün gewesen. Jetzt misst er den Radius an der fehlenden Fläche oben und den Abstand zum oberen Ende (siehe Umsetzung, Tests).
- **Enden der Kapsel von Chromium:** Mit 2 px Rand oben und unten, aber 1 px an den Seiten waren die Enden elliptisch (innen 4,5 × 3,5 px statt halbrund). Jetzt ist der Rand ringsum 1 px, den Rest des Abstands zu den Enden gibt die Spur mit ihrem Aussenabstand. Der Vorschlag des Reviews (Radius je Richtung mit `calc()`) hätte der Regel aus Ticket 25 widersprochen, dass Radien nur Variablen nutzen.
- **Schmale Balken in Monaco:** In Balken unter 10 px (Fehlerfenster mit F8, 6 px) wird die Kapsel schmaler statt links abgeschnitten.
- **Toleranz der Bildtests:** weniger als ein Gerätepixel statt höchstens eines; bei 100 % gehen 8 oder 10 px nicht mehr durch.
- **`test/support/pixels.ts`:** Bildpunkte ausserhalb des Bildes werfen; ein Massstab ohne passenden Ausschnitt bricht mit klarer Meldung ab; Einheitstest für den Decoder mit allen fünf Filtern (`test/renderer/pixels.test.ts`); Umrechnung von Hex in RGB als eigene Hilfe (`rgbOf`); ein voll durchsichtiger Hintergrund mit Farbe gilt nicht mehr als deckend.
- **Inline-Stile:** Der Einheitstest prüft auch die Komponenten und tokens.css auf `scrollbar-width`, `scrollbar-color` und `::-webkit-scrollbar`.
- **Warnung im Terminal:** Lässt sich der Balken nicht stehen lassen (xterm.js ohne die erwarteten Felder), steht eine Warnung in der Konsole.
- **Doku:** Die Begründung „Willkommensfenster ohne Monaco“ war falsch (es gibt ein Bündel, Monaco wird in jedem Fenster geladen); die Werte stehen in `main.tsx`, weil sie für alle Scrollbalken gelten. Spezifikation: Monacos Listen haben 10 px Greiffläche; Kontextmenü als Grenze.
- Kleinigkeiten: geschütztes Leerzeichen in einem regulären Ausdruck als ` ` geschrieben, Kommentar in `scrollbars.test.ts` umbrochen.

Bewusst nicht geändert:
- **Monacos Vorschlags- und Hover-Listen blenden weiter aus** (sollte behoben werden, laut Review gegen den Wortlaut unter „Verhalten“, das nur die Editoren ausnimmt). Sie gehören zum Code-Bereich, für den der Nutzer das Ausblenden behalten wollte. Ein Umbau nur mit CSS hielte den Balken zudem nicht zuverlässig stehen: Monaco unterscheidet „nicht gebraucht“ und „noch nie gezeigt“ nicht an den Klassen. Entscheid des Nutzers nach den Bildern (2026-12-04): „das kannst du so lassen“.
- **Kontextmenü von Monaco** (Shadow DOM) und **Darüberfahren** (bei Chromium nur auf der Kapsel): als bekannte Grenzen unter „Umsetzung“.
- **Terminal-Tabs mit Überlauf:** Mit 15 und 30 Terminals aufgenommen. Die Leiste scrollt nie (siehe bekannte Grenzen), also erscheint dort auch kein Balken, der die Tabs verschieben könnte.
- Die Nebenbemerkung zu `test/ui/terminal.test.ts` trifft nicht zu: Dort steht ein geschütztes Leerzeichen im regulären Ausdruck, kein normales.

Testläufe nach dem Review (2026-12-04, nacheinander, allein auf dem Rechner):
- `npm run typecheck`: sauber. `npm test`: 65 Dateien, 601 Tests grün.
- `npm run test:ui`: 32 Dateien, 114 Tests grün (501 s).

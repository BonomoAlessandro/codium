// Scrollbalken des Terminals wie überall in der App (Ticket 34): 11 px Greiffläche mit der Kapsel aus app.css, sichtbar,
// solange es etwas zu scrollen gibt.
//
// xterm.js 6 baut seinen Scrollbalken wie Monaco (ein ScrollableElement aus VS Code) und blendet ihn aus, wenn nicht
// gescrollt wird. Die Breite lässt sich über die Optionen setzen: Der Balken ist so breit wie die Übersichtsleiste
// (`overviewRuler.width`, sonst 14 px), und auch FitAddon rechnet mit dieser Breite. Die Leiste selbst bleibt leer,
// solange das Terminal keine Dekorationen hat; ihre Linie am linken Rand ist durchsichtig (terminalTheme).
// Für das Ausblenden gibt es keine Option; deshalb bekommt das ScrollableElement die Sichtbarkeit „Visible“ direkt. Es
// zeigt den Balken dann, sobald er gebraucht wird, und verbirgt ihn sonst. Der Weg dorthin geht über private Felder von
// xterm.js; fehlen sie nach einem Update, bleibt das Ausblenden von xterm.js, und test/ui/scrollbarsEverywhere.test.ts
// wird rot.

import type { ITerminalOptions, Terminal } from '@xterm/xterm';
import { SCROLLBAR } from '../editor/theme';

/** Optionen für jedes Terminal: Breite des Scrollbalkens. */
export function terminalScrollbarOptions(): Pick<ITerminalOptions, 'overviewRuler'> {
  return { overviewRuler: { width: SCROLLBAR.grip } };
}

/** Sichtbarkeit eines Scrollbalkens im ScrollableElement aus VS Code (`ScrollbarVisibility.Visible`). */
const VISIBLE = 3;

interface ScrollableElement {
  updateOptions(options: { vertical?: number }): void;
}

/** Lässt den Scrollbalken stehen, solange es etwas zu scrollen gibt. Erst nach `terminal.open`. */
export function keepScrollbarVisible(terminal: Terminal): boolean {
  const scrollable = (terminal as unknown as { _core?: { _viewport?: { _scrollableElement?: Partial<ScrollableElement> } } })._core
    ?._viewport?._scrollableElement;
  if (typeof scrollable?.updateOptions !== 'function') return false;
  scrollable.updateOptions({ vertical: VISIBLE });
  return true;
}

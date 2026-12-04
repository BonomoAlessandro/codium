// Farben des Terminals im dunklen Schema von Codium, angelehnt an das Terminal von IntelliJ (Dark).

import type { ITheme } from '@xterm/xterm';

export const terminalTheme: ITheme = {
  background: '#1e1f22',
  foreground: '#dfe1e5',
  cursor: '#ced0d6',
  cursorAccent: '#1e1f22',
  selectionBackground: '#2e436e',
  black: '#1e1f22',
  red: '#f75464',
  green: '#5fb865',
  yellow: '#e5c07b',
  blue: '#548af7',
  magenta: '#c77dbb',
  cyan: '#2aacb8',
  white: '#dfe1e5',
  brightBlack: '#6f737a',
  brightRed: '#fa6675',
  brightGreen: '#73bd79',
  brightYellow: '#f2c55c',
  brightBlue: '#6ba3ff',
  brightMagenta: '#d591cc',
  brightCyan: '#45c7d1',
  brightWhite: '#ffffff',
  // Den Schieber färbt xterm.js durchsichtig; die Kapsel zeichnet app.css wie überall (Ticket 34). Die Übersichtsleiste
  // unter dem Balken (sie gibt ihm seine Breite, terminalScrollbar.ts) zeichnet links immer eine Linie von 1 px in
  // dieser Farbe; sie entfällt.
  scrollbarSliderBackground: '#00000000',
  scrollbarSliderHoverBackground: '#00000000',
  scrollbarSliderActiveBackground: '#00000000',
  overviewRulerBorder: '#00000000',
};

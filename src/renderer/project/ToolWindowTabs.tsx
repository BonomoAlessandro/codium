// Tabs im Kopf eines Werkzeugfensters (Terminal, „Find“), rechts vom Titel. Passen nicht alle hinein, scrollt die Leiste wie
// die Datei-Tabs, und ein Pfeil listet alle (Ticket 41). Die Knöpfe des Werkzeugfensters, etwa „+“, stehen neben der
// Leiste und bleiben immer sichtbar. Jeder Tab behält seine Breite; ein sehr langer Titel endet mit „…“, ganz steht er im
// Tooltip.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDownIcon, CloseIcon } from '../icons';
import { Menu } from '../popup/Menu';
import { useTabStrip } from '../tabStrip';

export interface ToolWindowTab {
  key: number;
  title: string;
}

interface ToolWindowTabsProps<T extends ToolWindowTab> {
  /** Name der Leiste für Screenreader. */
  label: string;
  tabs: readonly T[];
  active: number | null;
  onSelect: (key: number) => void;
  onClose: (key: number) => void;
  onDoubleClick?: (key: number) => void;
  /** Statt des Titels etwas anderes, etwa das Feld zum Umbenennen; ohne Wert der Titel. */
  renderTitle?: (tab: T) => ReactNode | undefined;
  /** Knöpfe rechts neben der Leiste. */
  children?: ReactNode;
}

export function ToolWindowTabs<T extends ToolWindowTab>({ label, tabs, active, onSelect, onClose, onDoubleClick, renderTitle, children }: ToolWindowTabsProps<T>) {
  const { listRef, overflowing } = useTabStrip(tabs, active);
  const rootRef = useRef<HTMLDivElement>(null);
  const [allTabs, setAllTabs] = useState<{ anchor: HTMLElement; viaKeyboard: boolean } | null>(null);
  /** Der Druck davor: auf dem Titel oder dem Kreuz welches Tabs. */
  const lastPress = useRef<{ key: number; part: 'title' | 'close' } | null>(null);
  /** Der laufende Druck auf ein Kreuz schliesst nichts. */
  const keepOpen = useRef(false);

  /** Der Fokus geht zurück in das Werkzeugfenster, beim Terminal in das aktive. Das Element nennt es selbst. */
  const focusBody = () => rootRef.current?.closest('.tool-window')?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });

  // Nach einem Klick auf einen anderen Tab: erst wenn dessen Inhalt da ist (in „Find“ ist die Trefferliste eine neue).
  const focusSelected = useRef(false);
  useEffect(() => {
    if (focusSelected.current) focusBody();
    focusSelected.current = false;
  }, [active]);

  // Nach der Liste aller Tabs: erst jetzt, weil auch hier die Wahl den Inhalt austauscht. Hat
  // inzwischen etwas anderes den Fokus, etwa durch ein Kürzel, bleibt er dort.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !allTabs && (document.activeElement === null || document.activeElement === document.body)) focusBody();
    wasOpen.current = allTabs !== null;
  }, [allTabs]);

  return (
    <div ref={rootRef} className="tool-window-tabs">
      <div ref={listRef} className="find-tabs" role="tablist" aria-label={label}>
        {tabs.map((tab) => {
          const custom = renderTitle?.(tab);
          return (
            <div
              key={tab.key}
              role="tab"
              aria-selected={tab.key === active}
              aria-label={tab.title}
              title={custom === undefined ? tab.title : undefined}
              className={`find-tab${tab.key === active ? ' active' : ''}`}
              onMouseDown={(e) => {
                if (custom !== undefined) return;
                // Der Druck nimmt dem Werkzeugfenster den Fokus nicht; er gehört nach der Auswahl in dessen Inhalt. Und beim
                // Mittelklick beginnt Chromium auf einer scrollbaren Leiste nicht sein eigenes Scrollen.
                e.preventDefault();
                if (e.button !== 0) return;
                lastPress.current = { key: tab.key, part: 'title' };
                if (tab.key === active) focusBody();
                else {
                  focusSelected.current = true;
                  onSelect(tab.key);
                }
              }}
              onAuxClick={(e) => {
                if (e.button === 1) onClose(tab.key);
              }}
              onDoubleClick={() => onDoubleClick?.(tab.key)}
            >
              {custom ?? <span className="find-tab-title">{tab.title}</span>}
              <button
                type="button"
                className="find-tab-close"
                aria-label={`Close ${tab.title}`}
                title="Close"
                // Der Druck wählt den Tab nicht aus: Er würde sonst ins Bild gescrollt, und das Kreuz rutschte unter der Maus weg.
                // Er nimmt auch niemandem den Fokus: Mit dem Tab verschwände der Knopf und mit ihm der Fokus (Review).
                onMouseDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  if (e.button !== 0) return;
                  // Umgekehrt kann ein Kreuz unter die Maus rutschen: Der erste Klick eines Doppelklicks auf einen angeschnittenen
                  // Tab scrollt ihn ins Bild, der zweite träfe sein Kreuz und beendete die Shell. Gemeint war der Titel (Review).
                  // Zwei schnelle Klicks auf Kreuze schliessen dagegen zwei Tabs.
                  const last = lastPress.current;
                  keepOpen.current = e.detail > 1 && last?.key === tab.key && last.part === 'title';
                  if (keepOpen.current) onDoubleClick?.(tab.key);
                  lastPress.current = { key: tab.key, part: 'close' };
                }}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={() => {
                  if (!keepOpen.current) onClose(tab.key);
                  keepOpen.current = false;
                }}
              >
                <CloseIcon />
              </button>
            </div>
          );
        })}
      </div>
      {children}
      {overflowing && (
        <button
          type="button"
          className="icon-button"
          aria-label="Show All Tabs"
          title="Show All Tabs"
          aria-haspopup="menu"
          aria-expanded={allTabs !== null}
          onClick={(e) => {
            const opened = { anchor: e.currentTarget, viaKeyboard: e.detail === 0 };
            setAllTabs((open) => (open ? null : opened));
          }}
        >
          <ChevronDownIcon />
        </button>
      )}
      {allTabs && (
        <Menu
          label="All Tabs"
          entries={tabs.map((tab) => ({ kind: 'item', label: tab.title, run: () => onSelect(tab.key) }))}
          anchor={allTabs.anchor}
          highlightFirst={allTabs.viaKeyboard}
          onClose={() => setAllTabs(null)}
        />
      )}
    </div>
  );
}

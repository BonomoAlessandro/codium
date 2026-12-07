// Tabs im Kopf eines Werkzeugfensters (Terminal, „Find“), rechts vom Titel. Passen nicht alle hinein, scrollt die Leiste wie
// die Datei-Tabs, und ein Pfeil listet alle (Ticket 41). Die Knöpfe des Werkzeugfensters, etwa „+“, stehen neben der
// Leiste und bleiben immer sichtbar. Jeder Tab behält seine Breite; ein sehr langer Titel endet mit „…“, ganz steht er im
// Tooltip.

import { useState, type ReactNode } from 'react';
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
  const [allTabs, setAllTabs] = useState<HTMLElement | null>(null);
  return (
    <div className="tool-window-tabs">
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
                if (e.button === 0 && custom === undefined) onSelect(tab.key);
                // Mittelklick: ohne das Scrollen mit dem Mausrad, das Chromium auf einer scrollbaren Leiste sonst beginnt.
                if (e.button === 1) e.preventDefault();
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
                onMouseDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={() => onClose(tab.key)}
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
          onClick={(e) => setAllTabs(e.currentTarget)}
        >
          <ChevronDownIcon />
        </button>
      )}
      {allTabs && (
        <Menu
          label="All Tabs"
          entries={tabs.map((tab) => ({ kind: 'item', label: tab.title, run: () => onSelect(tab.key) }))}
          anchor={allTabs}
          onClose={() => setAllTabs(null)}
        />
      )}
    </div>
  );
}

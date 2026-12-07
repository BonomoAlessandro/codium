// Kopf eines Werkzeugfensters wie in IntelliJ: links der Titel, rechts die Knöpfe des Werkzeugfensters und „Hide“. Tabs
// (`tabs`, siehe ToolWindowTabs) stehen dazwischen und geben als Einzige nach, wenn der Platz nicht reicht: Titel und
// „Hide“ bleiben immer sichtbar (Ticket 41).

import type { ReactNode } from 'react';
import { HideIcon } from '../icons';

export function ToolWindowHeader({ title, tabs, onHide, children }: { title: string; tabs?: ReactNode; onHide: () => void; children?: ReactNode }) {
  return (
    <div className="tool-window-header">
      <span className="tool-window-title">{title}</span>
      {tabs}
      <div className="tool-window-actions">
        {children}
        <button type="button" className="icon-button" aria-label="Hide" title="Hide" onClick={onHide}>
          <HideIcon />
        </button>
      </div>
    </div>
  );
}

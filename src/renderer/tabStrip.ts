// Verhalten einer Tab-Leiste, die waagrecht scrollt, wenn nicht alle Tabs hineinpassen: Datei-Tabs (Ticket 06), Terminal
// und „Find“ (Ticket 41). Das Mausrad scrollt sie waagrecht, der ausgewählte Tab ist nach jedem Wechsel ganz zu sehen, und
// `overflowing` sagt, ob der Pfeil mit allen Tabs gebraucht wird. Wie die Leiste aussieht, bestimmt ihr Besitzer; einen
// sichtbaren Balken hat keine (app.css).

import { useEffect, useState, type RefCallback } from 'react';

export interface TabStrip {
  /** Für das Element mit `role="tablist"`; die Tabs darin sind seine direkten Kinder. */
  listRef: RefCallback<HTMLElement>;
  /** Es passen nicht alle Tabs hinein. */
  overflowing: boolean;
}

/** `tabs` und `active`: bei einer Änderung wird neu gemessen und der ausgewählte Tab (`aria-selected`) gezeigt. */
export function useTabStrip(tabs: readonly unknown[], active: unknown): TabStrip {
  const [list, setList] = useState<HTMLElement | null>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    if (!list) {
      setOverflowing(false);
      return;
    }
    const measure = () => setOverflowing(list.scrollWidth > list.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    for (const child of list.children) observer.observe(child);
    return () => observer.disconnect();
  }, [list, tabs]);

  // Auch bei einem Wechsel von `overflowing`: Der Pfeil macht die Leiste schmaler. Und in einem verborgenen Werkzeugfenster
  // hat sie keinen Platz, also auch keinen Überlauf; erscheint es wieder, steht sie am Anfang und wechselt zurück.
  useEffect(() => {
    list?.querySelector('[role="tab"][aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [list, tabs, active, overflowing]);

  // React meldet `wheel` nur passiv, daher direkt am Element.
  useEffect(() => {
    if (!list) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      list.scrollLeft += e.deltaY;
    };
    list.addEventListener('wheel', onWheel, { passive: false });
    return () => list.removeEventListener('wheel', onWheel);
  }, [list]);

  return { listRef: setList, overflowing };
}

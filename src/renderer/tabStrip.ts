// Verhalten einer Tab-Leiste, die waagrecht scrollt, wenn nicht alle Tabs hineinpassen: Datei-Tabs (Ticket 06), Terminal
// und „Find“ (Ticket 41). Das Mausrad scrollt sie waagrecht, der ausgewählte Tab ist nach jedem Wechsel ganz zu sehen, und
// `overflowing` sagt, ob der Pfeil mit allen Tabs gebraucht wird. Hat der Nutzer den ausgewählten Tab aus dem Bild
// gescrollt, bleibt die Leiste dort, bis er einen anderen wählt: Beim Aufräumen am Anfang spränge sie sonst nach jedem
// geschlossenen Tab zurück (Review). Wie die Leiste aussieht, bestimmt ihr Besitzer; einen sichtbaren Balken hat keine
// (app.css).

import { useEffect, useRef, useState, type RefCallback } from 'react';

export interface TabStrip {
  /** Für das Element mit `role="tablist"`; die Tabs darin sind seine direkten Kinder. */
  listRef: RefCallback<HTMLElement>;
  /** Es passen nicht alle Tabs hinein. */
  overflowing: boolean;
}

const selectedTab = (list: HTMLElement) => list.querySelector('[role="tab"][aria-selected="true"]');

/** Ob der ausgewählte Tab ganz in der Leiste zu sehen ist. */
function selectedInView(list: HTMLElement): boolean {
  const tab = selectedTab(list)?.getBoundingClientRect();
  const box = list.getBoundingClientRect();
  return tab !== undefined && tab.left >= box.left - 1 && tab.right <= box.right + 1;
}

/** `tabs` und `active`: bei einer Änderung wird neu gemessen und der ausgewählte Tab (`aria-selected`) gezeigt. */
export function useTabStrip(tabs: readonly unknown[], active: unknown): TabStrip {
  const [list, setList] = useState<HTMLElement | null>(null);
  const [overflowing, setOverflowing] = useState(false);
  /** Ob der ausgewählte Tab zuletzt zu sehen war; nur dann bleibt er es auch ohne Wechsel. */
  const inView = useRef(true);
  const shownFor = useRef<{ list: HTMLElement | null; active: unknown; overflowing: boolean } | null>(null);

  useEffect(() => {
    if (!list) {
      setOverflowing(false);
      return;
    }
    const measure = () => {
      setOverflowing(list.scrollWidth > list.clientWidth + 1);
      // Die Leiste oder ein Tab hat die Breite geändert, etwa weil das Fenster schmaler wurde.
      if (inView.current) selectedTab(list)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    for (const child of list.children) observer.observe(child);
    return () => observer.disconnect();
  }, [list, tabs]);

  // Auch bei einem Wechsel von `overflowing`: Der Pfeil macht die Leiste schmaler. Und in einem verborgenen Werkzeugfenster
  // hat sie keinen Platz, also auch keinen Überlauf; erscheint es wieder, steht sie am Anfang und wechselt zurück.
  useEffect(() => {
    if (!list) return;
    const last = shownFor.current;
    const switched = !last || last.list !== list || last.active !== active || last.overflowing !== overflowing;
    if (switched || inView.current) selectedTab(list)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    shownFor.current = { list, active, overflowing };
    inView.current = selectedInView(list);
  }, [list, tabs, active, overflowing]);

  // React meldet `wheel` nur passiv, daher direkt am Element.
  useEffect(() => {
    if (!list) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      list.scrollLeft += e.deltaY;
    };
    const onScroll = () => (inView.current = selectedInView(list));
    list.addEventListener('wheel', onWheel, { passive: false });
    list.addEventListener('scroll', onScroll);
    return () => {
      list.removeEventListener('wheel', onWheel);
      list.removeEventListener('scroll', onScroll);
    };
  }, [list]);

  return { listRef: setList, overflowing };
}

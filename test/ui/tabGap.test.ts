// Teststelle 2: der Abstand zwischen den Tabs (Ticket 42), gleich bei den Datei-Tabs und im Kopf von „Terminal“, „Find“
// und „Git“. Gemessen wird zwischen den runden Flächen; die Tabs selbst stossen aneinander, damit ein Klick dazwischen
// immer einen trifft. Freigegeben sind 6 px (2026-12-07).

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Locator, Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { launchCodium, prepareAppState, prepareProjectState } from '../support/launchApp';
import { useTempDirs } from '../support/tempDir';

const GAP = 6;

interface TabBox {
  /** Der Tab, so weit er Klicks annimmt. */
  left: number;
  right: number;
  /** Seine runde Fläche (`::before`), sichtbar beim aktiven Tab und unter der Maus. */
  faceLeft: number;
  faceRight: number;
  /** Ob die Fläche gefärbt ist, und ob stattdessen der ganze Tab samt Abstand es ist. */
  faceColored: boolean;
  tabColored: boolean;
  /** Ob jedes Element im Tab über der Fläche liegt; sonst verdeckte sie Name und Kreuz. */
  contentOnTop: boolean;
  /** Erstes und letztes Element im Tab, mit seinem Abstand zur Fläche. */
  before: number;
  after: number;
}

const tabList = (page: Page, name: string) => page.getByRole('tablist', { name, exact: true });

function measure(list: Locator): Promise<TabBox[]> {
  return list.evaluate((el) => {
    const colored = (style: CSSStyleDeclaration) => style.backgroundColor !== 'rgba(0, 0, 0, 0)';
    return [...el.children].map((tab) => {
      const box = tab.getBoundingClientRect();
      const face = getComputedStyle(tab, '::before');
      const faceLeft = box.left + Number.parseFloat(face.left);
      const faceRight = box.right - Number.parseFloat(face.right);
      return {
        left: box.left,
        right: box.right,
        faceLeft,
        faceRight,
        faceColored: colored(face),
        tabColored: colored(getComputedStyle(tab)),
        // Das Kreuz eines Tabs, der weder aktiv noch unter der Maus ist, ist verborgen und nimmt nichts an.
        contentOnTop: [...tab.children]
          .filter((child) => getComputedStyle(child).visibility === 'visible')
          .every((child) => {
            const b = child.getBoundingClientRect();
            return child.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
          }),
        before: tab.firstElementChild!.getBoundingClientRect().left - faceLeft,
        after: faceRight - tab.lastElementChild!.getBoundingClientRect().right,
      };
    });
  });
}

/**
 * Zwischen allen benachbarten Flächen liegt der freigegebene Abstand, und die Tabs lassen keine Lücke. Gefärbt sind genau
 * die Flächen der Tabs in `colored`, nie der Abstand daneben.
 */
function expectGaps(tabs: TabBox[], inner: { before: number; after: number }, colored: number[]): void {
  expect(tabs.flatMap((t, i) => (t.faceColored ? [i] : []))).toEqual(colored);
  for (const [i, tab] of tabs.entries()) {
    expect(tab.tabColored, `Tab ${i}: Farbe nur auf der Fläche`).toBe(false);
    expect(tab.contentOnTop, `Tab ${i}: Inhalt über der Fläche`).toBe(true);
    expect(tab.before, `Tab ${i}: Rand links`).toBeCloseTo(inner.before, 0);
    expect(tab.after, `Tab ${i}: Rand rechts`).toBeCloseTo(inner.after, 0);
    if (i === 0) continue;
    expect(tab.faceLeft - tabs[i - 1].faceRight, `Abstand vor Tab ${i}`).toBeCloseTo(GAP, 1);
    expect(tab.left - tabs[i - 1].right, `Lücke vor Tab ${i}`).toBeCloseTo(0, 1);
  }
}

/** Klickt knapp links und knapp rechts der Mitte zwischen zwei Tabs: Es wählt den linken bzw. den rechten. */
async function expectClicksBetween(page: Page, name: string, index: number): Promise<void> {
  const list = tabList(page, name);
  const labels = await list.getByRole('tab').evaluateAll((tabs) => tabs.map((t) => t.getAttribute('aria-label') ?? t.textContent));
  const selected = () => list.getByRole('tab', { selected: true }).evaluate((t) => t.getAttribute('aria-label') ?? t.textContent);
  const box = (await list.boundingBox())!;
  // Vom rechten zum linken und zurück, damit jeder Klick die Auswahl ändert.
  for (const [offset, expected] of [[1.5, index], [-1.5, index - 1], [1.5, index]] as const) {
    const edge = (await measure(list))[index].left;
    await page.mouse.click(edge + offset, box.y + box.height / 2);
    await expect.poll(selected, { message: `${offset} px neben der Mitte` }).toBe(labels[expected]);
  }
}

describe('Abstand zwischen den Tabs', () => {
  const tempDir = useTempDirs();

  async function withPage(files: string[], body: (page: Page) => Promise<void>): Promise<void> {
    const alpha = path.join(tempDir(), 'Alpha');
    fs.mkdirSync(alpha);
    for (const name of files) fs.writeFileSync(path.join(alpha, name), 'erster Treffer\nzweiter Treffer\n');
    const dataRoot = tempDir();
    prepareAppState(dataRoot, { openProjects: [alpha], recentProjects: [alpha] });
    prepareProjectState(dataRoot, alpha, { tabs: files, pinnedTabs: 1, activeTab: files[2] });
    const codium = await launchCodium({ dataRoot });
    try {
      const page = await codium.page('Alpha – Codium');
      await page.getByRole('tree', { name: 'Project Files' }).getByRole('treeitem', { name: 'Alpha', exact: true }).waitFor({ timeout: 15_000 });
      await body(page);
    } finally {
      await codium.close();
    }
  }

  it('Datei-Tabs: 6 px zwischen den Flächen, innen wie bisher, und ein Klick dazwischen wählt einen Tab', async () => {
    const files = ['README.md', 'DatabaseResource.java', 'common.js', 'pom.xml'];
    await withPage(files, async (page) => {
      const list = tabList(page, 'Editor Tabs');
      await expect.poll(() => list.getByRole('tab').count()).toBe(files.length);
      const tabs = await measure(list);
      expectGaps(tabs, { before: 9, after: 5 }, [2]);
      // Die erste Fläche steht, wo sie immer stand.
      expect(tabs[0].faceLeft - (await list.boundingBox())!.x).toBeCloseTo(5, 1);

      // Der aktive Tab und sein Nachbar unter der Maus: zwei sichtbare Flächen nebeneinander.
      await list.getByRole('tab', { name: 'pom.xml', exact: true }).hover();
      expectGaps(await measure(list), { before: 9, after: 5 }, [2, 3]);

      await expectClicksBetween(page, 'Editor Tabs', 3);
    });
  });

  it('„Terminal“, „Find“ und „Git“: derselbe Abstand, und ein Klick dazwischen wählt einen Tab', async () => {
    await withPage(['a.txt', 'b.txt', 'c.txt'], async (page) => {
      const stripe = page.getByRole('navigation');
      await stripe.getByRole('button', { name: 'Terminal', exact: true }).click();
      const terminals = tabList(page, 'Terminals');
      await terminals.getByRole('tab', { name: 'Local', exact: true }).waitFor();
      for (const n of [2, 3]) {
        await page.getByRole('button', { name: 'New Terminal' }).click();
        await terminals.getByRole('tab', { name: `Local (${n})`, exact: true }).waitFor();
      }
      expectGaps(await measure(terminals), { before: 8, after: 4 }, [2]);
      await expectClicksBetween(page, 'Terminals', 1);

      await page.getByRole('treeitem', { name: 'Alpha', exact: true }).click();
      for (const query of ['erster', 'zweiter']) {
        await page.keyboard.press('Control+Shift+F');
        const popup = page.getByRole('dialog', { name: 'Find in Files' });
        await popup.waitFor();
        await popup.getByRole('textbox', { name: 'Search text' }).fill(query);
        await expect.poll(() => popup.getByRole('listbox', { name: 'Search Results' }).getByRole('option').count(), { timeout: 10_000 }).toBe(3);
        await popup.getByRole('button', { name: 'Open in Find Window' }).click();
        await tabList(page, 'Find Results').getByRole('tab', { name: query, exact: true }).waitFor();
      }
      expectGaps(await measure(tabList(page, 'Find Results')), { before: 8, after: 4 }, [1]);
      await expectClicksBetween(page, 'Find Results', 1);

      await stripe.getByRole('button', { name: 'Git', exact: true }).click();
      await tabList(page, 'Git').waitFor();
      expectGaps(await measure(tabList(page, 'Git')), { before: 8, after: 4 }, [0]);
      await expectClicksBetween(page, 'Git', 1);
    });
  });
});

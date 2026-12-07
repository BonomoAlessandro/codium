// Teststelle 1: Rückfrage vor dem Schliessen eines Fensters und vor „Exit“ mit offenen Änderungen in Tabellen (Ticket 38),
// am Vertrag und an den nachgemachten Ports. Die Fenster antworten hier so, wie es die Oberfläche tut; die echte prüft
// test/ui/databaseClose.test.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CloseReason, CommandArgs, CommandName, CommandResult, Events } from '../../src/shared/types';
import { createTestCore, restart, type TestCore } from '../support/core';
import { useTempDirs } from '../support/tempDir';

const WELCOME = 'Welcome to Codium';
const title = (name: string) => `${name} – Codium`;
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Eine nachgemachte Oberfläche: Sie speichert sofort und fragt, wenn sie offene Änderungen hat. */
interface FakePage {
  windowId: number;
  /** Offene Änderungen in einer Tabelle; mit `change` entstehen neue. */
  unsubmitted: boolean;
  /** Der Nutzer ändert etwas in einer Tabelle. */
  change(): void;
  inputs: number;
  /** Stand der Eingaben bei der letzten Zustimmung. */
  consented: number | null;
  /** Alles, was der Kern beim Schliessen und Beenden geschickt hat, auch an eine hängende Oberfläche. */
  requests: string[];
  /** Antwortet nicht mehr (hängt oder ist abgestürzt). */
  hung: boolean;
  /** Wie oft sie ihre Tabs gespeichert hat. */
  saved: number;
  /** Die offene Frage des Fensters; `null`, solange es nicht fragt. */
  question: { requestId: number; reason: CloseReason } | null;
  /** Wie oft der Kern die Frage verlangt hat. */
  asked: number;
  /** Der Nutzer antwortet auf die offene Frage. */
  choose(answer: 'close' | 'cancel'): Promise<void>;
}

describe('Schliessen und Beenden mit offenen Änderungen in Tabellen', () => {
  const tempDir = useTempDirs();

  function call<K extends CommandName>(test: TestCore, windowId: number, name: K, ...args: CommandArgs<K>): Promise<CommandResult<K>> {
    return test.core.router.call({ windowId }, name, ...args);
  }

  /** Startet einen Kern und öffnet Projekte, jedes mit einer nachgemachten Oberfläche. Das letzte ist zuletzt benutzt. */
  async function open(names: string[], flushTimeoutMs = 5000): Promise<{ test: TestCore; pages: FakePage[]; project: (name: string) => string }> {
    const root = tempDir();
    const project = (name: string) => {
      const dir = path.join(root, name);
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    };
    const test = createTestCore(path.join(root, 'data'), { flushTimeoutMs });
    const pages = new Map<number, FakePage>();
    const send = test.events.send.bind(test.events);
    test.events.send = (windowId, name, payload) => {
      send(windowId, name, payload);
      const page = pages.get(windowId);
      if (!page) return;
      if (name === 'editor.flushRequest' || name === 'window.confirmClose') page.requests.push(name);
      if (page.hung) return;
      if (name === 'editor.flushRequest') {
        const { requestId, tables } = payload as Events['editor.flushRequest'];
        page.saved++;
        const changes = page.unsubmitted && (tables === 'any' || (tables === 'new' && page.inputs !== page.consented));
        void call(test, windowId, 'editor.flushed', { requestId, ...(changes ? { unsubmittedTables: true as const } : {}) });
      } else if (name === 'window.confirmClose') {
        if (!page.unsubmitted) {
          page.consented = page.inputs;
          void call(test, windowId, 'window.confirmCloseAnswer', { requestId: (payload as Events['window.confirmClose']).requestId, answer: 'close' });
          return;
        }
        page.asked++;
        page.question = payload as Events['window.confirmClose'];
        void call(test, windowId, 'window.confirmCloseAnswer', { requestId: page.question.requestId, answer: 'asking' });
      }
    };
    await test.core.start();
    let from = test.ports.windows.windowTitled(WELCOME);
    for (const name of names) {
      await call(test, from, 'app.openProject', { path: project(name) });
      from = test.ports.windows.windowTitled(title(name));
      const page: FakePage = {
        windowId: from,
        unsubmitted: false,
        change() {
          page.unsubmitted = true;
          page.inputs++;
        },
        inputs: 0,
        consented: null,
        requests: [],
        hung: false,
        saved: 0,
        question: null,
        asked: 0,
        async choose(answer) {
          const { requestId } = page.question!;
          page.question = null;
          if (answer === 'close') page.consented = page.inputs;
          await call(test, page.windowId, 'window.confirmCloseAnswer', { requestId, answer });
        },
      };
      pages.set(from, page);
    }
    return { test, pages: [...pages.values()], project };
  }

  const isOpen = (test: TestCore, page: FakePage) => test.ports.windows.isOpen(page.windowId);

  describe('ein Fenster schliessen', () => {
    it('ohne offene Änderungen wie bisher: einmal speichern, keine Frage', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      await test.ports.windows.requestClose(pages[1].windowId);
      expect(isOpen(test, pages[1])).toBe(false);
      expect(pages[1]).toMatchObject({ saved: 1, asked: 0 });
      expect(isOpen(test, pages[0])).toBe(true);
      expect(test.ports.windows.focused).toEqual([]);
    });

    it('fragt mit offenen Änderungen und holt das Fenster dazu nach vorne; „Cancel“ lässt es offen', async () => {
      const { test, pages } = await open(['Alpha', 'Beta'], 200);
      const [alpha] = pages;
      alpha.unsubmitted = true;
      const closing = test.ports.windows.requestClose(alpha.windowId);
      await expect.poll(() => alpha.question).toMatchObject({ reason: 'close' });
      await expect.poll(() => test.ports.windows.focused).toEqual([alpha.windowId]);
      // Auf die Wahl des Nutzers wartet der Kern ohne Frist.
      await delay(500);
      expect(isOpen(test, alpha)).toBe(true);
      await alpha.choose('cancel');
      await closing;
      expect(isOpen(test, alpha)).toBe(true);
      expect(test.ports.windows.quitRequests).toBe(0);

      // Ein neuer Versuch fragt neu.
      const again = test.ports.windows.requestClose(alpha.windowId);
      await expect.poll(() => alpha.asked).toBe(2);
      await alpha.choose('close');
      await again;
      expect(isOpen(test, alpha)).toBe(false);
    });

    it('speichert nach „Discard“ noch einmal alle Tabs, bevor das Fenster zugeht', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha] = pages;
      alpha.unsubmitted = true;
      const closing = test.ports.windows.requestClose(alpha.windowId);
      await expect.poll(() => alpha.question).not.toBeNull();
      expect(alpha.saved).toBe(1);
      await alpha.choose('close');
      await closing;
      expect(alpha).toMatchObject({ saved: 2, asked: 1 });
      expect(isOpen(test, alpha)).toBe(false);
    });

    it('ein weiterer Versuch während der Frage stellt keine zweite; es gilt die eine Antwort', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha] = pages;
      alpha.unsubmitted = true;
      const first = test.ports.windows.requestClose(alpha.windowId);
      await expect.poll(() => alpha.question).not.toBeNull();
      const { requestId } = alpha.question!;
      const second = test.ports.windows.requestClose(alpha.windowId);
      await expect.poll(() => alpha.asked).toBe(2);
      expect(alpha.question!.requestId).toBe(requestId);
      await alpha.choose('cancel');
      await Promise.all([first, second]);
      expect(isOpen(test, alpha)).toBe(true);
    });

    it('antwortet die Oberfläche nicht, schliesst das Fenster nach der Frist', async () => {
      const { test, pages } = await open(['Alpha', 'Beta'], 300);
      const [alpha] = pages;
      alpha.unsubmitted = true;
      alpha.hung = true;
      const started = Date.now();
      await test.ports.windows.requestClose(alpha.windowId);
      expect(isOpen(test, alpha)).toBe(false);
      expect(Date.now() - started).toBeGreaterThanOrEqual(250);
      // Eine Frist, nicht eine fürs Speichern und eine für die Frage.
      expect(alpha.requests).toEqual(['editor.flushRequest']);
    });

    it('bleibt die Oberfläche während der Frage hängen, schliesst ein weiterer Versuch das Fenster nach der Frist', async () => {
      const { test, pages } = await open(['Alpha', 'Beta'], 300);
      const [alpha] = pages;
      alpha.unsubmitted = true;
      const closing = test.ports.windows.requestClose(alpha.windowId);
      await expect.poll(() => alpha.question).not.toBeNull();
      alpha.hung = true;
      await delay(450);
      expect(isOpen(test, alpha)).toBe(true);
      const again = test.ports.windows.requestClose(alpha.windowId);
      await Promise.all([closing, again]);
      expect(isOpen(test, alpha)).toBe(false);
    });

    it('Antworten aus einem fremden Fenster, unbekannte und verspätete zählen nicht', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha, beta] = pages;
      alpha.unsubmitted = true;
      const closing = test.ports.windows.requestClose(alpha.windowId);
      await expect.poll(() => alpha.question).not.toBeNull();
      const { requestId } = alpha.question!;
      await call(test, beta.windowId, 'window.confirmCloseAnswer', { requestId, answer: 'close' });
      await call(test, alpha.windowId, 'window.confirmCloseAnswer', { requestId: requestId + 100, answer: 'close' });
      await call(test, alpha.windowId, 'window.confirmCloseAnswer', { requestId, answer: 'ja' as never });
      await delay(30);
      expect(isOpen(test, alpha)).toBe(true);
      await alpha.choose('cancel');
      await closing;
      await call(test, alpha.windowId, 'window.confirmCloseAnswer', { requestId, answer: 'close' });
      await delay(30);
      expect(isOpen(test, alpha)).toBe(true);
    });
  });

  describe('„Exit“', () => {
    it('ohne offene Änderungen wie bisher: einmal speichern, dann beenden', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      await call(test, pages[1].windowId, 'app.exit');
      expect(test.ports.windows.quitRequests).toBe(1);
      expect(pages.map((p) => [p.saved, p.asked])).toEqual([
        [1, 0],
        [1, 0],
      ]);
      const after = await restart(test);
      await after.core.start();
      expect(after.ports.windows.openTitles).toEqual([title('Alpha'), title('Beta')]);
    });

    it('fragt nur im Fenster mit offenen Änderungen; Abbrechen schliesst keines, und Codium bleibt bedienbar', async () => {
      const { test, pages, project } = await open(['Alpha', 'Beta']);
      const [alpha, beta] = pages;
      alpha.unsubmitted = true;
      const exiting = call(test, beta.windowId, 'app.exit');
      await expect.poll(() => alpha.question).toMatchObject({ reason: 'exit' });
      expect(test.ports.windows.focused).toEqual([alpha.windowId]);
      expect(beta.question).toBeNull();
      await alpha.choose('cancel');
      await exiting;
      expect(test.ports.windows.quitRequests).toBe(0);
      expect(pages.every((p) => isOpen(test, p))).toBe(true);
      // Kein halbes Beenden: Weitere Projekte öffnen sich, und „Exit“ geht noch einmal.
      await call(test, beta.windowId, 'app.openProject', { path: project('Gamma') });
      expect(test.ports.windows.openTitles).toEqual([title('Alpha'), title('Beta'), title('Gamma')]);
    });

    it('fragt mehrere Fenster nacheinander, zuerst das, aus dem „Exit“ kam; ein Abbruch beim zweiten lässt alle offen', async () => {
      const { test, pages } = await open(['Alpha', 'Beta', 'Gamma']);
      const [alpha, beta, gamma] = pages;
      alpha.unsubmitted = true;
      beta.unsubmitted = true;
      test.ports.windows.simulateFocus(gamma.windowId);
      const exiting = call(test, alpha.windowId, 'app.exit');
      await expect.poll(() => alpha.question).not.toBeNull();
      await delay(30);
      expect(beta.question).toBeNull();
      await alpha.choose('close');
      await expect.poll(() => beta.question).not.toBeNull();
      // Alpha hat zugestimmt, ist aber noch da: Beendet wird erst, wenn alle zustimmen.
      expect(isOpen(test, alpha)).toBe(true);
      await beta.choose('cancel');
      await exiting;
      expect(test.ports.windows.quitRequests).toBe(0);
      expect(pages.every((p) => isOpen(test, p))).toBe(true);
      expect(gamma.asked).toBe(0);

      // Beim nächsten „Exit“ zählt die frühere Zustimmung von Alpha nicht mehr.
      const again = call(test, alpha.windowId, 'app.exit');
      await expect.poll(() => alpha.asked).toBe(2);
      await alpha.choose('close');
      await expect.poll(() => beta.asked).toBe(2);
      await beta.choose('close');
      await again;
      expect(test.ports.windows.quitRequests).toBe(1);
    });

    it('fragt auch nach Änderungen, die während einer Frage in einem anderen Fenster entstehen, und speichert zuletzt alles', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha, beta] = pages;
      beta.unsubmitted = true;
      const exiting = call(test, beta.windowId, 'app.exit');
      await expect.poll(() => beta.question).not.toBeNull();
      alpha.unsubmitted = true;
      await beta.choose('close');
      await expect.poll(() => alpha.question).not.toBeNull();
      expect(test.ports.windows.quitRequests).toBe(0);
      const savedBefore = beta.saved;
      await alpha.choose('close');
      await exiting;
      expect(test.ports.windows.quitRequests).toBe(1);
      expect(beta.saved).toBe(savedBefore + 1);
      expect(beta.asked).toBe(1);
    });

    it('ein zweites „Exit“ und das Kreuz des fragenden Fensters erinnern nur; geschlossen wird mit dem Beenden', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha, beta] = pages;
      alpha.unsubmitted = true;
      const exiting = call(test, alpha.windowId, 'app.exit');
      await expect.poll(() => alpha.question).not.toBeNull();
      const again = call(test, beta.windowId, 'app.exit');
      await expect.poll(() => alpha.asked).toBe(2);
      await test.ports.windows.requestClose(alpha.windowId);
      expect(alpha.asked).toBe(3);
      expect(isOpen(test, alpha)).toBe(true);
      await alpha.choose('close');
      await Promise.all([exiting, again]);
      expect(test.ports.windows.quitRequests).toBe(1);
      // Beide Projekte gelten als beim Beenden offen.
      const after = await restart(test);
      await after.core.start();
      expect(after.ports.windows.openTitles).toEqual([title('Alpha'), title('Beta')]);
    });

    it('schliesst der Nutzer ein anderes Fenster während der Frage, geht „Exit“ ohne es weiter', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha, beta] = pages;
      alpha.unsubmitted = true;
      beta.unsubmitted = true;
      const exiting = call(test, alpha.windowId, 'app.exit');
      await expect.poll(() => alpha.question).not.toBeNull();
      const closing = test.ports.windows.requestClose(beta.windowId);
      await expect.poll(() => beta.question).toMatchObject({ reason: 'close' });
      await beta.choose('close');
      await closing;
      expect(isOpen(test, beta)).toBe(false);
      await alpha.choose('close');
      await exiting;
      expect(test.ports.windows.quitRequests).toBe(1);
      expect(beta.asked).toBe(1);
    });

    it('ein Fenster, das nicht antwortet, hält das Beenden nur eine Frist lang auf; die anderen speichern danach noch einmal', async () => {
      const { test, pages } = await open(['Alpha', 'Beta'], 300);
      pages[0].hung = true;
      await call(test, pages[1].windowId, 'app.exit');
      expect(test.ports.windows.quitRequests).toBe(1);
      expect(pages[0].requests).toEqual(['editor.flushRequest']);
      // Während der Frist war das andere Fenster bedienbar.
      expect(pages[1].saved).toBe(2);
    });

    it('ein hängendes Fenster hält die Frage in einem anderen nicht auf; was während der Frist entsteht, wird auch gefragt', async () => {
      const { test, pages } = await open(['Alpha', 'Beta', 'Gamma'], 2000);
      const [alpha, beta, gamma] = pages;
      alpha.hung = true;
      beta.change();
      const started = Date.now();
      const exiting = call(test, gamma.windowId, 'app.exit');
      await expect.poll(() => beta.question).not.toBeNull();
      expect(Date.now() - started).toBeLessThan(1500);
      await beta.choose('close');
      // Die nächste Runde wartet auf das hängende Fenster; so lange arbeitet der Nutzer in Gamma weiter.
      await expect.poll(() => gamma.saved).toBe(2);
      gamma.change();
      await expect.poll(() => gamma.question, { timeout: 6000 }).not.toBeNull();
      expect(test.ports.windows.quitRequests).toBe(0);
      await gamma.choose('cancel');
      await exiting;
      expect(test.ports.windows.quitRequests).toBe(0);
    });

    it('eine Zustimmung gilt nur für das, was bis dahin offen war: Neues im selben Fenster wird noch einmal gefragt', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha, beta] = pages;
      alpha.change();
      beta.change();
      const exiting = call(test, alpha.windowId, 'app.exit');
      await expect.poll(() => alpha.question).not.toBeNull();
      await alpha.choose('close');
      await expect.poll(() => beta.question).not.toBeNull();
      alpha.change();
      await beta.choose('close');
      await expect.poll(() => alpha.asked).toBe(2);
      expect(test.ports.windows.quitRequests).toBe(0);
      await alpha.choose('close');
      await exiting;
      expect(test.ports.windows.quitRequests).toBe(1);
      expect(beta.asked).toBe(1);
    });

    it('ein Fenster, das inzwischen gespeichert hat, gilt nicht als gefragt: Spätere Änderungen fragt es nach', async () => {
      const { test, pages } = await open(['Alpha', 'Beta', 'Gamma']);
      const [alpha, beta, gamma] = pages;
      for (const page of pages) page.change();
      test.ports.windows.simulateFocus(beta.windowId);
      const exiting = call(test, alpha.windowId, 'app.exit');
      await expect.poll(() => alpha.question).not.toBeNull();
      // „Submit“ in Beta, bevor es an der Reihe ist: Es antwortet ohne Dialog.
      beta.unsubmitted = false;
      await alpha.choose('close');
      await expect.poll(() => gamma.question).not.toBeNull();
      expect(beta.asked).toBe(0);
      beta.change();
      await gamma.choose('close');
      await expect.poll(() => beta.question).not.toBeNull();
      await beta.choose('cancel');
      await exiting;
      expect(test.ports.windows.quitRequests).toBe(0);
    });

    it('das Kreuz, während „Exit“ noch speichert, schliesst das Fenster nicht für sich allein: Beide Projekte bleiben offen', async () => {
      const { test, pages } = await open(['Alpha', 'Beta'], 400);
      const [alpha, beta] = pages;
      beta.hung = true;
      const exiting = call(test, alpha.windowId, 'app.exit');
      const closing = test.ports.windows.requestClose(alpha.windowId);
      await Promise.all([exiting, closing]);
      expect(test.ports.windows.quitRequests).toBe(1);
      const after = await restart(test);
      await after.core.start();
      expect(after.ports.windows.openTitles).toEqual([title('Alpha'), title('Beta')]);
    });

    it('kommt „Exit“ zum Schliessen eines Fensters dazu, gilt die offene Frage dem Beenden', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha, beta] = pages;
      alpha.change();
      const closing = test.ports.windows.requestClose(alpha.windowId);
      await expect.poll(() => alpha.question).toMatchObject({ reason: 'close' });
      const { requestId } = alpha.question!;
      const exiting = call(test, beta.windowId, 'app.exit');
      await expect.poll(() => alpha.question).toEqual({ requestId, reason: 'exit' });
      await alpha.choose('cancel');
      await Promise.all([closing, exiting]);
      expect(pages.every((p) => isOpen(test, p))).toBe(true);
    });

    it('das Abmelden von Windows wartet auf keine Frage', async () => {
      const { test, pages } = await open(['Alpha', 'Beta']);
      const [alpha, beta] = pages;
      alpha.unsubmitted = true;
      beta.unsubmitted = true;
      const exiting = call(test, alpha.windowId, 'app.exit');
      await expect.poll(() => alpha.question).not.toBeNull();
      const closing = test.ports.windows.requestClose(beta.windowId);
      await expect.poll(() => beta.question).not.toBeNull();
      test.ports.windows.simulateSessionEnd();
      await Promise.all([exiting, closing]);
      await expect.poll(() => test.ports.windows.quitRequests).toBe(1);
    });

    it('ein zweiter Start: während „Exit“ speichert, startet Codium danach neu; während es fragt, zeigt er die Frage', async () => {
      const saving = await open(['Alpha'], 300);
      saving.pages[0].hung = true;
      const exiting = call(saving.test, saving.pages[0].windowId, 'app.exit');
      saving.test.core.secondInstanceStarted();
      await exiting;
      expect(saving.test.ports.windows).toMatchObject({ quitRequests: 1, relaunchRequested: true });

      const { test, pages } = await open(['Alpha', 'Beta']);
      pages[0].unsubmitted = true;
      const asking = call(test, pages[1].windowId, 'app.exit');
      await expect.poll(() => pages[0].question).not.toBeNull();
      // Auch wenn der Nutzer inzwischen in ein anderes Fenster geklickt hat.
      test.ports.windows.simulateFocus(pages[1].windowId);
      test.core.secondInstanceStarted();
      expect(test.ports.windows.focused).toEqual([pages[0].windowId, pages[0].windowId]);
      await pages[0].choose('close');
      await asking;
      expect(test.ports.windows).toMatchObject({ quitRequests: 1, relaunchRequested: false });
    });
  });
});

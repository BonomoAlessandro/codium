// Gespräch des Kerns mit den Fenstern vor dem Schliessen und Beenden: Tabs speichern lassen (Ticket 07) und nach offenen
// Änderungen in Tabellen fragen lassen (Ticket 38). Wer wann schliesst, entscheidet `AppCore`; hier liegen nur die
// Anfragen, ihre Antworten und die Fristen.
//
// - Speichern (`editor.flushRequest` → `editor.flushed`): Das Fenster antwortet, wenn seine Tabs gespeichert sind. Soll es
//   dabei auf Tabellen achten und hat eine offene Änderungen, meldet es das sofort, ohne auf das Speichern zu warten: Ein
//   langsames Laufwerk darf die Frist nicht ablaufen lassen, bevor gefragt ist.
// - Fragen (`window.confirmClose` → `window.confirmCloseAnswer`): Das Fenster bestätigt zuerst, dass es fragt. Ab dann gibt
//   es keine Frist mehr, denn der Nutzer darf überlegen. Versucht er es noch einmal (`remind`), muss das Fenster erneut
//   bestätigen; so bleibt auch eines schliessbar, das während der Frage hängen bleibt oder abstürzt.

import type { CloseReason, EventName, Events } from '../../shared/types';

/**
 * So lange wartet eine Runde noch auf die anderen Fenster, wenn eines offene Änderungen gemeldet hat: Die übrigen melden
 * ihre gleich mit, ein hängendes hält die Frage aber nicht auf (Review).
 */
const CHANGES_GRACE_MS = 200;

/** Ergebnis einer Runde: Fenster mit offenen Änderungen und solche, die bis zur Frist nicht geantwortet haben. */
export interface FlushResult {
  changed: number[];
  silent: number[];
}

/** `unresponsive`: Das Fenster hat innerhalb der Frist nicht bestätigt, dass es fragt. */
export type CloseAnswer = 'close' | 'cancel' | 'unresponsive';

export interface WindowClosingOptions {
  /** Frist für jede Antwort, ausser der des Nutzers. */
  timeoutMs: number;
  emit<K extends EventName>(windowId: number, name: K, payload: Events[K]): void;
  /** Holt ein Fenster nach vorne, weil es jetzt fragt. */
  show(windowId: number): void;
}

interface Question {
  requestId: number;
  reason: CloseReason;
  answer: Promise<CloseAnswer>;
  settle(answer: CloseAnswer): void;
  /** Schickt die Anfrage (noch einmal) und startet die Frist. */
  send(): void;
  /** Das Fenster fragt: keine Frist mehr. */
  confirmed(): void;
}

export class WindowClosing {
  private counter = 0;
  private readonly flushes = new Map<number, { windowId: number; done: (unsubmitted: boolean) => void }>();
  /** Offene Fragen je Fenster, höchstens eine. */
  private readonly questions = new Map<number, Question>();

  constructor(private readonly options: WindowClosingOptions) {}

  /**
   * Lässt Fenster gleichzeitig ihre Tabs speichern, höchstens bis zur Frist. `tables` sagt je Fenster, ob es dabei auf
   * offene Änderungen in Tabellen achtet (`new`: nur auf solche seit der letzten Zustimmung). Meldet eines welche, endet
   * die Runde kurz darauf, ohne auf die langsamsten zu warten; gespeichert wird in der nächsten noch einmal. Die Ergebnisse
   * stehen in der Reihenfolge von `windowIds`.
   */
  flush(windowIds: readonly number[], tables: (windowId: number) => 'any' | 'new' | undefined): Promise<FlushResult> {
    if (windowIds.length === 0) return Promise.resolve({ changed: [], silent: [] });
    return new Promise((resolve) => {
      const answers = new Map<number, boolean>();
      const requests: number[] = [];
      let grace: NodeJS.Timeout | undefined;
      const finish = (silent: number[]) => {
        clearTimeout(deadline);
        clearTimeout(grace);
        for (const requestId of requests) this.flushes.delete(requestId);
        resolve({ changed: windowIds.filter((id) => answers.get(id)), silent });
      };
      const deadline = setTimeout(() => finish(windowIds.filter((id) => !answers.has(id))), this.options.timeoutMs);
      for (const windowId of windowIds) {
        const requestId = ++this.counter;
        requests.push(requestId);
        const done = (unsubmitted: boolean) => {
          answers.set(windowId, unsubmitted);
          if (answers.size === windowIds.length) finish([]);
          else if (unsubmitted) grace ??= setTimeout(() => finish([]), CHANGES_GRACE_MS);
        };
        this.flushes.set(requestId, { windowId, done });
      }
      const modes = windowIds.map(tables);
      windowIds.forEach((windowId, i) => {
        const mode = modes[i];
        this.options.emit(windowId, 'editor.flushRequest', { requestId: requests[i], ...(mode ? { tables: mode } : {}) });
      });
    });
  }

  /** Lässt ein Fenster nach seinen offenen Änderungen fragen; eine schon offene Frage gilt für alle, die auf sie warten. */
  ask(windowId: number, reason: CloseReason): Promise<CloseAnswer> {
    const open = this.questions.get(windowId);
    if (open) {
      // Zum Schliessen kommt „Exit“ dazu: Die Antwort beendet jetzt ganz Codium, und das soll die Frage auch sagen.
      if (reason === 'exit') open.reason = 'exit';
      open.send();
      return open.answer;
    }
    const requestId = ++this.counter;
    let timer: NodeJS.Timeout | undefined;
    let resolve!: (answer: CloseAnswer) => void;
    const answer = new Promise<CloseAnswer>((r) => (resolve = r));
    const question: Question = {
      requestId,
      reason,
      answer,
      settle: (value) => {
        clearTimeout(timer);
        this.questions.delete(windowId);
        resolve(value);
      },
      send: () => {
        clearTimeout(timer);
        timer = setTimeout(() => question.settle('unresponsive'), this.options.timeoutMs);
        this.options.emit(windowId, 'window.confirmClose', { requestId, reason: question.reason });
      },
      confirmed: () => {
        clearTimeout(timer);
        this.options.show(windowId);
      },
    };
    this.questions.set(windowId, question);
    question.send();
    return answer;
  }

  isAsking(windowId: number): boolean {
    return this.questions.has(windowId);
  }

  /** Ein Fenster, das gerade fragt. */
  get askingWindow(): number | undefined {
    return this.questions.keys().next().value;
  }

  /** Der Nutzer versucht es noch einmal: Fenster mit offener Frage müssen bestätigen, dass sie noch fragen. */
  remind(windowId?: number): void {
    for (const [id, question] of this.questions) if (windowId === undefined || id === windowId) question.send();
  }

  /** Antwort auf das Speichern; aus einem fremden Fenster zählt sie nicht. */
  flushed(windowId: number, requestId: unknown, unsubmitted: boolean): void {
    const flush = typeof requestId === 'number' ? this.flushes.get(requestId) : undefined;
    if (flush?.windowId === windowId) flush.done(unsubmitted);
  }

  /** Antwort auf eine Frage; eine verspätete oder eine aus einem fremden Fenster zählt nicht. */
  answered(windowId: number, requestId: unknown, answer: unknown): void {
    const question = this.questions.get(windowId);
    if (!question || question.requestId !== requestId) return;
    if (answer === 'asking') question.confirmed();
    else if (answer === 'close' || answer === 'cancel') question.settle(answer);
  }

  /** Das Fenster ist zu: Niemand wartet mehr auf seine Antworten. */
  windowClosed(windowId: number): void {
    this.questions.get(windowId)?.settle('close');
    for (const flush of [...this.flushes.values()]) if (flush.windowId === windowId) flush.done(false);
  }

  /** Codium endet ohne Rückfrage (etwa beim Abmelden von Windows): Offene Fragen halten nichts mehr auf. */
  stopAsking(): void {
    for (const question of [...this.questions.values()]) question.settle('close');
  }
}

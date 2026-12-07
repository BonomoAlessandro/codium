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
   * Lässt Fenster gleichzeitig ihre Tabs speichern, jedes höchstens bis zur Frist. Liefert die Fenster mit offenen
   * Änderungen in Tabellen, in der Reihenfolge von `windowIds`; geachtet wird darauf nur, wo `askAboutTables` es sagt.
   */
  async flush(windowIds: readonly number[], askAboutTables: (windowId: number) => boolean): Promise<number[]> {
    const unsubmitted = await Promise.all(
      windowIds.map(
        (windowId) =>
          new Promise<boolean>((resolve) => {
            const requestId = ++this.counter;
            const done = (result: boolean) => {
              clearTimeout(timer);
              this.flushes.delete(requestId);
              resolve(result);
            };
            const timer = setTimeout(() => done(false), this.options.timeoutMs);
            this.flushes.set(requestId, { windowId, done });
            this.options.emit(windowId, 'editor.flushRequest', { requestId, ...(askAboutTables(windowId) ? { askAboutTables: true } : {}) });
          }),
      ),
    );
    return windowIds.filter((_, i) => unsubmitted[i]);
  }

  /** Lässt ein Fenster nach seinen offenen Änderungen fragen; eine schon offene Frage gilt für alle, die auf sie warten. */
  ask(windowId: number, reason: CloseReason): Promise<CloseAnswer> {
    const open = this.questions.get(windowId);
    if (open) {
      open.send();
      return open.answer;
    }
    const requestId = ++this.counter;
    let timer: NodeJS.Timeout | undefined;
    let resolve!: (answer: CloseAnswer) => void;
    const answer = new Promise<CloseAnswer>((r) => (resolve = r));
    const question: Question = {
      requestId,
      answer,
      settle: (value) => {
        clearTimeout(timer);
        this.questions.delete(windowId);
        resolve(value);
      },
      send: () => {
        clearTimeout(timer);
        timer = setTimeout(() => question.settle('unresponsive'), this.options.timeoutMs);
        this.options.emit(windowId, 'window.confirmClose', { requestId, reason });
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

  get anyAsking(): boolean {
    return this.questions.size > 0;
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

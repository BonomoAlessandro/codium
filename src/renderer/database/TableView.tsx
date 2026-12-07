// Tabelleninhalt als Tab im Code-Bereich (Ticket 21): Seiten zu 500 Zeilen, Sortieren und Filtern in der Datenbank,
// Bearbeiten mit Änderungssatz (geänderte Zellen markiert, neue Zeilen, durchgestrichene gelöschte), „Submit“
// (Ctrl + Enter) in einer Transaktion und „Revert“. Views und Tabellen ohne Primärschlüssel sind schreibgeschützt.
//
// Lange Werte (Ticket 37): Die Seite bringt von jedem Wert höchstens `DB_CELL_PREFIX` Zeichen; eine gekürzte Zelle trägt
// eine Marke. Doppelklick, Shift + Enter (wie „Open in Value Editor“ in IntelliJ) und „Open Editor“ öffnen das grosse
// Feld, das den vollständigen Wert nachlädt (`db.cellValue`). In der Zeile lässt sich ein langer Wert nicht bearbeiten.
// Zum Speichern einer gekürzten Zelle prüft der Kern den Hash des vollständigen Werts statt des geladenen Anfangs.
//
// Die Zeilen sind eigene, memoisierte Komponenten: Beim Tippen in einer Zelle zeichnet nur ihre Zeile neu.

import { memo, useCallback, useEffect, useMemo, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { DB_CELL_PREFIX, type CodiumApi, type DbCellValue, type DbChangeSet, type DbRowsPage, type DbSort, type DbTableColumn, type DbTableInfo, type DbValue } from '../../shared/types';
import { EDITOR_FONT_FAMILY, monaco } from '../editor/monaco';
import { errorText } from '../errors';
import type { Notify } from '../Notices';
import { isTopDialog, keepFocusInside, useAsk } from '../popup/Dialogs';
import { Menu, type MenuEntry } from '../popup/Menu';

const PAGE = 500;

export interface TableSpec {
  connectionId: string;
  connectionName: string;
  schema: string;
  table: string;
}

interface TableViewProps {
  api: CodiumApi;
  notify: Notify;
  spec: TableSpec;
  /**
   * Meldet offene Änderungen, auch eine begonnene Eingabe in einer Zelle oder im grossen Feld (für die Rückfrage beim
   * Schliessen des Tabs, des Fensters und beim Beenden).
   */
  onDirtyChange: (dirty: boolean) => void;
  /** Der Nutzer hat etwas geändert (getippt, gelöscht, hinzugefügt); eine Zustimmung zum Verwerfen galt nur für vorher. */
  onInput: () => void;
}

/** Offene Änderungen: geänderte Zellen geladener Zeilen, gelöschte geladene Zeilen, neue Zeilen. */
interface Changes {
  edits: ReadonlyMap<number, ReadonlyMap<number, DbValue>>;
  deleted: ReadonlySet<number>;
  added: ReadonlyArray<ReadonlyMap<number, DbValue>>;
  /** Gelöschte neue Zeilen (Index in `added`). */
  addedDeleted: ReadonlySet<number>;
}

const NO_CHANGES: Changes = { edits: new Map(), deleted: new Set(), added: [], addedDeleted: new Set() };

function isDirty(c: Changes): boolean {
  return c.edits.size > 0 || c.deleted.size > 0 || c.added.some((_, i) => !c.addedDeleted.has(i));
}

/** Der vollständige Wert einer gekürzten Zelle, soweit geladen (Ticket 37). */
type FullValue = { state: 'loading' } | ({ state: 'ready' } & DbCellValue) | { state: 'error'; message: string };
type ReadyValue = Extract<FullValue, { state: 'ready' }>;

const cellKey = (row: number, col: number) => `${row}:${col}`;

/** Ob ein geänderter oder neuer Wert lang ist: Er wird gekürzt gezeigt und nur im grossen Feld bearbeitet. Geladene,
 *  unveränderte Werte sind lang, wenn die Seite sie gekürzt hat (der Kern zählt Zeichen, JavaScript UTF-16-Einheiten). */
const isLongText = (value: DbValue): value is string => value !== null && value.length > DB_CELL_PREFIX;

export function TableView({ api, notify, spec, onDirtyChange, onInput }: TableViewProps) {
  const [info, setInfo] = useState<DbTableInfo | null>(null);
  const [page, setPage] = useState<DbRowsPage | null>(null);
  const [offset, setOffset] = useState(0);
  const [sort, setSort] = useState<DbSort | null>(null);
  const [filterInput, setFilterInput] = useState('');
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changes, setChangesState] = useState<Changes>(NO_CHANGES);
  /** Der Änderungssatz sofort (nicht erst nach dem nächsten Zeichnen): „Submit“ direkt nach einer Eingabe (Review). */
  const changesRef = useRef<Changes>(NO_CHANGES);
  const setChanges = (next: Changes | ((c: Changes) => Changes)) => {
    const value = typeof next === 'function' ? next(changesRef.current) : next;
    changesRef.current = value;
    setChangesState(value);
  };
  /** Vollständige Werte gekürzter Zellen der geladenen Seite; mit jeder neuen Seite leer. */
  const [full, setFullState] = useState<ReadonlyMap<string, FullValue>>(new Map());
  const fullRef = useRef<ReadonlyMap<string, FullValue>>(full);
  const setFull = (key: string, value: FullValue) => {
    const next = new Map(fullRef.current);
    next.set(key, value);
    fullRef.current = next;
    setFullState(next);
  };
  /** Laufende Anfragen nach vollständigen Werten, damit eine Zelle nur einmal geladen wird. */
  const pendingFull = useRef(new Map<string, Promise<ReadyValue>>());
  /** Die zuletzt geladene Seite, sofort (nicht erst nach dem Zeichnen): Eine Anfrage, die mit den Werten einer
   *  früheren Seite gestellt wurde, gilt nicht für die neue (Review). */
  const pageRef = useRef<DbRowsPage | null>(null);
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null);
  /** `touched`: Der Nutzer hat getippt; nur dann wird übernommen (sonst würde aus NULL ein leerer Text; Review). */
  const [editing, setEditing] = useState<{ row: number; col: number; value: string; touched: boolean } | null>(null);
  /** Escape bricht ab; das Verlassen des Felds danach übernimmt nichts. */
  const editAborted = useRef(false);
  /** Erneutes Laden mit demselben Filter (etwa nach einem Fehler). */
  const [reloadTick, setReloadTick] = useState(0);
  const [menu, setMenu] = useState<{ x: number; y: number; row: number; col: number } | null>(null);
  const [bigEditor, setBigEditor] = useState<{ row: number; col: number } | null>(null);
  const ask = useAsk();
  const gridRef = useRef<HTMLDivElement>(null);
  const request = useRef(0);

  const dirty = isDirty(changes);
  const onDirtyRef = useRef(onDirtyChange);
  onDirtyRef.current = onDirtyChange;
  /** Im grossen Feld steht Text, der noch nicht mit „OK“ übernommen ist. */
  const [bigEditorTouched, setBigEditorTouched] = useState(false);
  // Alt + F4 und das Kreuz des Fensters nehmen der Zelle nicht den Fokus; ihre Eingabe ginge sonst ohne Rückfrage
  // verloren (Ticket 38).
  const pending = dirty || editing?.touched === true || (bigEditor !== null && bigEditorTouched);
  useEffect(() => onDirtyRef.current(pending), [pending]);
  useEffect(() => () => onDirtyRef.current(false), []);

  const params = { id: spec.connectionId, schema: spec.schema, table: spec.table };

  /** Lädt Aufbau und Seite; Fehler (etwa ein ungültiger Filter) zeigt die Ansicht mit der Meldung der Datenbank. */
  const load = useCallback(
    async (next: { offset: number; sort: DbSort | null; filter: string }) => {
      const id = ++request.current;
      setLoading(true);
      try {
        const [tableInfo, rows] = await Promise.all([
          api.request('db.tableInfo', params),
          api.request('db.tableRows', { ...params, offset: next.offset, ...(next.sort ? { sort: next.sort } : {}), ...(next.filter.trim() ? { filter: next.filter } : {}) }),
        ]);
        if (id !== request.current) return;
        // Eine neue Seite: Vollständige Werte der alten gelten nicht mehr, späte Antworten auch nicht, und Auswahl, Menü
        // und grosses Feld zeigten womöglich auf Zeilen, die es nicht mehr gibt (Review).
        pageRef.current = rows;
        pendingFull.current.clear();
        fullRef.current = new Map();
        setFullState(fullRef.current);
        setBigEditor(null);
        setMenu(null);
        setSelected(null);
        setInfo(tableInfo);
        setPage(rows);
        setError(null);
      } catch (err) {
        if (id !== request.current) return;
        setError(errorText(err));
        setPage(null);
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, spec.connectionId, spec.schema, spec.table],
  );

  useEffect(() => {
    void load({ offset, sort, filter });
  }, [load, offset, sort, filter, reloadTick]);

  /** Mit offenen Änderungen erst fragen (Seite, Sortierung, Filter). */
  const confirmDiscard = async (): Promise<boolean> => {
    if (!dirty) return true;
    const choice = await ask({
      title: 'Unsaved Changes',
      message: `${spec.schema}.${spec.table} has changes that are not submitted. Discard them?`,
      buttons: [
        { id: 'discard', label: 'Discard' },
        { id: 'cancel', label: 'Cancel', primary: true },
      ],
    });
    if (choice !== 'discard') return false;
    setChanges(NO_CHANGES);
    setEditing(null);
    return true;
  };

  const go = async (apply: () => void) => {
    if (!(await confirmDiscard())) return;
    setSelected(null);
    apply();
  };

  const readOnly = info?.readOnlyReason !== undefined;
  const columns = info?.columns ?? [];
  const loaded = page?.rows ?? [];
  const rowCount = loaded.length + changes.added.length;

  /** Gekürzte Zellen je Zeile: Spalte und volle Länge. */
  const truncated = useMemo(() => {
    const byRow = new Map<number, Map<number, number>>();
    for (const t of page?.truncated ?? []) {
      let cells = byRow.get(t.row);
      if (!cells) byRow.set(t.row, (cells = new Map()));
      cells.set(t.column, t.length);
    }
    return byRow;
  }, [page]);

  const valueAt = (row: number, col: number): DbValue => {
    if (row >= loaded.length) {
      const added = changes.added[row - loaded.length];
      return added?.has(col) ? (added.get(col) ?? null) : '';
    }
    const edited = changes.edits.get(row);
    if (edited?.has(col)) return edited.get(col) ?? null;
    return loaded[row][col];
  };
  const isDeleted = (row: number) => (row >= loaded.length ? changes.addedDeleted.has(row - loaded.length) : changes.deleted.has(row));
  const isEdited = (row: number, col: number) => row < loaded.length && changes.edits.get(row)?.has(col) === true;
  /** Ob die Zelle beim Laden gekürzt wurde (der geladene Wert ist dann nur ihr Anfang). */
  const isTruncated = (row: number, col: number) => row < loaded.length && truncated.get(row)?.has(col) === true;
  /** Ob die Zelle gerade gekürzt gezeigt wird: gekürzt geladen und unverändert, oder ein langer geänderter oder neuer Wert. */
  const isLong = (row: number, col: number) =>
    row < loaded.length && !isEdited(row, col) ? isTruncated(row, col) : isLongText(valueAt(row, col));
  // Nicht während des Ladens: Die Änderungen hängen an der Zeile der Seite; eine neue Seite trüge sonst fremde Zeilen.
  const canEdit = (col: number) => !readOnly && !saving && !loading && columns[col] !== undefined && !columns[col].binary;

  /** Der ursprüngliche Wert einer geladenen Zelle; bei einer gekürzten der vollständige, sobald geladen. */
  const originalAt = (row: number, col: number): DbValue | undefined => {
    if (!isTruncated(row, col)) return loaded[row][col];
    const known = fullRef.current.get(cellKey(row, col));
    return known?.state === 'ready' ? known.value : undefined;
  };

  /** Lädt den vollständigen Wert einer gekürzten Zelle (einmal je Zelle und Seite). */
  const ensureFull = (row: number, col: number): Promise<ReadyValue> => {
    // Die Werte der Zeile stammen aus der gezeichneten Seite; ist schon eine neuere geladen, gilt die Anfrage nicht.
    const forPage = page;
    const current = () => forPage !== null && pageRef.current === forPage;
    if (!current()) return Promise.reject(new Error('The page was reloaded. Try again.'));
    const key = cellKey(row, col);
    const known = fullRef.current.get(key);
    if (known?.state === 'ready') return Promise.resolve(known);
    const running = pendingFull.current.get(key);
    if (running) return running;
    const rowValues = Object.fromEntries(columns.map((c, i) => [c.name, loaded[row][i]]));
    const lengths = Object.fromEntries([...(truncated.get(row) ?? [])].map(([i, length]) => [columns[i].name, length]));
    setFull(key, { state: 'loading' });
    const fetching = api.request('db.cellValue', { ...params, column: columns[col].name, row: rowValues, truncated: lengths }).then(
      (result) => {
        const ready: ReadyValue = { state: 'ready', ...result };
        if (current()) {
          pendingFull.current.delete(key);
          setFull(key, ready);
        }
        return ready;
      },
      (err: unknown) => {
        if (current()) {
          pendingFull.current.delete(key);
          setFull(key, { state: 'error', message: errorText(err) });
        }
        throw err;
      },
    );
    pendingFull.current.set(key, fetching);
    return fetching;
  };

  /** Das grosse Feld für eine Zelle; eine gekürzte lädt dabei ihren vollständigen Wert. */
  const openBig = (row: number, col: number) => {
    // Eine Auswahl auf einer Zeile, die es nicht mehr gibt (etwa nach „Revert“), öffnet nichts (Review).
    if (row < 0 || row >= rowCount || !columns[col] || columns[col].binary) return;
    setBigEditorTouched(false);
    setBigEditor({ row, col });
    if (isTruncated(row, col) && !isEdited(row, col)) ensureFull(row, col).catch(() => {});
  };

  const setCell = (row: number, col: number, value: DbValue) => {
    setChanges((c) => {
      if (row >= loaded.length) {
        const added = [...c.added];
        const cells = new Map(added[row - loaded.length]);
        // In neuen Zeilen heisst ein leerer Text „nicht gesetzt“ (Standardwert greift); NULL bleibt gesetzt.
        if (value === '') cells.delete(col);
        else cells.set(col, value);
        added[row - loaded.length] = cells;
        return { ...c, added };
      }
      const edits = new Map(c.edits);
      const cells = new Map(edits.get(row) ?? []);
      // Zurück auf den ursprünglichen Wert: keine Änderung mehr.
      if (value === originalAt(row, col)) cells.delete(col);
      else cells.set(col, value);
      if (cells.size === 0) edits.delete(row);
      else edits.set(row, cells);
      return { ...c, edits };
    });
  };

  /** „Set NULL“: Bei einer gekürzten Zelle braucht der Änderungssatz erst den Hash ihres vollständigen Werts. */
  const setNull = (row: number, col: number) => {
    onInput();
    if (!isTruncated(row, col) || originalAt(row, col) !== undefined) {
      setCell(row, col, null);
      return;
    }
    const forPage = page;
    ensureFull(row, col).then(
      () => {
        if (pageRef.current === forPage) setCell(row, col, null);
      },
      (err: unknown) => notify({ level: 'error', text: errorText(err) }),
    );
  };

  const addRow = () => {
    if (readOnly || saving || loading) return;
    onInput();
    setChanges((c) => ({ ...c, added: [...c.added, new Map()] }));
    setSelected({ row: rowCount, col: 0 });
    window.setTimeout(() => gridRef.current?.scrollTo({ top: gridRef.current.scrollHeight }), 0);
  };

  const toggleDelete = (row: number) => {
    if (readOnly || saving || loading) return;
    onInput();
    setChanges((c) => {
      if (row >= loaded.length) {
        const set = new Set(c.addedDeleted);
        const i = row - loaded.length;
        if (set.has(i)) set.delete(i);
        else set.add(i);
        return { ...c, addedDeleted: set };
      }
      const set = new Set(c.deleted);
      if (set.has(row)) set.delete(row);
      else set.add(row);
      return { ...c, deleted: set };
    });
  };

  const changeSet = (changes: Changes): DbChangeSet => {
    const name = (col: number) => columns[col].name;
    const keyOf = (row: number) => Object.fromEntries((info?.primaryKey ?? []).map((k) => [k, loaded[row][columns.findIndex((c) => c.name === k)]]));
    const updates: DbChangeSet['updates'] = [];
    for (const [row, cells] of changes.edits) {
      if (changes.deleted.has(row)) continue;
      const original: Record<string, DbValue> = {};
      const originalHashes: Record<string, string> = {};
      for (const col of cells.keys()) {
        if (!isTruncated(row, col)) {
          original[name(col)] = loaded[row][col];
          continue;
        }
        // Gekürzt geladen: Der Kern vergleicht den Hash des vollständigen Werts, nie den Anfang.
        const known = fullRef.current.get(cellKey(row, col));
        if (known?.state !== 'ready') throw new Error(`The full value of ${name(col)} in row ${offset + row + 1} is not loaded.`);
        originalHashes[name(col)] = known.hash;
      }
      updates.push({
        key: keyOf(row),
        original,
        ...(Object.keys(originalHashes).length > 0 ? { originalHashes } : {}),
        values: Object.fromEntries([...cells].map(([col, value]) => [name(col), value])),
      });
    }
    return {
      updates,
      inserts: changes.added.filter((_, i) => !changes.addedDeleted.has(i)).map((cells) => ({ values: Object.fromEntries([...cells].map(([col, value]) => [name(col), value])) })),
      deletes: [...changes.deleted].map((row) => ({ key: keyOf(row) })),
    };
  };

  const submit = async () => {
    const current = changesRef.current;
    if (!isDirty(current) || readOnly || saving) return;
    setEditing(null);
    setSaving(true);
    try {
      await api.request('db.submitChanges', { ...params, changes: changeSet(current) });
      setChanges(NO_CHANGES);
      notify({ level: 'success', text: `Saved changes to ${spec.schema}.${spec.table}.` });
      await load({ offset, sort, filter });
    } catch (err) {
      // Zurückgerollt; der Änderungssatz bleibt offen, zum Korrigieren und erneuten Speichern.
      notify({ level: 'error', text: errorText(err) });
    } finally {
      setSaving(false);
    }
  };

  const revert = () => {
    setChanges(NO_CHANGES);
    setEditing(null);
    // Neue Zeilen fallen weg: Eine Auswahl darauf gilt nicht mehr (Review).
    setSelected((s) => (s && s.row < loaded.length ? s : null));
    setMenu(null);
  };

  /** `refocus`: danach weiter in der Tabelle; nicht, wenn etwas anderes den Fokus genommen hat (etwa eine Rückfrage). */
  const commitEdit = (refocus = true) => {
    if (!editing) return;
    if (editing.touched) setCell(editing.row, editing.col, editing.value);
    setEditing(null);
    if (refocus) gridRef.current?.focus();
  };

  const startEdit = (row: number, col: number) => {
    if (!columns[col] || columns[col].binary) return;
    const value = valueAt(row, col);
    // Lange Werte nur im grossen Feld, mit dem vollständigen Wert (Ticket 37), auch in schreibgeschützten Tabellen und
    // gelöschten Zeilen zum Lesen. Mehrzeilige ebenso: Ein einzeiliges Feld verlöre die Zeilenumbrüche (Review).
    if (isLong(row, col) || (value !== null && /[\r\n]/.test(value) && !isDeleted(row))) {
      openBig(row, col);
      return;
    }
    if (!canEdit(col) || isDeleted(row)) return;
    editAborted.current = false;
    setEditing({ row, col, value: value ?? '', touched: false });
  };

  const cycleSort = (column: string) =>
    void go(() => {
      setOffset(0);
      setSort((s) => (s?.column !== column ? { column, direction: 'asc' } : s.direction === 'asc' ? { column, direction: 'desc' } : null));
    });

  const menuEntries = (row: number, col: number): MenuEntry[] => {
    const column = columns[col];
    return [
      { kind: 'item', label: 'Set NULL', // Auch bei NOT NULL: Die Datenbank lehnt es dann mit ihrer Meldung ab.
        disabled: !canEdit(col) || isDeleted(row), run: () => setNull(row, col) },
      { kind: 'item', label: 'Open Editor', disabled: !column || column.binary, run: () => openBig(row, col) },
      { kind: 'separator' },
      { kind: 'item', label: isDeleted(row) ? 'Restore Row' : 'Delete Row', disabled: readOnly || saving, run: () => toggleDelete(row) },
    ];
  };

  // Die Zeilen bekommen gleichbleibende Handler, die stets den aktuellen Stand sehen: So zeichnet eine Zeile nur neu,
  // wenn sich ihre eigenen Werte, ihre Auswahl oder ihre Eingabe ändern.
  const handlersRef = useRef<CellHandlers>(null!);
  handlersRef.current = {
    mouseDown: (row, col, e) => {
      if (e.button === 0 || e.button === 2) setSelected({ row, col });
    },
    doubleClick: (row, col) => startEdit(row, col),
    contextMenu: (row, col, e) => {
      e.preventDefault();
      setMenu({ x: e.clientX, y: e.clientY, row, col });
    },
    editChange: (value) => {
      onInput();
      setEditing((current) => (current ? { ...current, value, touched: true } : current));
    },
    editBlur: (e) => {
      // Eine Rückfrage nimmt nur vorübergehend den Fokus: Die Eingabe bleibt stehen, und „Cancel“ führt zu ihr zurück.
      if (e.relatedTarget instanceof Element && e.relatedTarget.closest('[aria-modal="true"]')) return;
      if (editAborted.current) editAborted.current = false;
      else commitEdit(e.relatedTarget === null);
    },
    editKeyDown: (e) => {
      if (e.key === 'Enter' && !e.ctrlKey) {
        e.preventDefault();
        commitEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        editAborted.current = true;
        setEditing(null);
        gridRef.current?.focus();
      }
    },
  };
  const handlers = useMemo<CellHandlers>(
    () => ({
      mouseDown: (row, col, e) => handlersRef.current.mouseDown(row, col, e),
      doubleClick: (row, col) => handlersRef.current.doubleClick(row, col),
      contextMenu: (row, col, e) => handlersRef.current.contextMenu(row, col, e),
      editChange: (value) => handlersRef.current.editChange(value),
      editBlur: (e) => handlersRef.current.editBlur(e),
      editKeyDown: (e) => handlersRef.current.editKeyDown(e),
    }),
    [],
  );

  const firstRow = offset + 1;
  const lastRow = offset + loaded.length;

  /** Was das grosse Feld zeigt: den Wert, oder bei einer gekürzten Zelle den Stand des Nachladens. */
  const bigSource = (row: number, col: number): FullValue | { state: 'ready'; value: DbValue } =>
    !isTruncated(row, col) || isEdited(row, col) ? { state: 'ready', value: valueAt(row, col) } : (full.get(cellKey(row, col)) ?? { state: 'loading' });

  return (
    <div
      className="table-view"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.ctrlKey) {
          e.preventDefault();
          e.stopPropagation();
          if (editing) commitEdit();
          void submit();
        }
      }}
    >
      <div className="table-toolbar" role="toolbar" aria-label="Table">
        <button type="button" disabled={offset === 0 || loading} onClick={() => void go(() => setOffset((o) => Math.max(0, o - PAGE)))}>
          Previous
        </button>
        <button type="button" disabled={!page?.hasMore || loading} onClick={() => void go(() => setOffset((o) => o + PAGE))}>
          Next
        </button>
        <span className="table-range" aria-label="Rows">
          {loaded.length === 0 ? 'No rows' : `Rows ${firstRow}–${lastRow}`}
        </span>
        <form
          className="table-filter"
          onSubmit={(e) => {
            e.preventDefault();
            void go(() => {
              setOffset(0);
              setFilter(filterInput);
              // Derselbe Filter noch einmal (etwa nach einem Fehler): trotzdem neu laden.
              setReloadTick((t) => t + 1);
            });
          }}
        >
          <span className="table-filter-label">WHERE</span>
          <input aria-label="Filter" spellCheck={false} placeholder="status = 'active'" value={filterInput} onChange={(e) => setFilterInput(e.target.value)} />
        </form>
        <span className="table-toolbar-spacer" />
        <button type="button" disabled={readOnly || saving || !info} onClick={addRow}>
          Add Row
        </button>
        <button type="button" disabled={readOnly || saving || selected === null} onClick={() => selected && toggleDelete(selected.row)}>
          Delete Row
        </button>
        <button type="button" disabled={!dirty || saving} onClick={revert}>
          Revert
        </button>
        <button type="button" className="button-primary" disabled={!dirty || readOnly || saving} title="Ctrl+Enter" onClick={() => void submit()}>
          Submit
        </button>
      </div>
      {info?.readOnlyReason && (
        <p className="table-readonly" role="note">
          Read-only: {info.readOnlyReason}
        </p>
      )}
      {error && (
        <p className="table-error" role="alert">
          {error}
        </p>
      )}
      <div
        ref={gridRef}
        className="table-grid"
        tabIndex={0}
        role="grid"
        aria-label={`${spec.schema}.${spec.table}`}
        aria-busy={loading || saving}
        onKeyDown={(e) => {
          // Shift + Enter auf der ausgewählten Zelle: das grosse Feld, wie „Open in Value Editor“ in IntelliJ.
          if (e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !editing && selected) {
            e.preventDefault();
            openBig(selected.row, selected.col);
          }
        }}
      >
        <table>
          <thead>
            <tr>
              <th className="table-rownum" />
              {columns.map((c) => (
                <th key={c.name} title={`${c.type}${c.primaryKey ? ', primary key' : ''}`}>
                  <button type="button" className="table-sort" onClick={() => cycleSort(c.name)} aria-sort={sort?.column === c.name ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
                    {c.name}
                    {sort?.column === c.name ? (sort.direction === 'asc' ? ' ▲' : ' ▼') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rowCount }, (_, row) => {
              const isAdded = row >= loaded.length;
              return (
                <TableRow
                  key={row}
                  row={row}
                  label={isAdded ? '+' : String(offset + row + 1)}
                  columns={columns}
                  loaded={isAdded ? undefined : loaded[row]}
                  added={isAdded ? changes.added[row - loaded.length] : undefined}
                  edits={isAdded ? undefined : changes.edits.get(row)}
                  truncated={isAdded ? undefined : truncated.get(row)}
                  deleted={isDeleted(row)}
                  selectedCol={selected?.row === row ? selected.col : null}
                  editing={editing?.row === row ? editing : null}
                  handlers={handlers}
                />
              );
            })}
          </tbody>
        </table>
      </div>
      {menu && <Menu label="Cell" entries={menuEntries(menu.row, menu.col)} anchor={{ x: menu.x, y: menu.y }} onClose={() => setMenu(null)} />}
      {bigEditor &&
        columns[bigEditor.col] &&
        (() => {
          const { row, col } = bigEditor;
          const title = `${columns[col].name} (${columns[col].type})`;
          const source = bigSource(row, col);
          // Nach dem Schliessen weiter in der Tabelle, etwa für das nächste Shift + Enter (Review).
          const close = () => {
            setBigEditor(null);
            gridRef.current?.focus();
          };
          if (source.state !== 'ready') {
            return <ValuePending title={title} message={source.state === 'error' ? source.message : null} onClose={close} />;
          }
          return (
            <ValueEditor
              title={title}
              value={source.value}
              json={columns[col].json}
              readOnly={!canEdit(col) || isDeleted(row)}
              onApply={(value) => setCell(row, col, value)}
              onTouchedChange={(touched) => {
                onInput();
                setBigEditorTouched(touched);
              }}
              onClose={close}
            />
          );
        })()}
    </div>
  );
}

/** Ereignisse einer Zelle, gleichbleibend für alle Zeilen (die Zeilen sind memoisiert). */
interface CellHandlers {
  mouseDown(row: number, col: number, e: ReactMouseEvent): void;
  doubleClick(row: number, col: number): void;
  contextMenu(row: number, col: number, e: ReactMouseEvent): void;
  editChange(value: string): void;
  editBlur(e: ReactFocusEvent): void;
  editKeyDown(e: ReactKeyboardEvent<HTMLInputElement>): void;
}

interface TableRowProps {
  row: number;
  /** Die Nummer in der Tabelle, bei neuen Zeilen „+“. */
  label: string;
  columns: readonly DbTableColumn[];
  /** Die geladenen Werte; fehlt bei neuen Zeilen. */
  loaded: readonly DbValue[] | undefined;
  /** Die Zellen einer neuen Zeile. */
  added: ReadonlyMap<number, DbValue> | undefined;
  /** Geänderte Zellen einer geladenen Zeile. */
  edits: ReadonlyMap<number, DbValue> | undefined;
  /** Gekürzt geladene Zellen mit ihrer vollen Länge. */
  truncated: ReadonlyMap<number, number> | undefined;
  deleted: boolean;
  selectedCol: number | null;
  editing: { col: number; value: string } | null;
  handlers: CellHandlers;
}

/** Eine Zeile der Tabelle; zeichnet nur neu, wenn sich eine ihrer Angaben ändert. */
const TableRow = memo(function TableRow({ row, label, columns, loaded, added, edits, truncated, deleted, selectedCol, editing, handlers }: TableRowProps) {
  return (
    <tr className={`${deleted ? 'deleted' : ''}${loaded === undefined ? ' added' : ''}`} aria-label={`Row ${row + 1}`}>
      <td className="table-rownum">{label}</td>
      {columns.map((c, col) => {
        const changed = loaded === undefined ? added?.has(col) === true : edits?.has(col) === true;
        const value: DbValue = loaded === undefined ? (changed ? (added!.get(col) ?? null) : '') : changed ? (edits!.get(col) ?? null) : loaded[col];
        // Gekürzt geladen (und nicht geändert): die volle Länge; ein langer geänderter oder neuer Wert zählt mit seiner
        // eigenen. Ein geladener, ungekürzter Wert ist nie lang, auch wenn er in JavaScript mehr Einheiten hat (Review).
        const length = loaded !== undefined && !changed ? truncated?.get(col) : isLongText(value) ? value.length : undefined;
        const isSelected = selectedCol === col;
        return (
          <td
            key={c.name}
            role="gridcell"
            aria-label={`${c.name} ${row + 1}`}
            aria-selected={isSelected}
            className={`${changed ? 'changed' : ''}${isSelected ? ' selected' : ''}`}
            title={length !== undefined ? `${length.toLocaleString('en-US')} characters, shortened here. Double-click or press Shift+Enter to see the full value.` : undefined}
            onMouseDown={(e) => handlers.mouseDown(row, col, e)}
            onDoubleClick={() => handlers.doubleClick(row, col)}
            onContextMenu={(e) => handlers.contextMenu(row, col, e)}
          >
            {editing?.col === col ? (
              <input
                className="table-cell-input"
                autoFocus
                spellCheck={false}
                value={editing.value}
                onChange={(e) => handlers.editChange(e.target.value)}
                onBlur={(e) => handlers.editBlur(e)}
                onKeyDown={(e) => handlers.editKeyDown(e)}
              />
            ) : value === null ? (
              <span className="db-null">null</span>
            ) : c.binary && loaded !== undefined ? (
              <span className="db-binary">binary, {value} bytes</span>
            ) : length !== undefined && value !== null ? (
              <span className="db-long">
                <span className="db-long-text">{value.slice(0, DB_CELL_PREFIX)}</span>
                <span className="db-truncated" aria-hidden="true">
                  …
                </span>
              </span>
            ) : (
              value
            )}
          </td>
        );
      })}
    </tr>
  );
});

/** Das grosse Feld, solange der vollständige Wert lädt oder wenn er sich nicht laden lässt (Ticket 37). */
function ValuePending({ title, message, onClose }: { title: string; message: string | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopDialog(closeRef.current?.closest('[role="dialog"]') ?? null)) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
  return createPortal(
    <div className="dialog-overlay">
      <div role="dialog" aria-modal="true" aria-label={title} aria-busy={message === null} className="dialog value-editor" onKeyDown={(e) => e.stopPropagation()}>
        <div className="dialog-title">{title}</div>
        <div className="value-editor-host value-editor-pending">
          {message === null ? (
            <p className="value-editor-loading">Loading the full value…</p>
          ) : (
            <p className="value-editor-error" role="alert">
              {message}
            </p>
          )}
        </div>
        <div className="dialog-buttons">
          <button ref={closeRef} type="button" onClick={onClose}>
            {message === null ? 'Cancel' : 'Close'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** „Open Editor“: ein grösseres Feld für lange Texte und JSON (mit Farben). */
function ValueEditor({
  title,
  value,
  json,
  readOnly,
  onApply,
  onTouchedChange,
  onClose,
}: {
  title: string;
  value: DbValue;
  json: boolean;
  readOnly: boolean;
  onApply: (value: string) => void;
  /** Ob der Text vom geöffneten Wert abweicht. */
  onTouchedChange: (touched: boolean) => void;
  onClose: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const model = monaco.editor.createModel(value ?? '', json ? 'json' : 'plaintext');
    const editor = monaco.editor.create(hostRef.current!, {
      model,
      readOnly,
      automaticLayout: true,
      minimap: { enabled: false },
      fontFamily: EDITOR_FONT_FAMILY,
      wordWrap: 'on',
      scrollBeyondLastLine: false,
      ariaLabel: title,
    });
    editorRef.current = editor;
    editor.focus();
    // Über die Version statt den Text: Ein Wert von mehreren MB würde sonst bei jedem Tastendruck verglichen.
    const opened = model.getAlternativeVersionId();
    model.onDidChangeContent(() => onTouchedChange(model.getAlternativeVersionId() !== opened));
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isTopDialog(dialogRef.current)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'Tab' && dialogRef.current && !editor.hasTextFocus()) {
        keepFocusInside(e, dialogRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      editor.dispose();
      model.dispose();
    };
    // Nur beim Öffnen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div className="dialog-overlay">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="dialog value-editor"
        // Der Dialog liegt im React-Baum der Tabelle: Ctrl + Enter darf hier nicht „Submit“ auslösen (Review).
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="dialog-title">{title}</div>
        <div ref={hostRef} className="value-editor-host" />
        <div className="dialog-buttons">
          {!readOnly && (
            <button
              type="button"
              className="button-primary"
              onClick={() => {
                const text = editorRef.current?.getValue() ?? '';
                // Unverändert (auch ein NULL, das als leeres Feld erscheint): nichts übernehmen.
                if (text !== (value ?? '')) onApply(text);
                onClose();
              }}
            >
              OK
            </button>
          )}
          <button type="button" onClick={onClose}>
            {readOnly ? 'Close' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

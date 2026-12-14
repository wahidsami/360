import { speechGuidance } from './speechGuidance';

export interface TableNavigationMessages {
  rowMode: string;
  rowModeInstructions: string;
  exploreMode: string;
  exitExploreMode: string;
  rowPosition: (position: number, total: number, value: string) => string;
  emptyTable: string;
  cellValue: (column: string, value: string) => string;
}

let activeCleanup: (() => void) | null = null;

export function stopTableRowNavigation() {
  activeCleanup?.();
}

const cleanText = (value: string | null | undefined) => (value || '').replace(/\s+/g, ' ').trim();

function availableRows(table: HTMLTableElement) {
  return Array.from(table.tBodies).flatMap((body) => Array.from(body.rows)).filter((row) =>
    !row.closest('[hidden], [aria-hidden="true"], [inert]')
    && row.getAttribute('aria-hidden') !== 'true'
    && !row.querySelector('[role="status"], [role="alert"]')
    && !(row.cells.length === 1 && row.cells[0].colSpan > 1),
  );
}

function rowText(row: HTMLTableRowElement) {
  return Array.from(row.cells).map((cell) => cleanText(cell.innerText || cell.textContent)).filter(Boolean).join(', ');
}

/** Activates native-table row navigation only when requested from Semantic Browser. */
export function startTableRowNavigation(
  table: HTMLTableElement,
  language: string,
  messages: TableNavigationMessages,
) {
  activeCleanup?.();
  const rows = availableRows(table);
  if (!rows.length) {
    const status = document.createElement('div');
    status.className = 'sr-only';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = messages.emptyTable;
    table.after(status);
    const timer = window.setTimeout(() => status.remove(), 5000);
    if (speechGuidance.isSessionActive()) speechGuidance.announce(messages.emptyTable, language);
    const cleanup = () => {
      window.clearTimeout(timer);
      status.remove();
      if (activeCleanup === cleanup) activeCleanup = null;
    };
    activeCleanup = cleanup;
    return cleanup;
  }

  const description = document.createElement('span');
  const descriptionId = `table-navigation-${Math.random().toString(36).slice(2)}`;
  description.id = descriptionId;
  description.className = 'sr-only';
  description.textContent = messages.rowModeInstructions;
  table.after(description);
  const previousDescription = table.getAttribute('aria-describedby');
  table.setAttribute('aria-describedby', [previousDescription, descriptionId].filter(Boolean).join(' '));

  const liveRegion = document.createElement('div');
  liveRegion.className = 'sr-only';
  liveRegion.setAttribute('role', 'status');
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');
  table.after(liveRegion);

  let selected = rows[0];
  let selectedIndex = 0;
  let exploring = false;
  const rowTabIndices = new Map<HTMLTableRowElement, string | null>();
  const originalTabIndices = new Map<HTMLElement, string | null>();
  const addedFocusClasses = new Map<HTMLElement, string[]>();
  const focusClasses = ['focus-visible:outline', 'focus-visible:outline-2', 'focus-visible:outline-cyan-500', 'focus-visible:outline-offset-[-2px]'];
  const addFocusIndicator = (element: HTMLElement) => {
    if (addedFocusClasses.has(element)) return;
    const added = focusClasses.filter((className) => !element.classList.contains(className));
    added.forEach((className) => element.classList.add(className));
    addedFocusClasses.set(element, [...(addedFocusClasses.get(element) || []), ...added]);
  };
  const removeFocusIndicator = (element: HTMLElement) => {
    addedFocusClasses.get(element)?.forEach((className) => element.classList.remove(className));
    addedFocusClasses.delete(element);
  };
  const announce = (text: string) => {
    liveRegion.textContent = '';
    window.requestAnimationFrame(() => { liveRegion.textContent = text; });
    if (speechGuidance.isSessionActive()) speechGuidance.announce(text, language);
  };
  const selectRow = (row: HTMLTableRowElement, focus = true) => {
    const currentRows = availableRows(table);
    if (selected !== row && rowTabIndices.has(selected)) {
      const previousTabIndex = rowTabIndices.get(selected);
      if (previousTabIndex === null) selected.removeAttribute('tabindex');
      else selected.setAttribute('tabindex', previousTabIndex!);
      rowTabIndices.delete(selected);
      removeFocusIndicator(selected);
    }
    selected = row;
    selectedIndex = Math.max(0, currentRows.indexOf(row));
    if (!rowTabIndices.has(row)) rowTabIndices.set(row, row.getAttribute('tabindex'));
    row.setAttribute('tabindex', '0');
    addFocusIndicator(row);
    if (focus) row.focus();
    announce(`${messages.rowMode} ${messages.rowPosition(selectedIndex + 1, currentRows.length, rowText(row))}`);
  };
  const focusCell = (cell: HTMLTableCellElement) => {
    if (!originalTabIndices.has(cell)) originalTabIndices.set(cell, cell.getAttribute('tabindex'));
    cell.setAttribute('tabindex', '0');
    addFocusIndicator(cell);
    cell.focus();
    const cells = Array.from(selected.cells);
    const index = cells.indexOf(cell);
    const headers = Array.from(table.querySelectorAll<HTMLTableCellElement>('thead th, th[scope="col"]'));
    const header = cleanText(headers[index]?.innerText || headers[index]?.textContent) || `${index + 1}`;
    const value = cleanText(cell.innerText || cell.textContent);
    announce(messages.cellValue(header, value));
  };
  const restoreCellTabIndices = () => {
    originalTabIndices.forEach((previous, cell) => {
      if (previous === null) cell.removeAttribute('tabindex');
      else cell.setAttribute('tabindex', previous);
      removeFocusIndicator(cell);
    });
    originalTabIndices.clear();
  };
  const exitExploration = () => {
    if (!exploring) return;
    exploring = false;
    restoreCellTabIndices();
    if (selected.isConnected) selected.focus();
    announce(messages.exitExploreMode);
  };
  const explorationStops = () => Array.from(selected.cells).flatMap((cell) => [
    cell,
    ...Array.from(cell.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter((control) => !control.closest('[hidden], [aria-hidden="true"], [aria-disabled="true"], [inert]'))
      .filter((control) => !(control instanceof HTMLInputElement && control.type === 'hidden')),
  ]);
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !table.contains(target)) return;
    const row = target.closest('tbody tr') as HTMLTableRowElement | null;
    if (event.key === 'Escape' && exploring && row === selected) {
      event.preventDefault();
      event.stopPropagation();
      exitExploration();
      return;
    }
    if (exploring && row === selected && event.key === 'Tab') {
      const stops = explorationStops();
      const current = target.closest('a[href], button, input, select, textarea, [tabindex="0"]') || target;
      const index = stops.indexOf(current as HTMLElement);
      const nextIndex = index + (event.shiftKey ? -1 : 1);
      if (index >= 0 && nextIndex >= 0 && nextIndex < stops.length) {
        event.preventDefault();
        const next = stops[nextIndex];
        if (next instanceof HTMLTableCellElement) focusCell(next);
        else {
          next.focus();
          const cell = next.closest('td, th') as HTMLTableCellElement | null;
          if (cell) {
            const cellIndex = Array.from(selected.cells).indexOf(cell);
            const headers = Array.from(table.querySelectorAll<HTMLTableCellElement>('thead th, th[scope="col"]'));
            const header = cleanText(headers[cellIndex]?.innerText || headers[cellIndex]?.textContent) || `${cellIndex + 1}`;
            announce(messages.cellValue(header, cleanText(cell.innerText || cell.textContent)));
          }
        }
      }
      return;
    }
    if (!exploring && target === selected && row === selected) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const currentRows = availableRows(table);
        const index = currentRows.indexOf(selected);
        const next = currentRows[index + (event.key === 'ArrowDown' ? 1 : -1)];
        if (next) selectRow(next);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        exploring = true;
        announce(messages.exploreMode);
        const firstCell = Array.from(selected.cells).find((cell) => cleanText(cell.innerText || cell.textContent));
        if (firstCell) focusCell(firstCell);
      }
    }
  };
  table.addEventListener('keydown', onKeyDown);

  const observer = new MutationObserver(() => {
    if (!selected.isConnected) {
      const currentRows = availableRows(table);
      if (!currentRows.length) {
        exploring = false;
        restoreCellTabIndices();
        announce(messages.emptyTable);
        return;
      }
      const replacement = currentRows[Math.min(selectedIndex, currentRows.length - 1)];
      exploring = false;
      restoreCellTabIndices();
      selectRow(replacement, document.activeElement === table || document.activeElement === document.body);
    } else if (selectedIndex !== availableRows(table).indexOf(selected)) {
      selectedIndex = availableRows(table).indexOf(selected);
    }
  });
  observer.observe(table, { childList: true, subtree: true });

  const cleanup = () => {
    table.removeEventListener('keydown', onKeyDown);
    observer.disconnect();
    restoreCellTabIndices();
    rowTabIndices.forEach((previous, row) => {
      if (previous === null) row.removeAttribute('tabindex');
      else row.setAttribute('tabindex', previous);
      removeFocusIndicator(row);
    });
    if (previousDescription === null) table.removeAttribute('aria-describedby');
    else table.setAttribute('aria-describedby', previousDescription);
    description.remove();
    liveRegion.remove();
    if (activeCleanup === cleanup) activeCleanup = null;
  };
  activeCleanup = cleanup;
  selectRow(selected);
  return cleanup;
}

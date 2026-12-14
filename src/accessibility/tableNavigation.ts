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

interface TableController {
  enter: () => void;
  readSelection: (row?: HTMLTableRowElement, announce?: boolean) => string | null;
  moveSelection: (direction: -1 | 1, announce?: boolean) => string | null;
  refresh: () => void;
  update: (language: string, messages: TableNavigationMessages) => void;
  cleanup: () => void;
}

export interface TableNavigationRegistration {
  update: (language: string, messages: TableNavigationMessages) => void;
  cleanup: () => void;
}

const controllers = new Map<HTMLTableElement, TableController>();
const cleanText = (value: string | null | undefined) => (value || '').replace(/\s+/g, ' ').trim();

function availableRows(table: HTMLTableElement) {
  return Array.from(table.tBodies).flatMap((body) => Array.from(body.rows)).filter((row) =>
    isVisibleRow(row)
    && !row.querySelector('[role="status"], [role="alert"]')
    && !(row.cells.length === 1 && row.cells[0].colSpan > 1),
  );
}

function rowText(row: HTMLTableRowElement) {
  return Array.from(row.cells).map((cell) => cleanText(cell.innerText || cell.textContent)).filter(Boolean).join(', ');
}

function isVisibleRow(row: HTMLTableRowElement) {
  for (let element: HTMLElement | null = row; element; element = element.parentElement) {
    if (element.matches('[hidden], [aria-hidden="true"], [inert]')) return false;
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.contentVisibility === 'hidden') return false;
  }
  return true;
}

function createController(table: HTMLTableElement, initialLanguage: string, initialMessages: TableNavigationMessages): TableController {
  let language = initialLanguage;
  let messages = initialMessages;
  const description = document.createElement('span');
  const descriptionId = `table-navigation-${Math.random().toString(36).slice(2)}`;
  description.id = descriptionId;
  description.className = 'sr-only';
  description.textContent = messages.rowModeInstructions;
  table.after(description);
  const previousTableDescription = table.getAttribute('aria-describedby');
  table.setAttribute('aria-describedby', [previousTableDescription, descriptionId].filter(Boolean).join(' '));

  const liveRegion = document.createElement('div');
  liveRegion.className = 'sr-only';
  liveRegion.setAttribute('role', 'status');
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');
  table.after(liveRegion);

  let rows = availableRows(table);
  let selected = rows[0] || null;
  let selectedIndex = 0;
  let exploring = false;
  const originalTabIndices = new Map<HTMLTableRowElement, string | null>();
  const originalRowDescriptions = new Map<HTMLTableRowElement, string | null>();
  const originalCellTabIndices = new Map<HTMLTableCellElement, string | null>();

  const announce = (text: string) => {
    liveRegion.textContent = '';
    window.requestAnimationFrame(() => { if (liveRegion.isConnected) liveRegion.textContent = text; });
    if (speechGuidance.isAnnouncementEnabled()) speechGuidance.announceContext(text, language, undefined, 'tableExploration');
  };
  const announceRow = (row: HTMLTableRowElement) => {
    const currentRows = availableRows(table);
    const index = currentRows.indexOf(row);
    if (index < 0) return;
    announce(`${messages.rowMode} ${messages.rowPosition(index + 1, currentRows.length, rowText(row))}`);
  };
  const setRowDescription = (row: HTMLTableRowElement, enabled: boolean) => {
    if (!originalRowDescriptions.has(row)) originalRowDescriptions.set(row, row.getAttribute('aria-describedby'));
    if (enabled) {
      const original = originalRowDescriptions.get(row);
      row.setAttribute('aria-describedby', [original, descriptionId].filter(Boolean).join(' '));
    } else {
      const original = originalRowDescriptions.get(row);
      if (original === null) row.removeAttribute('aria-describedby');
      else if (original !== undefined) row.setAttribute('aria-describedby', original);
    }
  };
  const syncRows = () => {
    rows = availableRows(table);
    if (!rows.length) {
      selected = null;
      selectedIndex = 0;
      return;
    }
    if (!selected || !rows.includes(selected)) selected = rows[Math.min(selectedIndex, rows.length - 1)];
    selectedIndex = rows.indexOf(selected);
    rows.forEach((row) => {
      if (!originalTabIndices.has(row)) originalTabIndices.set(row, row.getAttribute('tabindex'));
      row.setAttribute('tabindex', row === selected ? '0' : '-1');
      setRowDescription(row, row === selected);
    });
    for (const oldRow of originalTabIndices.keys()) {
      if (!rows.includes(oldRow)) setRowDescription(oldRow, false);
    }
  };
  const setSelectedRow = (row: HTMLTableRowElement, focus: boolean) => {
    const currentRows = availableRows(table);
    if (!currentRows.includes(row)) return;
    selected = row;
    selectedIndex = currentRows.indexOf(row);
    syncRows();
    if (focus) row.focus();
  };
  const columnName = (cell: HTMLTableCellElement) => {
    const explicitHeaders = cleanText(cell.getAttribute('headers')).split(' ').filter(Boolean)
      .map((id) => cleanText(document.getElementById(id)?.textContent)).filter(Boolean);
    if (explicitHeaders.length) return explicitHeaders.join(', ');
    const headerCells = Array.from(table.querySelectorAll<HTMLTableCellElement>('thead tr:last-child th, th[scope="col"]'));
    const index = Array.from(cell.parentElement?.children || []).indexOf(cell);
    return cleanText(headerCells[index]?.innerText || headerCells[index]?.textContent) || `${index + 1}`;
  };
  const announceCell = (cell: HTMLTableCellElement) => {
    announce(messages.cellValue(columnName(cell), cleanText(cell.innerText || cell.textContent)));
  };
  const focusCell = (cell: HTMLTableCellElement) => {
    if (!originalCellTabIndices.has(cell)) originalCellTabIndices.set(cell, cell.getAttribute('tabindex'));
    cell.setAttribute('tabindex', '0');
    cell.focus();
    announceCell(cell);
  };
  const restoreCells = () => {
    originalCellTabIndices.forEach((previous, cell) => {
      if (previous === null) cell.removeAttribute('tabindex');
      else cell.setAttribute('tabindex', previous);
    });
    originalCellTabIndices.clear();
  };
  const focusSelectedRow = () => {
    if (!selected || !selected.isConnected) {
      announce(messages.emptyTable);
      return;
    }
    const alreadyFocused = document.activeElement === selected;
    selected.focus();
    if (alreadyFocused) announceRow(selected);
  };
  const exitExploration = () => {
    if (!exploring) return;
    exploring = false;
    restoreCells();
    if (selected?.isConnected) selected.focus();
    announce(`${messages.exitExploreMode} ${selected ? messages.rowPosition(rows.indexOf(selected) + 1, rows.length, rowText(selected)) : ''}`.trim());
  };
  const explorationStops = () => selected ? Array.from(selected.cells).flatMap((cell) => [
    cell,
    ...Array.from(cell.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter((control) => !control.closest('[hidden], [aria-hidden="true"], [aria-disabled="true"], [inert]'))
      .filter((control) => !(control instanceof HTMLInputElement && control.type === 'hidden')),
  ]) : [];

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const row = target.closest('tbody tr') as HTMLTableRowElement | null;
    if (!row || !availableRows(table).includes(row)) return;
    if (target === row) {
      if (row !== selected) setSelectedRow(row, false);
      row.setAttribute('data-table-navigation-row-focused', 'true');
      announceRow(row);
    }
  };
  const onFocusOut = (event: FocusEvent) => {
    const target = event.target;
    if (target instanceof HTMLTableRowElement) {
      target.removeAttribute('data-table-navigation-row-focused');
    }
    const next = event.relatedTarget;
    if (exploring && selected && !(next instanceof Node && selected.contains(next))) {
      exploring = false;
      restoreCells();
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !table.contains(target)) return;
    const row = target.closest('tbody tr') as HTMLTableRowElement | null;

    if (event.key === 'Escape' && exploring && row === selected) {
      if (target.closest('input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="grid"], [role="tree"], [role="slider"], [role="spinbutton"]')) return;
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
          const cell = next.closest('td, th');
          if (cell instanceof HTMLTableCellElement) announceCell(cell);
        }
      }
      return;
    }
    if (target === selected && row === selected && !exploring) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const currentRows = availableRows(table);
        const index = currentRows.indexOf(selected!);
        const next = currentRows[index + (event.key === 'ArrowDown' ? 1 : -1)];
        if (next) setSelectedRow(next, true);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        exploring = true;
        announce(messages.exploreMode);
        const firstCell = Array.from(selected!.cells).find((cell) => cleanText(cell.innerText || cell.textContent));
        if (firstCell) focusCell(firstCell);
      }
    }
  };
  table.addEventListener('focusin', onFocusIn);
  table.addEventListener('focusout', onFocusOut);
  table.addEventListener('keydown', onKeyDown);

  const refresh = () => {
    const activeWasInSelected = selected?.contains(document.activeElement) || document.activeElement === document.body;
    const oldIndex = selectedIndex;
    const newRows = availableRows(table);
    if (selected && !newRows.includes(selected)) {
      selected.removeAttribute('data-table-navigation-row-focused');
      exploring = false;
      restoreCells();
      selected = newRows[Math.min(oldIndex, newRows.length - 1)] || null;
      selectedIndex = selected ? newRows.indexOf(selected) : 0;
      syncRows();
      if (selected && activeWasInSelected) focusSelectedRow();
      else if (!selected) announce(messages.emptyTable);
      return;
    }
    syncRows();
  };
  const observer = new MutationObserver(refresh);
  observer.observe(table, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'inert'],
  });
  syncRows();

  const controller: TableController = {
    enter: () => {
      if (exploring) {
        exploring = false;
        restoreCells();
      }
      focusSelectedRow();
    },
    readSelection: (row, shouldAnnounce = true) => {
      syncRows();
      if (row && rows.includes(row)) setSelectedRow(row, false);
      if (!selected) return null;
      if (shouldAnnounce) announceRow(selected);
      return rowText(selected);
    },
    moveSelection: (direction, shouldAnnounce = true) => {
      const currentRows = availableRows(table);
      syncRows();
      if (!currentRows.length || !selected) return null;
      const next = currentRows[currentRows.indexOf(selected) + direction];
      if (!next) return null;
      setSelectedRow(next, false);
      if (shouldAnnounce && selected) announceRow(selected);
      return selected ? rowText(selected) : null;
    },
    refresh,
    update: (nextLanguage, nextMessages) => {
      language = nextLanguage;
      messages = nextMessages;
      description.textContent = messages.rowModeInstructions;
    },
    cleanup: () => {
      table.removeEventListener('focusin', onFocusIn);
      table.removeEventListener('focusout', onFocusOut);
      table.removeEventListener('keydown', onKeyDown);
      observer.disconnect();
      restoreCells();
      originalTabIndices.forEach((previous, row) => {
        if (previous === null) row.removeAttribute('tabindex');
        else row.setAttribute('tabindex', previous);
        row.removeAttribute('data-table-navigation-row-focused');
      });
      originalRowDescriptions.forEach((previous, row) => {
        if (previous === null) row.removeAttribute('aria-describedby');
        else row.setAttribute('aria-describedby', previous);
      });
      if (previousTableDescription === null) table.removeAttribute('aria-describedby');
      else table.setAttribute('aria-describedby', previousTableDescription);
      description.remove();
      liveRegion.remove();
      controllers.delete(table);
    },
  };
  controllers.set(table, controller);
  return controller;
}

export function observeTableNavigation(root: HTMLElement, language: string, messages: TableNavigationMessages): TableNavigationRegistration {
  let activeLanguage = language;
  let activeMessages = messages;
  const ownedTables = new Set<HTMLTableElement>();
  const scan = () => {
    root.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
      const existing = controllers.get(table);
      if (table.closest('[hidden], [aria-hidden="true"], [inert]')) {
        existing?.refresh();
        return;
      }
      ownedTables.add(table);
      const controller = existing || createController(table, activeLanguage, activeMessages);
      controller.refresh();
    });
    ownedTables.forEach((table) => {
      if (!table.isConnected || !root.contains(table)) {
        controllers.get(table)?.cleanup();
        ownedTables.delete(table);
      }
    });
  };
  scan();
  const observer = new MutationObserver(scan);
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'inert'],
  });
  return {
    update: (nextLanguage, nextMessages) => {
      activeLanguage = nextLanguage;
      activeMessages = nextMessages;
      ownedTables.forEach((table) => controllers.get(table)?.update(nextLanguage, nextMessages));
    },
    cleanup: () => {
      observer.disconnect();
      ownedTables.forEach((table) => controllers.get(table)?.cleanup());
      ownedTables.clear();
    },
  };
}

/** Focuses the same shared roving row entry point used by normal Tab navigation. */
export function enterTableRowNavigation(table: HTMLTableElement, language: string, messages: TableNavigationMessages) {
  const controller = controllers.get(table) || createController(table, language, messages);
  controller.update(language, messages);
  controller.enter();
}

/** Reads or moves the selection owned by the shared universal table controller. */
export function readTableNavigationSelection(table: HTMLTableElement, row?: HTMLTableRowElement, announce = true) {
  return controllers.get(table)?.readSelection(row, announce) || null;
}

export function moveTableNavigationSelection(table: HTMLTableElement, direction: -1 | 1, announce = true) {
  return controllers.get(table)?.moveSelection(direction, announce) || null;
}

/** Test and standalone entry: installs the shared controller and enters its row stop. */
export function startTableRowNavigation(table: HTMLTableElement, language: string, messages: TableNavigationMessages) {
  const controller = controllers.get(table) || createController(table, language, messages);
  controller.update(language, messages);
  controller.enter();
  return controller.cleanup;
}

export function stopTableRowNavigation() {
  Array.from(controllers.values()).forEach((controller) => controller.cleanup());
}

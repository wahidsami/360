import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { speechGuidance } from './speechGuidance';
import { observeTableNavigation, startTableRowNavigation, stopTableRowNavigation, TableNavigationMessages, moveTableNavigationSelection, readTableNavigationSelection } from './tableNavigation';

const messages: TableNavigationMessages = {
  rowMode: 'Row navigation mode.',
  rowModeInstructions: 'Use Up and Down to select rows. Enter explores. Tab visits cells and controls. Escape returns.',
  exploreMode: 'Row exploration mode.',
  exitExploreMode: 'Returned to row navigation mode.',
  rowPosition: (position, total, value) => `Row ${position} of ${total}: ${value}`,
  emptyTable: 'This table has no available data rows.',
  cellValue: (column, value) => `${column}: ${value}`,
};

function TableFixture({ rows = ['Alpha', 'Beta'] }: { rows?: string[] }) {
  return <table aria-label="Records"><thead><tr><th scope="col">Name</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
    <tbody>{rows.map((name) => <tr key={name}><td>{name}</td><td>Active</td><td><button type="button">Open {name}</button></td></tr>)}</tbody>
  </table>;
}

afterEach(() => {
  stopTableRowNavigation();
  vi.restoreAllMocks();
});

describe('shared native table row navigation', () => {
  it('enters from ordinary Tab navigation and keeps the complete selected row highlighted through the owner sequence', async () => {
    const user = userEvent.setup();
    const { container } = render(<><button type="button">Before table</button><TableFixture /></>);
    const table = screen.getByRole('table', { name: 'Records' }) as HTMLTableElement;
    const registration = observeTableNavigation(container, 'en', messages);
    const rows = table.querySelectorAll('tbody tr');

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Before table' }));
    await user.tab();
    expect(document.activeElement).toBe(rows[0]);
    expect(rows[0].getAttribute('data-table-navigation-row-focused')).toBe('true');
    expect(rows[1].hasAttribute('data-table-navigation-row-focused')).toBe(false);

    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(rows[1]);
    expect(rows[0].hasAttribute('data-table-navigation-row-focused')).toBe(false);
    expect(rows[1].getAttribute('data-table-navigation-row-focused')).toBe('true');
    await user.keyboard('{ArrowUp}{Enter}');
    expect(document.activeElement).toBe(rows[0].cells[0]);
    await user.keyboard('{Tab}{Tab}{Tab}');
    expect(screen.getByRole('button', { name: 'Open Alpha' })).toBe(document.activeElement);
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(rows[0].cells[2]);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(rows[0]);
    expect(rows[0].getAttribute('data-table-navigation-row-focused')).toBe('true');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(document.activeElement).toBe(rows[1].cells[0]);
    await user.keyboard('{Escape}');
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open Alpha' }));
    registration.cleanup();
  });

  it('installs the same roving entry behavior across thirteen data tables', () => {
    const { container } = render(<main>{Array.from({ length: 13 }, (_, index) => (
      <table key={index} aria-label={`Data table ${index + 1}`}>
        <thead><tr><th scope="col">Name</th><th scope="col">Status</th></tr></thead>
        <tbody><tr><td>Record {index + 1}</td><td>Active</td></tr><tr><td>Other record</td><td>Inactive</td></tr></tbody>
      </table>
    ))}</main>);
    const registration = observeTableNavigation(container, 'en', messages);
    const tables = screen.getAllByRole('table');
    expect(tables).toHaveLength(13);
    tables.forEach((table) => {
      const rows = table.querySelectorAll('tbody tr');
      expect(rows[0].getAttribute('tabindex')).toBe('0');
      expect(rows[1].getAttribute('tabindex')).toBe('-1');
    });
    registration.cleanup();
  });

  it('enters row navigation, selects rows, explores static cells and actions, and escapes to the same row', async () => {
    const user = userEvent.setup();
    render(<TableFixture />);
    const table = screen.getByRole('table', { name: 'Records' }) as HTMLTableElement;
    startTableRowNavigation(table, 'en', messages);
    const rows = table.querySelectorAll('tbody tr');
    expect(document.activeElement).toBe(rows[0]);
    expect(rows[0].getAttribute('tabindex')).toBe('0');
    expect(table.getAttribute('aria-describedby')).toContain('table-navigation-');

    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(rows[1]);
    expect(rows[0].getAttribute('tabindex')).toBe('-1');
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Row 2 of 2: Beta, Active, Open Beta'));
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(rows[1].querySelector('td'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Name: Beta'));
    await user.keyboard('{Tab}');
    expect(document.activeElement).toBe(rows[1].querySelectorAll('td')[1]);
    await user.keyboard('{Tab}');
    expect(document.activeElement).toBe(rows[1].querySelectorAll('td')[2]);
    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: 'Open Beta' })).toBe(document.activeElement);
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(rows[1].querySelectorAll('td')[2]);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(rows[1]);
    expect(rows[1].getAttribute('tabindex')).toBe('0');
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(rows[0]);
  });

  it('announces Arabic cell text to the status region without starting speech when guidance is inactive', async () => {
    const activeSpy = vi.spyOn(speechGuidance, 'isAnnouncementEnabled').mockReturnValue(false);
    const announceSpy = vi.spyOn(speechGuidance, 'announceContext');
    render(<table dir="rtl" aria-label="بيانات العملاء"><thead><tr><th scope="col">اسم العميل</th></tr></thead><tbody><tr><td>عميل أ</td></tr></tbody></table>);
    const table = screen.getByRole('table', { name: 'بيانات العملاء' }) as HTMLTableElement;
    const arabicMessages: TableNavigationMessages = {
      ...messages,
      rowMode: 'وضع التنقل بين الصفوف.',
      rowModeInstructions: 'استخدم السهم لأعلى والسهم لأسفل للتنقل. Enter للاستكشاف وTab للخلايا وEscape للعودة.',
      exploreMode: 'وضع استكشاف الصف.',
      exitExploreMode: 'تمت العودة إلى الصف.',
      cellValue: (column, value) => `${column}: ${value}`,
    };
    startTableRowNavigation(table, 'ar', arabicMessages);
    expect(table.dir).toBe('rtl');
    expect(screen.getByText(arabicMessages.rowModeInstructions)).not.toBeNull();
    await userEvent.setup().keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('اسم العميل: عميل أ'));
    expect(announceSpy).not.toHaveBeenCalled();
    expect(activeSpy).toHaveBeenCalled();
  });

  it('uses centralized speech announcements when global guidance is enabled without a manual session', async () => {
    vi.spyOn(speechGuidance, 'isAnnouncementEnabled').mockReturnValue(true);
    const announceSpy = vi.spyOn(speechGuidance, 'announceContext').mockReturnValue(true);
    render(<TableFixture rows={['Record']} />);
    startTableRowNavigation(screen.getByRole('table') as HTMLTableElement, 'en', messages);
    await userEvent.setup().keyboard('{Enter}');
    expect(announceSpy).toHaveBeenCalledWith(expect.stringContaining('Row 1 of 1: Record'), 'en', undefined, 'tableExploration');
    expect(announceSpy).toHaveBeenCalledWith('Name: Record', 'en', undefined, 'tableExploration');
  });

  it('lets voice commands read and move the universal table selection without a second table model', () => {
    render(<TableFixture rows={['Alpha', 'Beta']} />);
    const table = screen.getByRole('table') as HTMLTableElement;
    const cleanup = startTableRowNavigation(table, 'en', messages);
    expect(readTableNavigationSelection(table, undefined, false)).toBe('Alpha, Active, Open Alpha');
    expect(moveTableNavigationSelection(table, 1, false)).toBe('Beta, Active, Open Beta');
    expect(readTableNavigationSelection(table, undefined, false)).toBe('Beta, Active, Open Beta');
    expect(moveTableNavigationSelection(table, 1, false)).toBeNull();
    cleanup();
  });

  it('handles empty tables and keeps focus safe when the selected row is deleted or rows are inserted', async () => {
    const { rerender } = render(<TableFixture rows={[]} />);
    const table = screen.getByRole('table') as HTMLTableElement;
    startTableRowNavigation(table, 'en', messages);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(messages.emptyTable));
    stopTableRowNavigation();

    rerender(<TableFixture rows={['Alpha', 'Beta']} />);
    startTableRowNavigation(table, 'en', messages);
    const selected = table.querySelector('tbody tr')!;
    act(() => selected.remove());
    await waitFor(() => expect(document.activeElement).toBe(table.querySelector('tbody tr')));
    expect((document.activeElement as HTMLTableRowElement).textContent).toContain('Beta');

    const dynamicRow = document.createElement('tr');
    dynamicRow.innerHTML = '<td>Gamma</td><td>Active</td><td><a href="/gamma">Open Gamma</a></td>';
    act(() => table.tBodies[0].append(dynamicRow));
    await waitFor(() => expect(table.querySelectorAll('tbody tr')).toHaveLength(2));
    await userEvent.setup().keyboard('{ArrowDown}');
    expect(document.activeElement?.textContent).toContain('Gamma');
  });

  it('keeps arrow interaction native in row actions and restores temporary attributes on cleanup', async () => {
    const user = userEvent.setup();
    render(<TableFixture />);
    const table = screen.getByRole('table', { name: 'Records' }) as HTMLTableElement;
    const cleanup = startTableRowNavigation(table, 'en', messages);
    const row = table.querySelector('tbody tr')!;
    await user.keyboard('{Enter}');
    const action = screen.getByRole('button', { name: 'Open Alpha' });
    action.focus();
    const arrow = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    action.dispatchEvent(arrow);
    expect(arrow.defaultPrevented).toBe(false);
    cleanup();
    expect(table.hasAttribute('aria-describedby')).toBe(false);
    expect(row.hasAttribute('tabindex')).toBe(false);
    expect(table.querySelector('td')?.hasAttribute('tabindex')).toBe(false);
  });
});

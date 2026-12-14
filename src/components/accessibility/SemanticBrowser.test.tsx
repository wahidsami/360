import React, { useEffect, useRef, useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SemanticBrowser } from './SemanticBrowser';
import i18n from '../../services/i18n';
import { syncDocumentLocale } from '../../services/documentLocale';
import { speechGuidance } from '../../accessibility/speechGuidance';
import { accessibilityPreferences, DEFAULT_ACCESSIBILITY_PREFERENCES } from '../../accessibility/accessibilityPreferences';
import { LocalSpeechRecognition, LocalSpeechRecognitionFactory } from '../../accessibility/localSpeechRecognition';
import { observeTableNavigation, stopTableRowNavigation } from '../../accessibility/tableNavigation';

const SemanticBrowserHarness = ({ recognitionFactory }: { recognitionFactory?: LocalSpeechRecognitionFactory } = {}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>Open page explorer</button>
      <main ref={rootRef} aria-label="Client workspace">
        <section data-semantic="card"><h2>Client overview</h2><p>Three active projects</p><button type="button">View projects</button></section>
      </main>
      <SemanticBrowser open={open} pageRoot={rootRef.current} onClose={() => setOpen(false)} onReturnToNavigation={() => {}} routeKey="/app/clients" recognitionFactory={recognitionFactory} />
    </div>
  );
};

class FakeLocalRecognition extends EventTarget implements LocalSpeechRecognition {
  lang = '';
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  processLocally = true;
  onstart: (() => void) | null = null;
  onresult: ((event: any) => void) | null = null;
  onerror: ((event: any) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  emit(text: string) { this.onresult?.({ results: [[{ transcript: text }]] } as any); }
}

const TableSemanticHarness = () => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!rootRef.current) return;
    const registration = observeTableNavigation(rootRef.current, 'en', {
      rowMode: 'Row navigation mode.',
      rowModeInstructions: 'Use arrows to select rows. Enter explores; Escape returns.',
      exploreMode: 'Row exploration mode.',
      exitExploreMode: 'Returned to row navigation mode.',
      rowPosition: (position, total, value) => `Row ${position} of ${total}: ${value}`,
      emptyTable: 'This table has no available data rows.',
      cellValue: (column, value) => `${column}: ${value}`,
    });
    return registration.cleanup;
  }, []);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>Open page explorer</button>
      <main ref={rootRef} aria-label="Client workspace">
        <table aria-label="Client records"><thead><tr><th scope="col">Client</th><th scope="col">Status</th></tr></thead><tbody><tr><td>Acme</td><td>Active</td></tr><tr><td>Beta</td><td>Inactive</td></tr></tbody></table>
      </main>
      <SemanticBrowser open={open} pageRoot={rootRef.current} onClose={() => setOpen(false)} onReturnToNavigation={() => {}} routeKey="/app/clients" />
    </div>
  );
};

describe('SemanticBrowser', () => {
  it('enters a section, returns to the prior context, and focuses a live element', async () => {
    const user = userEvent.setup();
    render(<SemanticBrowserHarness />);
    await user.click(screen.getByRole('button', { name: 'Open page explorer' }));

    expect(await screen.findByRole('dialog', { name: 'Explore this page' })).not.toBeNull();
    const enterCard = screen.getByRole('button', { name: 'Explore Card or summary Client overview' });
    enterCard.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 4, name: 'Client overview' })).not.toBeNull();
    expect(screen.getByRole('button', { name: 'View projects' })).not.toBeNull();

    const previousContext = screen.getByRole('button', { name: 'Previous browsing context' });
    previousContext.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label') || button.textContent?.trim())).toContain('Explore Card or summary Client overview'));
    const focusCard = screen.getByRole('button', { name: 'Focus on page Card or summary Client overview' });
    focusCard.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-semantic="card"]')));
  });

  it('refreshes discovery when page content changes while the browser is open', async () => {
    const user = userEvent.setup();
    render(<SemanticBrowserHarness />);
    await user.click(screen.getByRole('button', { name: 'Open page explorer' }));
    const pageRoot = document.querySelector<HTMLElement>('main');
    const pageSection = pageRoot?.querySelector('section');
    expect(pageSection).not.toBeNull();

    act(() => {
      const action = document.createElement('button');
      action.textContent = 'Archive client';
      pageSection?.append(action);
    });

    expect(await screen.findByText('Button: Archive client')).not.toBeNull();
  });

  it('enters shared row navigation from the discovered table', async () => {
    const user = userEvent.setup();
    render(<TableSemanticHarness />);
    await user.tab();
    await user.tab();
    const rows = document.querySelectorAll<HTMLTableRowElement>('table[aria-label="Client records"] tbody tr');
    expect(document.activeElement).toBe(rows[0]);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(rows[1]);
    await user.click(screen.getByRole('button', { name: 'Open page explorer' }));
    await user.click(screen.getByRole('button', { name: 'Explore Table Client records' }));
    expect(await screen.findByText('Row navigation mode. Use Up Arrow and Down Arrow to select rows. Press Enter to explore a row. In row exploration, use Tab and Shift plus Tab to visit each cell and its controls. Press Escape to return to the selected row.')).not.toBeNull();
    expect(document.activeElement).toBe(rows[1]);
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(rows[1].cells[0]);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(rows[1]);
    stopTableRowNavigation();
  });

  it('localizes browsing controls in Arabic and preserves RTL document direction', async () => {
    await i18n.changeLanguage('ar');
    syncDocumentLocale(i18n.language);
    const user = userEvent.setup();
    try {
      render(<SemanticBrowserHarness />);
      await user.click(screen.getByRole('button', { name: 'Open page explorer' }));
      expect(await screen.findByRole('dialog', { name: 'استكشاف هذه الصفحة' })).not.toBeNull();
      expect(screen.getByText('بطاقة أو ملخص: Client overview')).not.toBeNull();
      expect(document.documentElement.dir).toBe('rtl');
    } finally {
      await i18n.changeLanguage('en');
      syncDocumentLocale('en');
    }
  });

  it('explains browser speech limitations and disables unavailable output controls', async () => {
    const user = userEvent.setup();
    render(<SemanticBrowserHarness />);
    await user.click(screen.getByRole('button', { name: 'Open page explorer' }));

    expect(await screen.findByText('Spoken guidance is not supported by this browser.')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Start reading' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Mute spoken guidance' }).hasAttribute('disabled')).toBe(true);
  });

  it('starts page and selected-item reading from the Phase 2 semantic results', async () => {
    accessibilityPreferences.setPreferences({ ...DEFAULT_ACCESSIBILITY_PREFERENCES, spokenGuidanceEnabled: true }, true);
    const stateSpy = vi.spyOn(speechGuidance, 'getSnapshot').mockReturnValue({
      supported: true, enabled: true, muted: false, sessionActive: false, speaking: false, paused: false, queued: 0, voicesAvailable: 1,
    });
    const readSpy = vi.spyOn(speechGuidance, 'read').mockReturnValue(true);
    const user = userEvent.setup();
    try {
      render(<SemanticBrowserHarness />);
      await user.click(screen.getByRole('button', { name: 'Open page explorer' }));
      await user.click(screen.getByRole('button', { name: 'Start reading' }));
      expect(readSpy).toHaveBeenLastCalledWith(expect.stringContaining('Client overview'), 'en');
      await user.click(screen.getByRole('button', { name: 'Read aloud Card or summary Client overview' }));
      expect(readSpy).toHaveBeenLastCalledWith(expect.stringContaining('Three active projects'), 'en');
    } finally {
      readSpy.mockRestore();
      stateSpy.mockRestore();
      accessibilityPreferences.reset();
    }
  });

  it('opens a named section from a recognized Push-to-Talk command using semantic discovery', async () => {
    const recognition = new FakeLocalRecognition();
    const recognitionFactory: LocalSpeechRecognitionFactory = () => recognition;
    accessibilityPreferences.setPreferences({
      ...DEFAULT_ACCESSIBILITY_PREFERENCES,
      spokenGuidanceEnabled: true,
      pushToTalkEnabled: true,
    }, true);
    const user = userEvent.setup();
    try {
      render(
        <SemanticBrowserHarness recognitionFactory={recognitionFactory} />,
      );
      await user.click(screen.getByRole('button', { name: 'Open page explorer' }));
      const ptt = await screen.findByRole('button', { name: 'Hold or press to speak a command' });
      fireEvent.click(ptt);
      expect(recognition.lang).toBe('en-US');
      act(() => recognition.emit('Open Client overview'));
      expect(await screen.findByText('Recognized command: Open Client overview')).not.toBeNull();
      expect(await screen.findByRole('heading', { level: 4, name: /Client overview/ })).not.toBeNull();
    } finally {
      accessibilityPreferences.reset();
    }
  });
});

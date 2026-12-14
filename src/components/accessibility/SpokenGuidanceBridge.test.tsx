import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-hot-toast';

const speechMock = vi.hoisted(() => {
  let snapshot = { supported: true, enabled: true, muted: false, sessionActive: false, speaking: false, paused: false, queued: 0, voicesAvailable: 1 };
  const listeners = new Set<() => void>();
  return {
    announce: vi.fn(),
    announceContext: vi.fn(),
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); },
    setSessionActive: (active: boolean) => {
      snapshot = { ...snapshot, sessionActive: active };
      listeners.forEach((listener) => listener());
    },
    setEnabled: (enabled: boolean) => {
      snapshot = { ...snapshot, enabled };
      listeners.forEach((listener) => listener());
    },
    reset: () => {
      snapshot = { supported: true, enabled: true, muted: false, sessionActive: false, speaking: false, paused: false, queued: 0, voicesAvailable: 1 };
      listeners.clear();
    },
  };
});

vi.mock('../../accessibility/speechGuidance', () => ({ speechGuidance: speechMock }));

import { SpokenGuidanceBridge } from './SpokenGuidanceBridge';

describe('SpokenGuidanceBridge', () => {
  beforeEach(() => speechMock.reset());
  afterEach(() => {
    toast.dismiss();
    toast.remove();
  });

  it('speaks toast progress and export completion when global spoken guidance is on without a reading session', async () => {
    const id = toast.loading('Exporting report');
    render(<SpokenGuidanceBridge language="en" />);
    await waitFor(() => expect(speechMock.announce).toHaveBeenCalledWith('Exporting report', 'en', 'normal', expect.any(String), 'loadingProgress'));

    act(() => toast.success('PDF exported successfully', { id }));
    await waitFor(() => expect(speechMock.announce).toHaveBeenCalledWith('PDF exported successfully', 'en', 'important', expect.any(String), 'completionExports'));
  });

  it('announces keyboard-focused controls only while global speech is enabled', async () => {
    const { rerender } = render(<SpokenGuidanceBridge language="en" />);
    const button = document.createElement('button');
    button.textContent = 'Open projects';
    document.body.appendChild(button);
    fireEvent.keyDown(document, { key: 'Tab' });
    button.focus();
    await waitFor(() => expect(speechMock.announceContext).toHaveBeenCalledWith(expect.stringContaining('Open projects'), 'en', expect.any(String)));

    speechMock.announceContext.mockClear();
    act(() => speechMock.setEnabled(false));
    rerender(<SpokenGuidanceBridge language="en" />);
    fireEvent.keyDown(document, { key: 'Tab' });
    button.focus();
    await new Promise((resolve) => setTimeout(resolve, 220));
    expect(speechMock.announceContext).not.toHaveBeenCalled();
    button.remove();
  });

  it('announces dialog opening and closing by its accessible title', async () => {
    const { unmount } = render(<SpokenGuidanceBridge language="en" />);
    const dialog = document.createElement('section');
    const title = document.createElement('h2');
    title.id = 'test-dialog-title';
    title.textContent = 'Edit client';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-labelledby', title.id);
    dialog.append(title);
    document.body.append(dialog);
    await waitFor(() => expect(speechMock.announceContext).toHaveBeenCalledWith('Dialog opened: Edit client', 'en', 'dialog-open:Edit client'));
    speechMock.announceContext.mockClear();
    dialog.remove();
    await waitFor(() => expect(speechMock.announceContext).toHaveBeenCalledWith('Dialog closed: Edit client', 'en', 'dialog-close:Edit client'));
    unmount();
  });
});

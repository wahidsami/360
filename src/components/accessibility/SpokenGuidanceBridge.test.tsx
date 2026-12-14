import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-hot-toast';

const speechMock = vi.hoisted(() => {
  let snapshot = { supported: true, enabled: true, muted: false, sessionActive: false, speaking: false, paused: false, queued: 0, voicesAvailable: 1 };
  const listeners = new Set<() => void>();
  return {
    announce: vi.fn(),
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); },
    setSessionActive: (active: boolean) => {
      snapshot = { ...snapshot, sessionActive: active };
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

  it('speaks toast progress and export completion only after spoken guidance is engaged', async () => {
    const id = toast.loading('Exporting report');
    render(<SpokenGuidanceBridge language="en" />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(speechMock.announce).not.toHaveBeenCalled();

    act(() => speechMock.setSessionActive(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(speechMock.announce).not.toHaveBeenCalled();

    act(() => toast.success('PDF exported successfully', { id }));
    await waitFor(() => expect(speechMock.announce).toHaveBeenCalledWith('PDF exported successfully', 'en', 'important', expect.any(String), 'completionExports'));
  });
});

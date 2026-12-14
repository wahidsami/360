import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ACCESSIBILITY_PREFERENCES, accessibilityPreferences } from '../../accessibility/accessibilityPreferences';
import { GlobalSpeechControls } from './GlobalSpeechControls';

vi.mock('../../accessibility/accessibilityPreferencePersistence', () => ({
  saveAccessibilityPreferences: vi.fn(async (preferences) => {
    accessibilityPreferences.setPreferences(preferences, true);
  }),
}));

describe('GlobalSpeechControls', () => {
  beforeEach(() => {
    accessibilityPreferences.setPreferences({ ...DEFAULT_ACCESSIBILITY_PREFERENCES, spokenGuidanceEnabled: false }, true);
  });

  it('renders the floating popover in a high stacking layer and keeps it open while the page scrolls', () => {
    render(<GlobalSpeechControls getPageRoot={() => null} />);
    fireEvent.click(screen.getByRole('button', { name: /spoken guidance controls/i }));
    const panel = screen.getByRole('group', { name: /spoken guidance controls/i });
    expect(panel.parentElement).toBe(document.body);
    expect((panel as HTMLElement).style.position).toBe('fixed');
    expect((panel as HTMLElement).style.zIndex).toBe('10000');
    fireEvent.scroll(window);
    expect(panel.isConnected).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: /enable spoken guidance/i }));
    expect(accessibilityPreferences.getSnapshot().preferences.spokenGuidanceEnabled).toBe(true);
  });
});

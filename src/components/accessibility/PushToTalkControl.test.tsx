import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSpeechRecognition, LocalSpeechRecognitionFactory } from '../../accessibility/localSpeechRecognition';
import { PushToTalkControl } from './PushToTalkControl';

class FakeRecognition extends EventTarget implements LocalSpeechRecognition {
  lang = '';
  continuous = true;
  interimResults = true;
  maxAlternatives = 3;
  processLocally = false;
  onstart: (() => void) | null = null;
  onresult: ((event: any) => void) | null = null;
  onerror: ((event: any) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn(() => this.onstart?.());
  stop = vi.fn();
  abort = vi.fn(() => this.onend?.());

  result(text: string) {
    this.onresult?.({ results: [[{ transcript: text }]] } as any);
  }

  fail(error: string) {
    this.onerror?.({ error } as any);
  }
}

function setup(options: { language?: string; routeKey?: string; globalSpeechEnabled?: boolean } = {}) {
  const recognition = new FakeRecognition();
  const factory: LocalSpeechRecognitionFactory = vi.fn(() => {
    recognition.processLocally = true;
    return recognition;
  });
  const onCommand = vi.fn(() => ({ success: true, message: 'Command completed.' }));
  const view = render(
    <PushToTalkControl
      enabled
      globalSpeechEnabled={options.globalSpeechEnabled ?? true}
      language={options.language ?? 'en'}
      routeKey={options.routeKey ?? '/app/dashboard'}
      onCommand={onCommand}
      recognitionFactory={factory}
    />,
  );
  return { ...view, recognition, factory, onCommand };
}

describe('PushToTalkControl', () => {
  afterEach(() => vi.useRealTimers());

  it('starts on pointer press and stops listening when the pointer is released', () => {
    const { recognition, factory } = setup({ language: 'ar' });
    expect(factory).not.toHaveBeenCalled();
    const button = screen.getByRole('button', { name: /Hold or press/ });
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
    expect(recognition.start).toHaveBeenCalledTimes(1);
    expect(recognition.lang).toBe('ar-SA');
    expect(recognition.processLocally).toBe(true);
    expect(recognition.continuous).toBe(true);
    fireEvent.pointerUp(button, { pointerId: 1 });
    expect(recognition.stop).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toContain('Processing your command');
  });

  it('activates with Space only while the dedicated button has focus, then stops on key release', () => {
    const { recognition, factory } = setup();
    expect(factory).not.toHaveBeenCalled();
    const button = screen.getByRole('button', { name: /Hold or press/ });
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(recognition.start).not.toHaveBeenCalled();
    button.focus();
    fireEvent.keyDown(button, { key: ' ' });
    expect(recognition.start).toHaveBeenCalledTimes(1);
    expect(recognition.continuous).toBe(true);
    fireEvent.keyUp(button, { key: ' ' });
    expect(recognition.stop).toHaveBeenCalledTimes(1);
  });

  it('shows the recognized command before executing it and supports stop speech commands', () => {
    vi.useFakeTimers();
    const { recognition, onCommand } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Hold or press/ }));
    expect(recognition.continuous).toBe(false);
    act(() => recognition.result('Stop spoken guidance'));
    expect(screen.getByText(/Recognized command: Stop spoken guidance/)).not.toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Processing your command');
    expect(onCommand).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(180));
    expect(onCommand).toHaveBeenCalledWith({ type: 'stopSpeech' });
    expect(screen.getByRole('status').textContent).toContain('Command completed');
  });

  it('parses Arabic commands using the active recognition language', async () => {
    const { recognition, onCommand } = setup({ language: 'ar' });
    fireEvent.click(screen.getByRole('button', { name: /Hold or press/ }));
    act(() => recognition.result('أين أنا؟'));
    await waitFor(() => expect(onCommand).toHaveBeenCalledWith({ type: 'whereAmI' }));
    expect(recognition.lang).toBe('ar-SA');
  });

  it('handles unsupported recognition and permission denial with understandable feedback', () => {
    const unsupported = render(
      <PushToTalkControl enabled globalSpeechEnabled language="en" routeKey="/app" onCommand={() => ({ success: false, message: '' })} recognitionFactory={() => null} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Hold or press/ }));
    expect(screen.getByRole('status').textContent).toContain('On-device speech recognition is unavailable');
    unsupported.unmount();

    const { recognition } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Hold or press/ }));
    act(() => recognition.fail('not-allowed'));
    expect(screen.getByRole('status').textContent).toContain('Microphone permission was denied');
  });

  it('aborts for route changes and prevents recognition while the global preference is off', () => {
    const { recognition, factory, rerender } = setup();
    const button = screen.getByRole('button', { name: /Hold or press/ });
    fireEvent.pointerDown(button, { button: 0, pointerId: 3 });
    rerender(<PushToTalkControl enabled globalSpeechEnabled language="en" routeKey="/app/clients" onCommand={() => ({ success: true, message: '' })} recognitionFactory={factory} />);
    expect(recognition.abort).toHaveBeenCalled();

    const off = render(<PushToTalkControl enabled globalSpeechEnabled={false} language="en" routeKey="/app" onCommand={() => ({ success: true, message: '' })} recognitionFactory={factory} />);
    const offButton = screen.getAllByRole('button', { name: /Hold or press/ }).at(-1)!;
    expect(offButton.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Turn on Spoken Guidance/)).not.toBeNull();
    expect(factory).toHaveBeenCalledTimes(1);
    off.unmount();
  });

  it('aborts listening when the user cancels', () => {
    const { recognition } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Hold or press/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel listening' }));
    expect(recognition.abort).toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('Listening cancelled');
  });

  it('cancels active recognition immediately when Spoken Guidance is switched off', () => {
    const { recognition, rerender } = setup();
    fireEvent.pointerDown(screen.getByRole('button', { name: /Hold or press/ }), { button: 0, pointerId: 5 });
    rerender(<PushToTalkControl enabled globalSpeechEnabled={false} language="en" routeKey="/app/dashboard" onCommand={() => ({ success: true, message: '' })} recognitionFactory={() => recognition} />);
    expect(recognition.abort).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Hold or press/ }).hasAttribute('disabled')).toBe(true);
  });
});

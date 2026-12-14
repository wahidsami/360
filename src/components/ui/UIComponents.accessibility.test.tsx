import React, { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Input, Modal } from './UIComponents';

describe('shared accessible components', () => {
  it('associates a generated input ID with its visible label', () => {
    render(<Input label="Client name" />);

    const input = screen.getByLabelText('Client name');
    expect(input.id).not.toBe('');
    expect(input).toBeInstanceOf(HTMLInputElement);
  });

  it('enters and contains focus, closes on Escape, and restores focus', async () => {
    const user = userEvent.setup();
    const Harness = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Open dialog</button>
          {open && (
            <Modal isOpen onClose={() => setOpen(false)} title="Example dialog">
              <button type="button">First action</button>
              <button type="button">Last action</button>
            </Modal>
          )}
        </>
      );
    };

    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    await user.click(trigger);

    const dialog = await screen.findByRole('dialog', { name: 'Example dialog' });
    const close = screen.getByRole('button', { name: 'Close' });
    await waitFor(() => expect(document.activeElement).toBe(close));

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Last action' }));
    await user.tab();
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });
});

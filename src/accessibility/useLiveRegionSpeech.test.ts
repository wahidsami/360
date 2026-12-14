import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { observeLiveRegions } from './useLiveRegionSpeech';

describe('observeLiveRegions', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('announces changing loading and completion regions and prioritizes errors', async () => {
    const announce = vi.fn();
    const stop = observeLiveRegions(document.body, announce);
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = 'Loading report';
    document.body.append(status);
    await waitFor(() => expect(announce).toHaveBeenCalledWith('Loading report', 'normal', 'loadingProgress'));

    status.textContent = 'Report export completed';
    await waitFor(() => expect(announce).toHaveBeenCalledWith('Report export completed', 'important', 'completionExports'));

    const alert = document.createElement('div');
    alert.setAttribute('role', 'alert');
    alert.textContent = 'Export failed';
    document.body.append(alert);
    await waitFor(() => expect(announce).toHaveBeenCalledWith('Export failed', 'important', 'errorsWarnings'));
    stop();
  });

  it('deduplicates unchanged text and ignores the semantic browser and toast live regions', async () => {
    const announce = vi.fn();
    const stop = observeLiveRegions(document.body, announce);
    const browser = document.createElement('div');
    browser.dataset.semanticBrowser = '';
    browser.innerHTML = '<p role="status">Explorer instruction</p>';
    document.body.append(browser);
    const toaster = document.createElement('div');
    toaster.dataset.rhtToaster = '';
    toaster.innerHTML = '<p role="status">Toast message</p>';
    document.body.append(toaster);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(announce).not.toHaveBeenCalled();

    const status = document.createElement('p');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Search results updated';
    document.body.append(status);
    await waitFor(() => expect(announce).toHaveBeenCalledTimes(1));
    status.textContent = 'Search results updated';
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(announce).toHaveBeenCalledTimes(1);
    stop();
  });
});

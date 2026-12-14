import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EvidenceViewer from './EvidenceViewer';

const { getBlob } = vi.hoisted(() => ({ getBlob: vi.fn() }));
vi.mock('../services/api', () => ({ api: { reportBuilderProjects: { getEvidenceBlob: getBlob } } }));

describe('Report evidence viewer', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:evidence'), revokeObjectURL: vi.fn() });
    getBlob.mockResolvedValue(new Blob(['original'], { type: 'image/png' }));
  });
  it('loads the original through the authenticated report evidence API', async () => {
    render(<MemoryRouter initialEntries={['/app/evidence/media-1']}><Routes><Route path="/app/evidence/:mediaId" element={<EvidenceViewer />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole('img', { name: 'Original evidence image' })).toBeTruthy();
    expect(getBlob).toHaveBeenCalledWith('media-1');
  });
});

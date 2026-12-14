import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DigitalInclusionLabSettings from './DigitalInclusionLabSettings';
import i18n from '../services/i18n';

const { getProfile, saveProfile } = vi.hoisted(() => ({ getProfile: vi.fn(), saveProfile: vi.fn() }));
vi.mock('../services/api', () => ({ api: { org: { getDigitalInclusionLab: getProfile, updateDigitalInclusionLab: saveProfile } } }));

describe('Digital Inclusion Lab settings', () => {
  beforeEach(() => {
    getProfile.mockResolvedValue({ en: { name: '', introduction: '', description: '', purpose: '', bookingProcedure: '', bookingInstructions: '', bookingUrl: '', contact: '', additionalBookingInfo: '', services: [] }, ar: { name: '', introduction: '', description: '', purpose: '', bookingProcedure: '', bookingInstructions: '', bookingUrl: '', contact: '', additionalBookingInfo: '', services: [] } });
    saveProfile.mockResolvedValue(undefined);
  });
  afterEach(async () => { await i18n.changeLanguage('en'); });

  it('edits bilingual content and saves service ordering and active visibility', async () => {
    await i18n.changeLanguage('ar');
    render(<DigitalInclusionLabSettings />);
    const name = await screen.findByLabelText('الاسم الرسمي للمختبر');
    fireEvent.change(name, { target: { value: 'Approved Lab' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة خدمة' }));
    fireEvent.change(screen.getByLabelText('اسم الخدمة'), { target: { value: 'Consultation' } });
    fireEvent.click(screen.getByRole('button', { name: 'العربية' }));
    fireEvent.change(screen.getByLabelText('الاسم الرسمي للمختبر'), { target: { value: 'مختبر معتمد' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));
    await waitFor(() => expect(saveProfile).toHaveBeenCalled());
    const saved = saveProfile.mock.calls.at(-1)?.[0];
    expect(saved.en.name).toBe('Approved Lab');
    expect(saved.en.services[0]).toMatchObject({ name: 'Consultation', active: true, sortOrder: 0 });
    expect(saved.ar.name).toBe('مختبر معتمد');
  });
});

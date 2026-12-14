import { describe, expect, it } from 'vitest';
import { syncDocumentLocale } from './documentLocale';

describe('syncDocumentLocale', () => {
  it('sets Arabic language and RTL direction', () => {
    syncDocumentLocale('ar-EG');

    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(localStorage.getItem('arena360_language')).toBe('ar');
  });

  it('sets English language and LTR direction', () => {
    syncDocumentLocale('en');

    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(localStorage.getItem('arena360_language')).toBe('en');
  });
});

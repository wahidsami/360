import { BadRequestException } from '@nestjs/common';
import { normalizeAssessmentTargetUrl } from './assessment-target-url';

describe('assessment target URL normalization', () => {
  it.each([
    ['www.anything.com', 'https://www.anything.com'],
    ['anything.com/path', 'https://anything.com/path'],
    ['anything.com:8443/a', 'https://anything.com:8443/a'],
    ['https://anything.com/a', 'https://anything.com/a'],
    [' http://anything.com/a ', 'http://anything.com/a'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeAssessmentTargetUrl(input)).toBe(expected);
  });

  it.each(['javascript:alert(1)', 'data:text/html,hello', 'file:123', 'ftp://anything.com', 'https://', 'https://user:pass@anything.com'])('rejects unsafe or malformed target %s', (input) => {
    expect(() => normalizeAssessmentTargetUrl(input)).toThrow(BadRequestException);
  });

  it('preserves empty and missing optional values', () => {
    expect(normalizeAssessmentTargetUrl('')).toBe('');
    expect(normalizeAssessmentTargetUrl(null)).toBeNull();
    expect(normalizeAssessmentTargetUrl(undefined)).toBeUndefined();
  });
});

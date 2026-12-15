import { BadRequestException } from '@nestjs/common';

/** Accept a bare host from the task form while keeping assessment targets HTTP(S) only. */
export function normalizeAssessmentTargetUrl(value: string | null | undefined): string | null | undefined {
  if (value == null) return value;
  const trimmed = value.trim();
  if (!trimmed) return trimmed;

  const hasHttpScheme = /^https?:\/\//i.test(trimmed);
  const looksLikeHostPort = /^(?:[^/:?#]*\.[^/:?#]+|localhost):\d+(?:[/?#]|$)/i.test(trimmed);
  const hasUnsupportedScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed) && !looksLikeHostPort && !hasHttpScheme;
  if (hasUnsupportedScheme) throw new BadRequestException('Assessment target must be a valid HTTP or HTTPS URL');
  const candidate = hasHttpScheme ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) {
      throw new Error('unsupported target');
    }
  } catch {
    throw new BadRequestException('Assessment target must be a valid HTTP or HTTPS URL');
  }
  return candidate;
}

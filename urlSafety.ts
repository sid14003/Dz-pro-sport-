/**
 * Validates and normalizes user/admin-provided URLs before binding to `<a href>`.
 * Strictly blocks `javascript:`, `data:`, `vbscript:`, `file:`, and malformed schemes.
 */
export function safeExternalHref(
  raw?: string | null,
  options: { allowRelative?: boolean; prependHttpsIfMissing?: boolean } = {}
): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === '#') return null;

  if (options.allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  let candidate = trimmed;
  if (
    options.prependHttpsIfMissing &&
    !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate)
  ) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

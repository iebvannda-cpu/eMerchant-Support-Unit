export function sanitizeHttpUrl(
  raw: string | undefined | null,
): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') {
    return null;
  }
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeWebsiteField(raw: string | undefined | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') {
    return 'N/A';
  }
  const direct = sanitizeHttpUrl(trimmed);
  if (direct) {
    return direct;
  }
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !trimmed.startsWith('//')) {
    const upgraded = sanitizeHttpUrl(`https://${trimmed}`);
    if (upgraded) {
      return upgraded;
    }
  }
  return 'N/A';
}

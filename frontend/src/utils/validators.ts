const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SHA256_RE = /^[0-9a-f]{64}$/;

/**
 * Validates an actual Gregorian calendar date in YYYY-MM-DD format.
 * Rejects impossible dates such as 2026-99-99 or 2025-02-29.
 */
export function isValidCalendarDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parts = value.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Validates that a citation URL is strictly HTTPS, ASCII-safe, has a non-placeholder host,
 * and carries no embedded credentials or custom port.
 * Note: Frontend validates URL safety only; Backend owns source admission & official allowlists.
 */
export function isSafeCitationUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  // Reject control characters, whitespace, backslashes, or non-ASCII characters
  for (let i = 0; i < rawUrl.length; i += 1) {
    const code = rawUrl.charCodeAt(i);
    if (code <= 32 || code >= 127 || rawUrl[i] === "\\") return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (!parsed.hostname || parsed.hostname.toLowerCase() === "example.invalid") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    return true;
  } catch {
    return false;
  }
}

export function isSha256Hex(value: string): boolean {
  return SHA256_RE.test(value);
}

/**
 * Normalizes a conversation title to comply with OpenAPI CreateConversationRequest (1..80 chars).
 */
export function normalizeConversationTitle(raw: string): string {
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (!collapsed) return "Hội thoại mới";
  return collapsed.slice(0, 80);
}

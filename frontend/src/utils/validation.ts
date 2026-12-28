const EMAIL_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export const COMMON_TIMEZONES = [
  'UTC',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Africa/Johannesburg',
  'Africa/Accra',
  'Africa/Cairo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function hasWhitespace(raw: string): boolean {
  return /\s/.test(raw);
}

export function utf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).length;
}

export function countLetters(raw: string): number {
  return (raw.match(/\p{L}/gu) ?? []).length;
}

/**
 * Requires at least 3 letters before any space (e.g. "Amaka Okafor", "Ada Obi", "Abc" pass;
 * "A b c", "Al Obi", "123" are rejected).
 */
export function validateName(raw: string, label: string): string | null {
  const normalized = normalizeName(raw);
  if (!normalized) return `${label} is required`;
  if (/[\u0000-\u001F\u007F]/.test(raw)) return `${label} contains invalid control characters`;
  if (normalized.length > 255) return `${label} must be at most 255 characters`;
  const firstSegment = normalized.split(' ')[0] ?? '';
  if (countLetters(firstSegment) < 3) {
    return `${label} must have at least 3 letters before any space (e.g. Ada Obi)`;
  }
  return null;
}

export function validateEmail(raw: string): string | null {
  if (!raw) return 'Email address is required';
  if (hasWhitespace(raw)) return 'Email address must not contain spaces';
  const email = raw.toLowerCase();
  if (email.length > 255) return 'Email address is too long';
  if (email.includes('..') || email.startsWith('.') || email.includes('.@') || !EMAIL_REGEX.test(email)) {
    return 'Please enter a valid email address';
  }
  return null;
}

export function validateNewPassword(password: string, email?: string): string | null {
  if (!password) return 'Password is required';
  if (hasWhitespace(password)) return 'Password must not contain spaces';
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (utf8ByteLength(password) > 72) return 'Password must be at most 72 bytes (UTF-8)';
  if (email && password.toLowerCase() === email.toLowerCase()) {
    return 'Password must not be the same as your email address';
  }
  return null;
}

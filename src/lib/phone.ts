import { parsePhoneNumberFromString } from 'libphonenumber-js'

/** Returns the number in E.164 form (e.g. "+447700900123") if it is a valid international number, otherwise null. */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('+')) return null
  const parsed = parsePhoneNumberFromString(trimmed)
  return parsed?.isValid() ? parsed.number : null
}

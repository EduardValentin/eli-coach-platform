/** A version in an address: digits only, no leading zero, at most six. Anything else is null. */
export function versionNumberOf(text: string | undefined): number | null {
  return text !== undefined && /^[1-9]\d{0,5}$/.test(text) ? Number(text) : null;
}

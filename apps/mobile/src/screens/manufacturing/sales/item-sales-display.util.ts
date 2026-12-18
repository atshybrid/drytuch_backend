/** Strip internal product codes (e.g. FG-BG0-) from legacy bill line labels. */
export function stripProductCodePrefix(raw: string): string {
  const s = raw.trim();
  const withoutSku = s.replace(/^[A-Z0-9]{2,}(?:-[A-Z0-9]{2,})+-/i, '');
  return withoutSku.trim() || s;
}

export function splitProductTitle(productName: string, variantName?: string | null) {
  const cleaned = stripProductCodePrefix(productName);
  const parts = cleaned.split(/\s*[—–-]\s*/);
  if (variantName?.trim()) {
    return {
      title: stripProductCodePrefix(parts[0] ?? cleaned),
      subtitle: variantName.trim(),
    };
  }
  if (parts.length >= 2) {
    return { title: parts[0].trim(), subtitle: parts.slice(1).join(' · ').trim() };
  }
  return { title: cleaned, subtitle: '' };
}

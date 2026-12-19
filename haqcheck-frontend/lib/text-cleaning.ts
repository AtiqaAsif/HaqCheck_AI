/**
 * Normalizes unicode, strips null bytes, fixes hyphenated line breaks,
 * collapses >2 blank lines, and preserves paragraph breaks.
 */
export function cleanPageText(raw: string): string {
  if (!raw) return '';

  let text = raw
    .normalize('NFC')
    .replace(/\0/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n?/g, '\n');

  // Fix hyphenated line-break words (e.g. "elec-\ntricity" -> "electricity")
  text = text.replace(/([a-zA-Z])-\n([a-zA-Z])/g, '$1$2');

  // Trim trailing spaces per line while preserving line breaks
  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n');

  // Collapse more than 2 consecutive newlines (i.e. >1 blank line) down to 2
  // Wait: "collapse more than 2 blank lines" -> keep at most 2 blank lines (\n\n\n) or paragraph break (\n\n).
  // Collapsing \n{3,} to \n\n preserves clean paragraph breaks without excessive blank lines.
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  return text;
}

function normalizeLineForRepeatCheck(line: string): string {
  return line.trim().replace(/\s+/g, ' ');
}

/**
 * Removes repeated header (first non-empty line) and footer (last non-empty line)
 * lines that appear on strictly more than 50% of pages.
 */
export function removeRepeatedHeadersFooters(pages: string[]): string[] {
  if (pages.length < 2) return pages;

  const threshold = pages.length / 2;
  const headerCounts = new Map<string, number>();
  const footerCounts = new Map<string, number>();

  const pageLines = pages.map((p) => p.split('\n'));

  for (const lines of pageLines) {
    const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
    if (nonEmpty.length === 0) continue;

    const first = normalizeLineForRepeatCheck(nonEmpty[0]);
    const last = normalizeLineForRepeatCheck(nonEmpty[nonEmpty.length - 1]);

    if (first) headerCounts.set(first, (headerCounts.get(first) ?? 0) + 1);
    if (last && nonEmpty.length > 1) {
      footerCounts.set(last, (footerCounts.get(last) ?? 0) + 1);
    }
  }

  const repeatedHeaders = new Set(
    Array.from(headerCounts.entries())
      .filter(([, count]) => count > threshold)
      .map(([line]) => line)
  );
  const repeatedFooters = new Set(
    Array.from(footerCounts.entries())
      .filter(([, count]) => count > threshold)
      .map(([line]) => line)
  );

  if (repeatedHeaders.size === 0 && repeatedFooters.size === 0) {
    return pages;
  }

  return pageLines.map((lines) => {
    const filtered = [...lines];

    // Strip matching first non-empty line
    const firstIdx = filtered.findIndex((l) => l.trim().length > 0);
    if (firstIdx !== -1) {
      const norm = normalizeLineForRepeatCheck(filtered[firstIdx]);
      if (repeatedHeaders.has(norm)) {
        filtered.splice(firstIdx, 1);
      }
    }

    // Strip matching last non-empty line
    let lastIdx = -1;
    for (let i = filtered.length - 1; i >= 0; i--) {
      if (filtered[i].trim().length > 0) {
        lastIdx = i;
        break;
      }
    }
    if (lastIdx !== -1) {
      const norm = normalizeLineForRepeatCheck(filtered[lastIdx]);
      if (repeatedFooters.has(norm)) {
        filtered.splice(lastIdx, 1);
      }
    }

    return filtered.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  });
}

/**
 * Normalizes text for search/indexing without altering stored original text:
 * - Maps Arabic letter variants to Urdu equivalents (ي->ی, ك->ک, ه/ة->ہ)
 * - Maps Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹) digits to ASCII 0-9
 * - Strips Arabic/Urdu diacritics for matching
 */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u064A\u0649]/g, '\u06CC') // ي / ى -> ی
    .replace(/\u0643/g, '\u06A9') // ك -> ک
    .replace(/[\u0647\u0629]/g, '\u06C1') // ه / ة -> ہ
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u064B-\u065F\u0670]/g, '');
}

/**
 * Formats canonical full text with 1-indexed [[PAGE N]] markers on their own line.
 */
export function formatCanonicalText(
  pages: Array<{ page: number; text: string }>
): string {
  return pages
    .map((p) => `[[PAGE ${p.page}]]\n${p.text}`)
    .join('\n')
    .trim();
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (year < 100) year += 2000;
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Extracts an ISO YYYY-MM-DD expiration date from raw OCR text across common packaging label formats. */
export function parseExpiryDate(rawText: string): string | null {
  const text = rawText.replace(/\r/g, '\n');

  // 1. Prioritize lines mentioning EXP / BEST BEFORE / USE BY / BB / BBE
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const priorityLines = [
    ...lines.filter((l) => /(exp|expiry|expires|best\s*before|use\s*by|bb\b|bbe\b)/i.test(l)),
    ...lines,
  ];

  for (const line of priorityLines) {
    // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
    let m = line.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (m) {
      const iso = toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
      if (iso) return iso;
    }

    // DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY
    m = line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/);
    if (m) {
      let a = Number(m[1]);
      let b = Number(m[2]);
      const y = Number(m[3]);
      // If second part > 12, treat as MM/DD/YYYY
      if (b > 12 && a <= 12) {
        const tmp = a;
        a = b;
        b = tmp;
      }
      const iso = toIsoDate(y, b, a);
      if (iso) return iso;
    }

    // DD MMM YYYY or MMM DD, YYYY (e.g. 15 MAY 2027, MAY 15 2027)
    m = line.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})[,\s]+(20\d{2}|\d{2})\b/);
    if (m && MONTHS[m[2].toLowerCase()]) {
      const iso = toIsoDate(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]));
      if (iso) return iso;
    }
    m = line.match(/\b([A-Za-z]{3,9})\s+(\d{1,2})[,\s]+(20\d{2}|\d{2})\b/);
    if (m && MONTHS[m[1].toLowerCase()]) {
      const iso = toIsoDate(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2]));
      if (iso) return iso;
    }

    // MMM YYYY (e.g. EXP MAY 2027 -> last day of month)
    m = line.match(/\b([A-Za-z]{3,9})[-/\s]+(20\d{2})\b/);
    if (m && MONTHS[m[1].toLowerCase()]) {
      const year = Number(m[2]);
      const month = MONTHS[m[1].toLowerCase()];
      return toIsoDate(year, month, lastDayOfMonth(year, month));
    }

    // MM/YYYY or MM-YYYY (e.g. EXP 05/2027)
    m = line.match(/\b(0?[1-9]|1[0-2])[-/.](20\d{2})\b/);
    if (m) {
      const year = Number(m[2]);
      const month = Number(m[1]);
      return toIsoDate(year, month, lastDayOfMonth(year, month));
    }
  }
  return null;
}

/** Extracts the most likely product name line from OCR text (ignoring metadata/expiry/batch lines). */
export function parseProductName(rawText: string): string {
  const ignorePattern =
    /^(exp|expiry|expires|mfg|mfd|prod|batch|lot|best\s*before|use\s*by|bb\b|bbe\b|net\s*wt|weight|barcode|sku|ingredients|store\s*in)/i;
  const lines = rawText
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[^\p{L}\p{N}\s.&/'-]/gu, ' ').replace(/\s+/g, ' ').trim())
    .filter((l) => {
      if (l.length < 3) return false;
      if (ignorePattern.test(l)) return false;
      // Ignore pure numbers/dates
      const letters = l.match(/\p{L}/gu) ?? [];
      return letters.length >= 3;
    });

  return (lines[0] ?? '').slice(0, 120);
}

/** Generates a clean SKU suggestion from a product name, e.g. "Organic Almond Milk" -> "ORG-ALM-482". */
export function generateSkuFromName(name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const prefix =
    words.length >= 2
      ? `${words[0].slice(0, 3)}-${words[1].slice(0, 3)}`
      : (words[0] || 'PRD').slice(0, 6);
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return `${prefix}-${suffix}`;
}

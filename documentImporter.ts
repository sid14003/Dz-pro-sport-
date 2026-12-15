import zlib from 'zlib';

export type ImportFormat = 'csv' | 'json' | 'xlsx' | 'docx' | 'pdf';

export interface ImportedMatchCandidate {
  round: string;
  date: string;
  time: string;
  homeNameAr: string;
  homeNameLatin: string;
  awayNameAr: string;
  awayNameLatin: string;
  homeScore: number | null;
  awayScore: number | null;
  status: 'scheduled' | 'live' | 'finished' | 'postponed';
  groupLabel?: string;
  venueName?: string;
  postponedReason?: string;
  isDuplicate?: boolean;
  duplicateReason?: string;
  validationWarning?: string;
}

export interface ImportedTeamCandidate {
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  primaryColorHex?: string;
  accentColorHex?: string;
  logoUrl?: string;
  isDuplicate?: boolean;
  duplicateReason?: string;
}

export interface ImportedStandingCandidate {
  rank: number;
  teamNameAr: string;
  teamNameLatin: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  diff: number;
  points: number;
}

export interface ParsedDocumentOutput {
  format: ImportFormat;
  fileName: string;
  extractedText: string;
  headers: string[];
  rows: Record<string, string>[];
  matches: ImportedMatchCandidate[];
  teams: ImportedTeamCandidate[];
  standings: ImportedStandingCandidate[];
  warnings: string[];
}

export function detectImportFormat(fileName: string, mimeType = ''): ImportFormat | 'xls_legacy' | null {
  const lowerName = (fileName || '').trim().toLowerCase();
  const lowerMime = (mimeType || '').trim().toLowerCase();
  if (lowerName.endsWith('.csv') || lowerMime.includes('text/csv')) return 'csv';
  if (lowerName.endsWith('.json') || lowerMime.includes('application/json')) return 'json';
  if (
    lowerName.endsWith('.xlsx') ||
    lowerMime.includes('spreadsheetml.sheet')
  ) {
    return 'xlsx';
  }
  if (lowerName.endsWith('.xls') || lowerMime.includes('application/vnd.ms-excel')) {
    return 'xls_legacy';
  }
  if (
    lowerName.endsWith('.docx') ||
    lowerMime.includes('wordprocessingml.document')
  ) {
    return 'docx';
  }
  if (lowerName.endsWith('.pdf') || lowerMime.includes('application/pdf')) return 'pdf';
  return null;
}

export function normalizeArabicEntityText(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeXmlEntities(raw: string): string {
  return (raw || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec) || 32))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16) || 32));
}

/**
 * Lightweight pure-Node ZIP entry extractor (supports Store=0 and Deflate=8).
 */
export function extractZipTextEntries(buffer: Buffer): Map<string, string> {
  const entries = new Map<string, string>();
  const maxEntries = 200;

  // Locate End of Central Directory (0x06054b50) from end of archive
  let eocdOffset = -1;
  const searchStart = Math.max(0, buffer.length - 65558);
  for (let i = buffer.length - 22; i >= searchStart; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset >= 0) {
    const totalEntries = Math.min(maxEntries, buffer.readUInt16LE(eocdOffset + 10));
    let cdOffset = buffer.readUInt32LE(eocdOffset + 16);

    for (let idx = 0; idx < totalEntries && cdOffset + 46 <= buffer.length; idx++) {
      if (buffer.readUInt32LE(cdOffset) !== 0x02014b50) break;
      const compressionMethod = buffer.readUInt16LE(cdOffset + 10);
      const compressedSize = buffer.readUInt32LE(cdOffset + 20);
      const fileNameLen = buffer.readUInt16LE(cdOffset + 28);
      const extraLen = buffer.readUInt16LE(cdOffset + 30);
      const commentLen = buffer.readUInt16LE(cdOffset + 32);
      const localHeaderOffset = buffer.readUInt32LE(cdOffset + 42);

      const entryName = buffer
        .subarray(cdOffset + 46, cdOffset + 46 + fileNameLen)
        .toString('utf8');

      cdOffset += 46 + fileNameLen + extraLen + commentLen;

      if (
        !entryName.endsWith('.xml') &&
        !entryName.endsWith('.rels')
      ) {
        continue;
      }
      if (localHeaderOffset + 30 > buffer.length) continue;
      if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

      const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const dataEnd = Math.min(buffer.length, dataStart + compressedSize);
      if (dataEnd < dataStart || compressedSize > 25 * 1024 * 1024) continue;

      const slice = buffer.subarray(dataStart, dataEnd);
      try {
        const inflated =
          compressionMethod === 0
            ? slice
            : compressionMethod === 8
            ? zlib.inflateRawSync(slice)
            : null;
        if (inflated) {
          entries.set(entryName, inflated.toString('utf8'));
        }
      } catch {
        // Skip unreadable ZIP entry
      }
    }
    return entries;
  }

  throw new Error('ملف الأرشيف (XLSX / DOCX) غير صالح أو تالف.');
}

function detectDelimiter(sampleLine: string): string {
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestCount = -1;
  for (const ch of candidates) {
    const count = sampleLine.split(ch).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = ch;
    }
  }
  return best;
}

export function parseCsvToRows(rawText: string): { headers: string[]; rows: Record<string, string>[] } {
  const text = (rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstLine = text.split('\n').find((l) => l.trim().length > 0) || '';
  if (!firstLine) return { headers: [], rows: [] };
  const delim = detectDelimiter(firstLine);

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v.length > 0)) matrix.push(row);
  }

  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h, idx) => h || `col_${idx + 1}`);
  const rows = matrix.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] || '').trim();
    });
    return obj;
  });

  return { headers, rows };
}

function excelSerialToIsoDate(serial: number): string {
  // Excel epoch 1899-12-30
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return String(serial);
  const utcMs = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400 * 1000;
  return new Date(utcMs).toISOString().slice(0, 10);
}

function colRefToIndex(ref: string): number {
  const letters = (ref || '').replace(/[^A-Z]/gi, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

export function parseXlsxBuffer(buffer: Buffer): {
  headers: string[];
  rows: Record<string, string>[];
  extractedText: string;
} {
  const entries = extractZipTextEntries(buffer);
  const sharedStringsXml = entries.get('xl/sharedStrings.xml') || '';
  const sharedStrings: string[] = [];

  if (sharedStringsXml) {
    const siMatches = sharedStringsXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const textParts = Array.from(si.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g)).map((m) =>
        decodeXmlEntities(m[1])
      );
      sharedStrings.push(textParts.join(''));
    }
  }

  const sheetNames = Array.from(entries.keys())
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort();
  if (sheetNames.length === 0) {
    throw new Error('لم يتم العثور على أي ورقة بيانات صالحة داخل ملف Excel.');
  }

  const allTextLines: string[] = [];
  let primaryHeaders: string[] = [];
  const allRows: Record<string, string>[] = [];

  for (const sheetName of sheetNames) {
    const sheetXml = entries.get(sheetName) || '';
    const rowMatches = sheetXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];
    const sheetMatrix: string[][] = [];

    for (const rowXml of rowMatches) {
      const cells: string[] = [];
      const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRegex.exec(rowXml)) !== null) {
        const attrs = cellMatch[1] || '';
        const inner = cellMatch[2] || '';
        const refMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
        const typeMatch = attrs.match(/\bt="([^"]+)"/i);
        const colIdx = refMatch ? colRefToIndex(refMatch[1]) : cells.length;
        const cellType = typeMatch ? typeMatch[1] : 'n';

        let value = '';
        if (cellType === 'inlineStr') {
          const tParts = Array.from(inner.matchAll(/<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g)).map((m) =>
            decodeXmlEntities(m[1])
          );
          value = tParts.join('').trim();
        } else {
          const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          const rawVal = vMatch ? decodeXmlEntities(vMatch[1]).trim() : '';
          if (cellType === 's') {
            const idx = Number(rawVal);
            value = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : rawVal;
          } else if (cellType === 'b') {
            value = rawVal === '1' ? 'true' : 'false';
          } else {
            value = rawVal;
          }
        }
        while (cells.length <= colIdx) cells.push('');
        cells[colIdx] = value;
      }
      if (cells.some((c) => c.trim().length > 0)) {
        sheetMatrix.push(cells);
        allTextLines.push(cells.join(' | '));
      }
    }

    if (sheetMatrix.length > 1) {
      const headers = sheetMatrix[0].map((h, i) => h.trim() || `col_${i + 1}`);
      if (primaryHeaders.length === 0) primaryHeaders = headers;
      for (const r of sheetMatrix.slice(1)) {
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          let val = (r[idx] || '').trim();
          if (/date|تاريخ/i.test(h) && /^\d{5}(\.\d+)?$/.test(val)) {
            val = excelSerialToIsoDate(Number(val));
          }
          obj[h] = val;
        });
        allRows.push(obj);
      }
    }
  }

  return {
    headers: primaryHeaders,
    rows: allRows,
    extractedText: allTextLines.join('\n'),
  };
}

export function parseDocxBuffer(buffer: Buffer): {
  headers: string[];
  rows: Record<string, string>[];
  extractedText: string;
} {
  const entries = extractZipTextEntries(buffer);
  const docXml = entries.get('word/document.xml');
  if (!docXml) {
    throw new Error('ملف Word (.docx) لا يحتوي على word/document.xml صالح.');
  }

  const tables = docXml.match(/<w:tbl\b[\s\S]*?<\/w:tbl>/g) || [];
  let headers: string[] = [];
  const rows: Record<string, string>[] = [];

  for (const tbl of tables) {
    const trMatches = tbl.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
    const matrix: string[][] = [];
    for (const tr of trMatches) {
      const tcMatches = tr.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [];
      const cols = tcMatches.map((tc) => {
        const parts = Array.from(tc.matchAll(/<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g)).map((m) =>
          decodeXmlEntities(m[1])
        );
        return parts.join('').replace(/\s+/g, ' ').trim();
      });
      if (cols.some((c) => c.length > 0)) matrix.push(cols);
    }
    if (matrix.length > 1) {
      const tblHeaders = matrix[0].map((h, i) => h || `col_${i + 1}`);
      if (headers.length === 0) headers = tblHeaders;
      for (const r of matrix.slice(1)) {
        const obj: Record<string, string> = {};
        tblHeaders.forEach((h, i) => {
          obj[h] = r[i] || '';
        });
        rows.push(obj);
      }
    }
  }

  // Extract all paragraphs cleanly as readable text
  const pMatches = docXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
  const lines = pMatches
    .map((p) => {
      const parts = Array.from(p.matchAll(/<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g)).map((m) =>
        decodeXmlEntities(m[1])
      );
      return parts.join('').replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);

  return {
    headers,
    rows,
    extractedText: lines.join('\n'),
  };
}

function unescapePdfString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractTextTokensFromPdfContentStream(content: string): string[] {
  const lines: string[] = [];
  // Extract text inside Tj / TJ operators
  const tjArrayRegex = /\[([^\]]+)\]\s*TJ/g;
  let m: RegExpExecArray | null;
  while ((m = tjArrayRegex.exec(content)) !== null) {
    const inner = m[1];
    const parts = Array.from(inner.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)).map((p) =>
      unescapePdfString(p[1])
    );
    const joined = parts.join('').trim();
    if (joined) lines.push(joined);
  }
  const singleTjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|'|")/g;
  while ((m = singleTjRegex.exec(content)) !== null) {
    const val = unescapePdfString(m[1]).trim();
    if (val) lines.push(val);
  }
  return lines;
}

export function parsePdfBuffer(buffer: Buffer): {
  extractedText: string;
  warnings: string[];
} {
  const latin = buffer.toString('latin1');
  if (!latin.startsWith('%PDF-')) {
    throw new Error('الملف المرفوع ليس ملف PDF صالحاً.');
  }

  const chunks: string[] = [];
  // Scan uncompressed + FlateDecode streams
  const streamRegex = /<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\n?endstream/g;
  let match: RegExpExecArray | null;
  let streamsScanned = 0;

  while ((match = streamRegex.exec(latin)) !== null && streamsScanned < 200) {
    streamsScanned++;
    const dict = match[1] || '';
    const streamBodyLatin = match[2] || '';
    let decoded = streamBodyLatin;

    if (/\/FlateDecode\b/.test(dict)) {
      try {
        const rawBytes = Buffer.from(streamBodyLatin, 'latin1');
        decoded = zlib.inflateSync(rawBytes).toString('utf8');
      } catch {
        continue;
      }
    }

    const tokens = extractTextTokensFromPdfContentStream(decoded);
    if (tokens.length > 0) {
      chunks.push(tokens.join(' '));
    }
  }

  // Fallback for uncompressed PDFs outside streams
  if (chunks.length === 0) {
    const directTokens = extractTextTokensFromPdfContentStream(latin);
    if (directTokens.length > 0) chunks.push(directTokens.join('\n'));
  }

  const extractedText = chunks
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const warnings: string[] = [];
  if (!extractedText) {
    warnings.push(
      'يبدو أن ملف PDF ممسوح ضوئياً كصورة (Scanned PDF) ولا يحتوي على طبقة نصية. التقط صورة للصفحة واستخدم التحليل البصري بالذكاء الاصطناعي.'
    );
  }

  return { extractedText, warnings };
}

function getRowField(row: Record<string, string>, keys: string[]): string {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    map.set(k.trim().toLowerCase(), (v || '').trim());
  }
  for (const candidate of keys) {
    const val = map.get(candidate.toLowerCase());
    if (val) return val;
  }
  return '';
}

function parseNullableNumber(raw: string): number | null {
  if (!raw || raw === '-' || raw === '—') return null;
  const n = Number(raw.trim());
  return Number.isFinite(n) ? n : null;
}

export function mapRowsToStructuredEntities(rows: Record<string, string>[]): {
  matches: ImportedMatchCandidate[];
  teams: ImportedTeamCandidate[];
  standings: ImportedStandingCandidate[];
} {
  const matches: ImportedMatchCandidate[] = [];
  const teams: ImportedTeamCandidate[] = [];
  const standings: ImportedStandingCandidate[] = [];

  for (const row of rows) {
    const home = getRowField(row, [
      'home', 'homeTeam', 'homeNameAr', 'home_team', 'team1', 'المضيف', 'الفريق المستضيف', 'فريق 1',
    ]);
    const away = getRowField(row, [
      'away', 'awayTeam', 'awayNameAr', 'away_team', 'team2', 'الضيف', 'الفريق الضيف', 'فريق 2',
    ]);

    if (home && away) {
      const homeScore = parseNullableNumber(
        getRowField(row, ['homeScore', 'home_score', 'score1', 'goalsHome', 'نتيجة المضيف', 'أهداف المضيف'])
      );
      const awayScore = parseNullableNumber(
        getRowField(row, ['awayScore', 'away_score', 'score2', 'goalsAway', 'نتيجة الضيف', 'أهداف الضيف'])
      );
      const rawStatus = getRowField(row, ['status', 'الحالة']).toLowerCase();
      let status: ImportedMatchCandidate['status'] = 'scheduled';
      if (rawStatus.includes('post') || rawStatus.includes('مؤجل')) status = 'postponed';
      else if (rawStatus.includes('live') || rawStatus.includes('مباشر') || rawStatus.includes('جاري')) status = 'live';
      else if (rawStatus.includes('fin') || rawStatus.includes('منتهي') || (homeScore !== null && awayScore !== null)) {
        status = 'finished';
      }

      const dateVal = getRowField(row, ['date', 'matchDate', 'التاريخ']) || new Date().toISOString().slice(0, 10);
      const timeVal = getRowField(row, ['time', 'matchTime', 'التوقيت', 'الساعة']) || '16:00';
      const roundVal = getRowField(row, ['round', 'الجولة']) || 'الجولة 1';

      matches.push({
        round: roundVal,
        date: dateVal.slice(0, 10),
        time: timeVal.slice(0, 5),
        homeNameAr: home,
        homeNameLatin: getRowField(row, ['homeNameLatin', 'homeLatin']) || home,
        awayNameAr: away,
        awayNameLatin: getRowField(row, ['awayNameLatin', 'awayLatin']) || away,
        homeScore,
        awayScore,
        status,
        groupLabel: getRowField(row, ['group', 'groupLabel', 'المجموعة']) || undefined,
        venueName: getRowField(row, ['venue', 'stadium', 'الملعب']) || undefined,
      });
      continue;
    }

    const played = parseNullableNumber(getRowField(row, ['played', 'mp', 'لعب']));
    const pts = parseNullableNumber(getRowField(row, ['points', 'pts', 'نقاط', 'النقاط']));
    const standingTeam = getRowField(row, ['team', 'teamName', 'teamNameAr', 'الفريق', 'النادي']);
    if (standingTeam && (played !== null || pts !== null)) {
      const gf = parseNullableNumber(getRowField(row, ['goalsFor', 'gf', 'له'])) ?? 0;
      const ga = parseNullableNumber(getRowField(row, ['goalsAgainst', 'ga', 'عليه'])) ?? 0;
      standings.push({
        rank: parseNullableNumber(getRowField(row, ['rank', 'pos', '#', 'الترتيب'])) ?? standings.length + 1,
        teamNameAr: standingTeam,
        teamNameLatin: getRowField(row, ['teamNameLatin', 'teamLatin']) || standingTeam,
        played: played ?? 0,
        won: parseNullableNumber(getRowField(row, ['won', 'w', 'فاز', 'فوز'])) ?? 0,
        drawn: parseNullableNumber(getRowField(row, ['drawn', 'd', 'تعادل'])) ?? 0,
        lost: parseNullableNumber(getRowField(row, ['lost', 'l', 'خسر'])) ?? 0,
        goalsFor: gf,
        goalsAgainst: ga,
        diff: parseNullableNumber(getRowField(row, ['diff', 'gd', 'الفارق'])) ?? gf - ga,
        points: pts ?? 0,
      });
      continue;
    }

    const teamNameAr = getRowField(row, ['nameAr', 'name', 'team', 'club', 'الفريق', 'الاسم', 'النادي']);
    const teamNameLatin = getRowField(row, ['nameLatin', 'latin', 'englishName']);
    if (teamNameAr || teamNameLatin) {
      const ar = teamNameAr || teamNameLatin;
      const lat = teamNameLatin || teamNameAr;
      teams.push({
        nameAr: ar,
        nameLatin: lat,
        shortCode: getRowField(row, ['shortCode', 'code', 'الرمز']) || lat.slice(0, 3).toUpperCase(),
        primaryColorHex: getRowField(row, ['color', 'colorHex', 'primaryColorHex']) || '#066839',
        logoUrl: getRowField(row, ['logoUrl', 'logo', 'الشعار']) || undefined,
      });
    }
  }

  return { matches, teams, standings };
}

export function annotateDuplicatesAndValidate(params: {
  matches: ImportedMatchCandidate[];
  teams: ImportedTeamCandidate[];
  existingTeams?: Array<{ id: string; nameAr: string; nameLatin: string }>;
  existingMatches?: Array<{ date: string; homeNameAr?: string; homeNameLatin?: string; awayNameAr?: string; awayNameLatin?: string }>;
}): {
  matches: ImportedMatchCandidate[];
  teams: ImportedTeamCandidate[];
} {
  const existingTeamNames = new Set(
    (params.existingTeams || []).flatMap((t) => [
      normalizeArabicEntityText(t.nameAr),
      normalizeArabicEntityText(t.nameLatin),
    ])
  );

  const existingMatchKeys = new Set(
    (params.existingMatches || []).map((m) =>
      [
        (m.date || '').slice(0, 10),
        normalizeArabicEntityText(m.homeNameAr || m.homeNameLatin || ''),
        normalizeArabicEntityText(m.awayNameAr || m.awayNameLatin || ''),
      ].join('|')
    )
  );

  const seenBatchMatches = new Set<string>();
  const validatedMatches = params.matches.map((m) => {
    const key = [
      (m.date || '').slice(0, 10),
      normalizeArabicEntityText(m.homeNameAr || m.homeNameLatin),
      normalizeArabicEntityText(m.awayNameAr || m.awayNameLatin),
    ].join('|');

    let isDuplicate = false;
    let duplicateReason: string | undefined;
    let validationWarning: string | undefined;

    if (existingMatchKeys.has(key)) {
      isDuplicate = true;
      duplicateReason = 'مباراة مطابقة موجودة مسبقاً بنفس التاريخ والفريقين';
    } else if (seenBatchMatches.has(key)) {
      isDuplicate = true;
      duplicateReason = 'مكررة داخل نفس الملف المرفوع';
    }
    seenBatchMatches.add(key);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) {
      validationWarning = 'صيغة التاريخ غير قياسية (يفضل YYYY-MM-DD)';
    } else if (normalizeArabicEntityText(m.homeNameAr) === normalizeArabicEntityText(m.awayNameAr)) {
      validationWarning = 'اسم المستضيف والضيف متطابقان';
    }

    return {
      ...m,
      isDuplicate,
      duplicateReason,
      validationWarning,
    };
  });

  const seenBatchTeams = new Set<string>();
  const validatedTeams = params.teams.map((t) => {
    const nAr = normalizeArabicEntityText(t.nameAr);
    const nLat = normalizeArabicEntityText(t.nameLatin);
    let isDuplicate = false;
    let duplicateReason: string | undefined;
    if ((nAr && existingTeamNames.has(nAr)) || (nLat && existingTeamNames.has(nLat))) {
      isDuplicate = true;
      duplicateReason = 'الفريق مسجل مسبقاً في قاعدة البيانات';
    } else if ((nAr && seenBatchTeams.has(nAr)) || (nLat && seenBatchTeams.has(nLat))) {
      isDuplicate = true;
      duplicateReason = 'فريق مكرر داخل نفس الملف';
    }
    if (nAr) seenBatchTeams.add(nAr);
    if (nLat) seenBatchTeams.add(nLat);
    return {
      ...t,
      isDuplicate,
      duplicateReason,
    };
  });

  return { matches: validatedMatches, teams: validatedTeams };
}

export function parseDocumentBuffer(input: {
  fileName: string;
  mimeType?: string;
  base64Data?: string;
  textData?: string;
}): ParsedDocumentOutput {
  const detected = detectImportFormat(input.fileName, input.mimeType);
  if (detected === 'xls_legacy') {
    throw new Error(
      'صيغة Excel القديمة (.xls) الثنائية غير مدعومة لأسباب أمنية. يرجى حفظ الملف بصيغة (.xlsx) أو (.csv) وإعادة المحاولة.'
    );
  }
  if (!detected) {
    throw new Error(
      'صيغة الملف غير مدعومة. الصيغ المدعومة: CSV, JSON, Excel (.xlsx), Word (.docx), PDF.'
    );
  }

  const buffer = input.base64Data
    ? Buffer.from(input.base64Data.replace(/^data:[^;]+;base64,/, ''), 'base64')
    : Buffer.from(input.textData || '', 'utf8');

  if (buffer.byteLength === 0) {
    throw new Error('الملف المرفوع فارغ.');
  }
  if (buffer.byteLength > 15 * 1024 * 1024) {
    throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح (15MB).');
  }

  const warnings: string[] = [];
  let headers: string[] = [];
  let rows: Record<string, string>[] = [];
  let extractedText = '';
  let matches: ImportedMatchCandidate[] = [];
  let teams: ImportedTeamCandidate[] = [];
  let standings: ImportedStandingCandidate[] = [];

  if (detected === 'csv') {
    extractedText = buffer.toString('utf8');
    const parsed = parseCsvToRows(extractedText);
    headers = parsed.headers;
    rows = parsed.rows;
  } else if (detected === 'json') {
    extractedText = buffer.toString('utf8');
    let json: unknown;
    try {
      json = JSON.parse(extractedText.replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('ملف JSON غير صالح نحوياً.');
    }
    if (Array.isArray(json)) {
      rows = json
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const out: Record<string, string> = {};
          for (const [k, v] of Object.entries(item)) {
            out[k] = v === null || v === undefined ? '' : String(v);
          }
          return out;
        });
      headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    } else if (json && typeof json === 'object') {
      const obj = json as Record<string, unknown>;
      const rawMatches = Array.isArray(obj.matches) ? obj.matches : [];
      const rawTeams = Array.isArray(obj.teams)
        ? obj.teams
        : Array.isArray(obj.teamsToCreate)
        ? obj.teamsToCreate
        : [];
      const rawStandings = Array.isArray(obj.standings)
        ? obj.standings
        : Array.isArray(obj.standingsTable)
        ? obj.standingsTable
        : [];

      const convertObjList = (arr: unknown[]): Record<string, string>[] =>
        arr
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
          .map((x) => {
            const out: Record<string, string> = {};
            for (const [k, v] of Object.entries(x)) {
              out[k] = v === null || v === undefined ? '' : String(v);
            }
            return out;
          });

      const mappedMatches = mapRowsToStructuredEntities(convertObjList(rawMatches));
      const mappedTeams = mapRowsToStructuredEntities(convertObjList(rawTeams));
      const mappedStandings = mapRowsToStructuredEntities(convertObjList(rawStandings));
      matches = mappedMatches.matches;
      teams = mappedTeams.teams;
      standings = mappedStandings.standings;
      rows = [...convertObjList(rawMatches), ...convertObjList(rawTeams), ...convertObjList(rawStandings)];
      headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    }
  } else if (detected === 'xlsx') {
    const xlsxParsed = parseXlsxBuffer(buffer);
    headers = xlsxParsed.headers;
    rows = xlsxParsed.rows;
    extractedText = xlsxParsed.extractedText;
  } else if (detected === 'docx') {
    const docxParsed = parseDocxBuffer(buffer);
    headers = docxParsed.headers;
    rows = docxParsed.rows;
    extractedText = docxParsed.extractedText;
  } else if (detected === 'pdf') {
    const pdfParsed = parsePdfBuffer(buffer);
    extractedText = pdfParsed.extractedText;
    warnings.push(...pdfParsed.warnings);
  }

  if (rows.length > 0 && matches.length === 0 && teams.length === 0 && standings.length === 0) {
    const mapped = mapRowsToStructuredEntities(rows);
    matches = mapped.matches;
    teams = mapped.teams;
    standings = mapped.standings;
  }

  return {
    format: detected,
    fileName: input.fileName,
    extractedText: extractedText.slice(0, 60000),
    headers,
    rows: rows.slice(0, 500),
    matches: matches.slice(0, 400),
    teams: teams.slice(0, 400),
    standings: standings.slice(0, 100),
    warnings,
  };
}

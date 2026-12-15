import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  annotateDuplicatesAndValidate,
  detectImportFormat,
  parseDocumentBuffer,
} from '../server/documentImporter';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildMinimalZip(entries: Array<{ name: string; content: Buffer; deflate?: boolean }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const method = entry.deflate ? 8 : 0;
    const compressed = entry.deflate ? zlib.deflateRawSync(entry.content) : entry.content;
    const crc = crc32(entry.content);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(entry.content.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, compressed);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(entry.content.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + compressed.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

describe('Multi-Format Document Importer', () => {
  it('parses CSV files with BOM, Arabic headers, and quoted columns', () => {
    const csv =
      '\uFEFFround,date,time,home,away,homeScore,awayScore,status\n' +
      'الجولة 1,2026-10-12,18:00,"مولودية الجزائر","اتحاد العاصمة",2,1,finished\n' +
      'الجولة 2,2026-10-19,16:00,"شبيبة القبائل","شباب بلوزداد",,,scheduled\n';

    const out = parseDocumentBuffer({
      fileName: 'ligue1.csv',
      textData: csv,
    });

    assert.equal(out.format, 'csv');
    assert.equal(out.matches.length, 2);
    assert.equal(out.matches[0].homeNameAr, 'مولودية الجزائر');
    assert.equal(out.matches[0].homeScore, 2);
    assert.equal(out.matches[0].awayScore, 1);
    assert.equal(out.matches[0].status, 'finished');
    assert.equal(out.matches[1].status, 'scheduled');
  });

  it('parses structured JSON objects containing matches and teams', () => {
    const payload = JSON.stringify({
      teams: [{ nameAr: 'وفاق سطيف', nameLatin: 'ES Setif', shortCode: 'ESS' }],
      matches: [
        {
          round: 'الجولة 3',
          date: '2026-11-01',
          time: '19:00',
          home: 'وفاق سطيف',
          away: 'نادي بارادو',
          homeScore: 3,
          awayScore: 0,
        },
      ],
    });

    const out = parseDocumentBuffer({
      fileName: 'schedule.json',
      textData: payload,
    });

    assert.equal(out.format, 'json');
    assert.equal(out.teams.length, 1);
    assert.equal(out.teams[0].shortCode, 'ESS');
    assert.equal(out.matches.length, 1);
    assert.equal(out.matches[0].status, 'finished');
  });

  it('parses deflated XLSX ZIP spreadsheets with sharedStrings and sheet XML', () => {
    const sharedStrings = `<?xml version="1.0" encoding="UTF-8"?>
      <sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <si><t>round</t></si>
        <si><t>date</t></si>
        <si><t>home</t></si>
        <si><t>away</t></si>
        <si><t>homeScore</t></si>
        <si><t>awayScore</t></si>
        <si><t>الجولة 5</t></si>
        <si><t>2026-11-15</t></si>
        <si><t>شباب قسنطينة</t></si>
        <si><t>مولودية وهران</t></si>
      </sst>`;

    const sheet1 = `<?xml version="1.0" encoding="UTF-8"?>
      <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData>
          <row r="1">
            <c r="A1" t="s"><v>0</v></c>
            <c r="B1" t="s"><v>1</v></c>
            <c r="C1" t="s"><v>2</v></c>
            <c r="D1" t="s"><v>3</v></c>
            <c r="E1" t="s"><v>4</v></c>
            <c r="F1" t="s"><v>5</v></c>
          </row>
          <row r="2">
            <c r="A2" t="s"><v>6</v></c>
            <c r="B2" t="s"><v>7</v></c>
            <c r="C2" t="s"><v>8</v></c>
            <c r="D2" t="s"><v>9</v></c>
            <c r="E2"><v>1</v></c>
            <c r="F2"><v>0</v></c>
          </row>
        </sheetData>
      </worksheet>`;

    const xlsxBuf = buildMinimalZip([
      { name: 'xl/sharedStrings.xml', content: Buffer.from(sharedStrings, 'utf8'), deflate: true },
      { name: 'xl/worksheets/sheet1.xml', content: Buffer.from(sheet1, 'utf8'), deflate: true },
    ]);

    const out = parseDocumentBuffer({
      fileName: 'fixtures.xlsx',
      base64Data: xlsxBuf.toString('base64'),
    });

    assert.equal(out.format, 'xlsx');
    assert.equal(out.matches.length, 1);
    assert.equal(out.matches[0].homeNameAr, 'شباب قسنطينة');
    assert.equal(out.matches[0].awayNameAr, 'مولودية وهران');
    assert.equal(out.matches[0].homeScore, 1);
    assert.equal(out.matches[0].awayScore, 0);
  });

  it('parses DOCX ZIP tables from word/document.xml', () => {
    const docXml = `<?xml version="1.0" encoding="UTF-8"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>جدول البطولة</w:t></w:r></w:p>
          <w:tbl>
            <w:tr>
              <w:tc><w:p><w:r><w:t>home</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>away</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>date</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc><w:p><w:r><w:t>أولمبي الشلف</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>شبيبة الساورة</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>2026-12-01</w:t></w:r></w:p></w:tc>
            </w:tr>
          </w:tbl>
        </w:body>
      </w:document>`;

    const docxBuf = buildMinimalZip([
      { name: 'word/document.xml', content: Buffer.from(docXml, 'utf8'), deflate: true },
    ]);

    const out = parseDocumentBuffer({
      fileName: 'program.docx',
      base64Data: docxBuf.toString('base64'),
    });

    assert.equal(out.format, 'docx');
    assert.equal(out.matches.length, 1);
    assert.equal(out.matches[0].homeNameAr, 'أولمبي الشلف');
    assert.equal(out.matches[0].awayNameAr, 'شبيبة الساورة');
    assert.match(out.extractedText, /جدول البطولة/);
  });

  it('extracts text from FlateDecode PDF content streams', () => {
    const streamContent = 'BT /F1 12 Tf 72 720 Td (MCA 2 - 1 USMA 2026-11-20) Tj ET';
    const deflated = zlib.deflateSync(Buffer.from(streamContent, 'utf8'));
    const pdfBuf = Buffer.concat([
      Buffer.from('%PDF-1.4\n1 0 obj\n<< /Length ' + deflated.length + ' /Filter /FlateDecode >>\nstream\n', 'latin1'),
      deflated,
      Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
    ]);

    const out = parseDocumentBuffer({
      fileName: 'results.pdf',
      base64Data: pdfBuf.toString('base64'),
    });

    assert.equal(out.format, 'pdf');
    assert.match(out.extractedText, /MCA 2 - 1 USMA/);
    assert.equal(out.warnings.length, 0);
  });

  it('rejects legacy binary .xls files safely', () => {
    assert.equal(detectImportFormat('old.xls'), 'xls_legacy');
    assert.throws(
      () => parseDocumentBuffer({ fileName: 'old.xls', textData: 'binary' }),
      /\.xlsx/
    );
  });

  it('detects existing duplicates, intra-file duplicates, and invalid match rows', () => {
    const out = annotateDuplicatesAndValidate({
      existingTeams: [{ id: 't1', nameAr: 'مولودية الجزائر', nameLatin: 'MC Alger' }],
      existingMatches: [
        {
          date: '2026-10-12',
          homeNameAr: 'مولودية الجزائر',
          awayNameAr: 'اتحاد العاصمة',
        },
      ],
      teams: [
        { nameAr: 'مولودية الجزائر', nameLatin: 'MC Alger', shortCode: 'MCA' },
        { nameAr: 'شباب بلوزداد', nameLatin: 'CR Belouizdad', shortCode: 'CRB' },
        { nameAr: 'شباب بلوزداد', nameLatin: 'CR Belouizdad', shortCode: 'CRB' },
      ],
      matches: [
        {
          round: '1',
          date: '2026-10-12',
          time: '18:00',
          homeNameAr: 'مولودية الجزائر',
          homeNameLatin: 'MCA',
          awayNameAr: 'اتحاد العاصمة',
          awayNameLatin: 'USMA',
          homeScore: 2,
          awayScore: 1,
          status: 'finished',
        },
        {
          round: '2',
          date: 'bad-date',
          time: '18:00',
          homeNameAr: 'شبيبة القبائل',
          homeNameLatin: 'JSK',
          awayNameAr: 'شبيبة القبائل',
          awayNameLatin: 'JSK',
          homeScore: null,
          awayScore: null,
          status: 'scheduled',
        },
      ],
    });

    assert.equal(out.teams[0].isDuplicate, true);
    assert.equal(out.teams[1].isDuplicate, false);
    assert.equal(out.teams[2].isDuplicate, true);
    assert.equal(out.matches[0].isDuplicate, true);
    assert.ok(out.matches[1].validationWarning);
  });
});

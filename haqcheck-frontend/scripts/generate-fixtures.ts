import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

function createMinimalPng(width: number, height: number): Buffer {
  // Minimal valid RGBA PNG using Node zlib
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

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

  function chunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Raw scanlines: 1 filter byte (0) + width * 3 RGB bytes per row
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height, 255);
  for (let y = 0; y < height; y++) {
    raw[y * rowSize] = 0; // filter None
    // Draw a simple dark horizontal stripe in the middle
    if (y >= Math.floor(height / 3) && y <= Math.floor((2 * height) / 3)) {
      for (let x = 4; x < width - 4; x++) {
        const idx = y * rowSize + 1 + x * 3;
        raw[idx] = 20;
        raw[idx + 1] = 20;
        raw[idx + 2] = 20;
      }
    }
  }

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  const fixturesDir = path.resolve(process.cwd(), '..', 'test', 'fixtures');
  fs.mkdirSync(fixturesDir, { recursive: true });

  // (a) Multi-page text PDF (3 pages, repeated header & footer)
  const pdfA = await PDFDocument.create();
  const font = await pdfA.embedFont(StandardFonts.Helvetica);
  const pagesContent = [
    [
      'Consumer Electricity Bill Summary',
      'Consumer Name: Tariq Mahmood',
      'Reference Number: 14-14112-0987654-U',
      'Billing Month: December 2026',
    ],
    [
      'Meter Reading and Units Consumed',
      'Previous Reading: 12450 kWh',
      'Current Reading: 12810 kWh',
      'Total Units Consumed: 360 kWh',
    ],
    [
      'Tariff and Dispute Resolution Notice',
      'NEPRA tariff adjustment clause 42 applies to residential slabs.',
      'For late payment surcharge waiver, file within 3 working days.',
      'Helpline: 118 or SMS 8118.',
    ],
  ];

  for (const lines of pagesContent) {
    const page = pdfA.addPage([595, 842]);
    page.drawText('HAQCHECK TEST DOCUMENT', { x: 50, y: 800, size: 10, font });
    let y = 740;
    for (const line of lines) {
      page.drawText(line, { x: 50, y, size: 12, font });
      y -= 24;
    }
    page.drawText('Confidential - Standard Footer', { x: 50, y: 40, size: 10, font });
  }
  fs.writeFileSync(path.join(fixturesDir, 'a-multipage-text.pdf'), await pdfA.save());

  // (b) Scanned/image-only PDF (embedded PNG, no text operators)
  const pngBuf = createMinimalPng(64, 32);
  const pdfB = await PDFDocument.create();
  const embeddedPng = await pdfB.embedPng(pngBuf);
  const pageB = pdfB.addPage([595, 842]);
  pageB.drawImage(embeddedPng, { x: 50, y: 600, width: 300, height: 150 });
  pageB.drawRectangle({ x: 50, y: 500, width: 200, height: 20, color: rgb(0.9, 0.9, 0.9) });
  fs.writeFileSync(path.join(fixturesDir, 'b-scanned-image-only.pdf'), await pdfB.save());

  // (c) PNG image
  fs.writeFileSync(path.join(fixturesDir, 'c-text-photo.png'), pngBuf);

  // (d) Plain .txt
  fs.writeFileSync(
    path.join(fixturesDir, 'd-plain-text.txt'),
    'Electricity Supply Agreement\n\nSection 1: Pay-\nment Terms\n\n\n\nAll bills must be settled by the due date.\n'
  );

  // (e) Corrupt PDF
  fs.writeFileSync(
    path.join(fixturesDir, 'e-corrupt.pdf'),
    Buffer.from('%PDF-1.4\n%%CORRUPTED_BINARY_STREAM_0000_INVALID', 'utf8')
  );

  // (f) Oversize file (> 4 MB)
  const oversizeBytes = Buffer.alloc(4 * 1024 * 1024 + 256 * 1024, 'A');
  fs.writeFileSync(path.join(fixturesDir, 'f-oversize.txt'), oversizeBytes);

  // (g) Unsupported type
  fs.writeFileSync(
    path.join(fixturesDir, 'g-unsupported.csv'),
    'col1,col2\nval1,val2\n'
  );

  console.log(`[fixtures] Generated 7 test fixtures in ${fixturesDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

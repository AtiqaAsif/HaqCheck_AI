import fs from 'node:fs';
import path from 'node:path';
import { chunkDocument } from '../lib/chunking';
import { Chunk, PageInfo } from '../lib/contracts';
import { cleanPageText, formatCanonicalText } from '../lib/text-cleaning';

export interface PrecomputedSample {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  description: string;
  pageCount: number;
  pages: PageInfo[];
  text: string;
  chunks: Chunk[];
}

const SAMPLE_META: Record<string, { title: string; description: string }> = {
  'electricity-bill': {
    title: 'Sample Electricity Bill (LESCO)',
    description: 'Fictional Pakistani electricity bill with due date, units, and late surcharge terms.',
  },
  'tenancy-contract': {
    title: 'Sample Tenancy Agreement',
    description: 'Fictional residential tenancy contract with rent, deposit, and notice clauses.',
  },
};

function main() {
  const projectRoot = process.cwd();
  const samplesDir = path.resolve(projectRoot, '..', 'samples');
  const outPath = path.resolve(projectRoot, 'lib', 'samples-index.json');

  const samples: PrecomputedSample[] = [];
  if (fs.existsSync(samplesDir)) {
    const entries = fs.readdirSync(samplesDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!['.txt', '.md'].includes(ext)) continue;

      const id = path.basename(entry.name, ext);
      const raw = fs.readFileSync(path.join(samplesDir, entry.name), 'utf8');
      const rawPages = raw.includes('\f') ? raw.split('\f') : [raw];
      const pages: PageInfo[] = rawPages.map((p, idx) => {
        const cleaned = cleanPageText(p);
        return {
          page: idx + 1,
          text: cleaned,
          source: 'text',
          charCount: cleaned.length,
        };
      });

      const docId = `sample_${id}`;
      const chunks = chunkDocument({
        docId,
        source: 'document',
        title: entry.name,
        pages,
      });

      const meta = SAMPLE_META[id] ?? {
        title: id.replace(/[-_]+/g, ' '),
        description: `Precomputed sample document (${entry.name}).`,
      };

      samples.push({
        id,
        title: meta.title,
        filename: entry.name,
        mimeType: ext === '.md' ? 'text/markdown' : 'text/plain',
        description: meta.description,
        pageCount: pages.length,
        pages,
        text: formatCanonicalText(pages),
        chunks,
      });
    }
  }

  fs.writeFileSync(
    outPath,
    JSON.stringify({ generatedAt: new Date().toISOString(), samples }, null, 2)
  );
  console.log(
    `[samples:build] Wrote ${samples.length} precomputed samples to ${path.relative(projectRoot, outPath)}`
  );
}

main();

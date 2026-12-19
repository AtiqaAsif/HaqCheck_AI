import fs from 'node:fs';
import path from 'node:path';
import { chunkDocument } from '../lib/chunking';
import { Chunk } from '../lib/contracts';
import { cleanPageText } from '../lib/text-cleaning';

interface FrontMatter {
  title?: string;
  sourceUrl?: string;
  sourceDate?: string;
  body: string;
}

function parseFrontMatter(raw: string): FrontMatter {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { body: raw };

  const header = match[1];
  const body = match[2];
  const extract = (key: string) => {
    const m = header.match(new RegExp(`^${key}:\\s*["']?(.+?)["']?\\s*$`, 'mi'));
    return m ? m[1].trim() : undefined;
  };

  return {
    title: extract('title'),
    sourceUrl: extract('sourceUrl') || extract('source_url'),
    sourceDate: extract('sourceDate') || extract('source_date') || extract('retrieved_date'),
    body,
  };
}

function titleFromFilename(filename: string): string {
  return (
    path
      .basename(filename, path.extname(filename))
      .replace(/^_+/, '')
      .replace(/[-_]+/g, ' ')
      .trim() || filename
  );
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function collectKbChunks(kbDirs: string[]): Chunk[] {
  const allChunks: Chunk[] = [];
  const seenFiles = new Set<string>();

  for (const dir of kbDirs) {
    if (!fs.existsSync(dir)) continue;

    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!['.md', '.txt', '.json'].includes(ext)) continue;
      if (seenFiles.has(entry.name)) continue;
      seenFiles.add(entry.name);

      const fullPath = path.join(dir, entry.name);
      const raw = fs.readFileSync(fullPath, 'utf8');

      if (ext === '.json') {
        const parsed = JSON.parse(raw) as unknown;
        const items = Array.isArray(parsed) ? parsed : [parsed];
        items.forEach((item, idx) => {
          if (!item || typeof item !== 'object') return;
          const rec = item as Record<string, unknown>;
          const text = cleanPageText(String(rec.text ?? rec.content ?? ''));
          if (!text) return;
          const title = String(rec.title ?? `${titleFromFilename(entry.name)} #${idx + 1}`);
          const idBase = slugify(String(rec.id ?? `${entry.name}_${idx}`));
          const sourceUrl = rec.sourceUrl ?? rec.source_url;
          const sourceDate = rec.sourceDate ?? rec.source_date ?? rec.retrieved_date;

          allChunks.push(
            ...chunkDocument({
              docId: `kb_${idBase}`,
              source: 'kb',
              title,
              pages: [{ page: 1, text }],
              sourceUrl: sourceUrl ? String(sourceUrl) : undefined,
              sourceDate: sourceDate ? String(sourceDate) : undefined,
            })
          );
        });
      } else {
        const fm = ext === '.md' ? parseFrontMatter(raw) : { body: raw };
        const text = cleanPageText(fm.body);
        if (!text) continue;
        const title = fm.title || titleFromFilename(entry.name);
        const idBase = slugify(entry.name);
        allChunks.push(
          ...chunkDocument({
            docId: `kb_${idBase}`,
            source: 'kb',
            title,
            pages: [{ page: 1, text }],
            sourceUrl: fm.sourceUrl,
            sourceDate: fm.sourceDate,
          })
        );
      }
    }
  }

  return allChunks;
}

const projectRoot = process.cwd();
const repoKbDir = path.resolve(projectRoot, '..', 'kb');
const localKbDir = path.resolve(projectRoot, 'kb');
const outPath = path.resolve(projectRoot, 'lib', 'kb-index.json');

const chunks = collectKbChunks([repoKbDir, localKbDir]);
fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), chunks }, null, 2));
console.log(`[kb:build] Wrote ${chunks.length} KB chunks to ${path.relative(projectRoot, outPath)}`);

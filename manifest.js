import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MANIFEST_PATH = join(dirname(fileURLToPath(import.meta.url)), 'media-manifest.json');
const MAX_ENTRIES = 500;

export function readManifest() {
  if (!existsSync(MANIFEST_PATH)) return [];
  try {
    const data = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function appendManifest(entry) {
  const items = readManifest();
  const record = { ...entry, savedAt: new Date().toISOString() };
  const deduped = items.filter(i => i.publicId !== record.publicId);
  deduped.unshift(record);
  writeFileSync(MANIFEST_PATH, JSON.stringify(deduped.slice(0, MAX_ENTRIES), null, 2));
  return record;
}

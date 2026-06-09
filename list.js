import { cloudinary } from './client.js';
import { readManifest } from './manifest.js';
import { fileURLToPath } from 'node:url';

const DEFAULT_PREFIXES = ['generated/', 'carousel/'];

async function listByPrefix(prefix, type, max) {
  const result = await cloudinary.api.resources({
    type: 'upload',
    resource_type: type,
    prefix,
    max_results: max,
    direction: 'desc',
  });
  return result.resources;
}

export async function listMedia({ type = 'image', prefix, max = 100, tag } = {}) {
  if (tag) {
    const result = await cloudinary.api.resources_by_tag(tag, {
      resource_type: type,
      max_results: max,
      direction: 'desc',
    });
    return result.resources;
  }
  if (prefix) {
    return listByPrefix(prefix, type, max);
  }
  const batches = await Promise.all(
    DEFAULT_PREFIXES.map(p => listByPrefix(p, type, max))
  );
  const seen = new Set();
  const merged = [];
  for (const batch of batches) {
    for (const r of batch) {
      if (seen.has(r.public_id)) continue;
      seen.add(r.public_id);
      merged.push(r);
    }
  }
  merged.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return merged.slice(0, max);
}

export { readManifest };

const isMain = process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase();
if (isMain) {
  const args = process.argv.slice(2);
  const opts = { type: 'image' };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--video') opts.type = 'video';
    else if (args[i] === '--tag') opts.tag = args[++i];
    else if (args[i] === '--prefix') opts.prefix = args[++i];
    else if (args[i] === '--max') opts.max = Number(args[++i]);
  }
  listMedia(opts)
    .then(rs => {
      if (!rs.length) { console.log('(no media found)'); return; }
      for (const r of rs) {
        console.log(`${r.created_at}  ${r.resource_type}/${r.format}  ${r.public_id}`);
        console.log(`  ${r.secure_url}`);
      }
    })
    .catch(e => { console.error('List failed:', e.message); process.exit(1); });
}

import { cloudinary } from './client.js';
import { readManifest } from './manifest.js';
import express from 'express';
import multer from 'multer';
import { uploadMedia } from './upload.js';
import { mkdirSync } from 'node:fs';

mkdirSync('./tmp', { recursive: true });
const upload = multer({ dest: './tmp/' });
const app = express();
app.use(express.static('public'));

const DEFAULT_PREFIXES = ['generated/', 'carousel/'];

function mapResource(r) {
  return {
    url: r.secure_url,
    publicId: r.public_id,
    type: r.resource_type,
    format: r.format,
    bytes: r.bytes,
    width: r.width,
    height: r.height,
    duration: r.duration,
    createdAt: r.created_at,
    tags: r.tags ?? [],
  };
}

async function listByPrefix(prefix, type, max) {
  const r = await cloudinary.api.resources({
    type: 'upload',
    resource_type: type,
    prefix,
    max_results: max,
    direction: 'desc',
  });
  return r.resources;
}

async function listMedia({ type = 'image', tag, prefix, max = 200 }) {
  if (tag) {
    const r = await cloudinary.api.resources_by_tag(tag, {
      resource_type: type,
      max_results: max,
      direction: 'desc',
    });
    return r.resources;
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

app.get('/api/media', async (req, res) => {
  try {
    const type = req.query.type === 'video' ? 'video' : 'image';
    const resources = await listMedia({
      type,
      tag: req.query.tag,
      prefix: req.query.prefix,
    });
    res.json(resources.map(mapResource));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/manifest', (_req, res) => {
  res.json(readManifest());
});

app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const tags = req.body.tags ? req.body.tags.split(',').map(s => s.trim()).filter(Boolean) : [];
    const result = await uploadMedia(req.file.path, { tags, source: req.file.originalname });
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Gallery running: http://localhost:${port}`);
});

import 'dotenv/config';
import OpenAI from 'openai';
import { writeFileSync, mkdirSync, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { uploadMedia } from './upload.js';

const openai = new OpenAI();

// === Edit for each video ===
const PROMPT = 'A soft 3D clay mascot with > < eyes waves at the camera on a dark grid background with warm orange rim light.';
const SLUG = 'mascot-wave';
const TAGS = ['video', 'mascot'];
// ==========================

async function downloadToFile(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  await pipeline(res.body, createWriteStream(dest));
}

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.error('Missing OPENAI_API_KEY in .env');
    process.exit(1);
  }

  mkdirSync('./output', { recursive: true });
  const dateSlug = new Date().toISOString().slice(0, 10);
  const baseName = `${SLUG}-${dateSlug}`;

  console.log('Creating video with Sora...');
  let video = await openai.videos.create({
    model: 'sora-2',
    prompt: PROMPT,
    size: '1280x720',
    seconds: '8',
  });

  console.log(`Job ${video.id} — status: ${video.status}`);
  while (video.status === 'queued' || video.status === 'in_progress') {
    await new Promise(r => setTimeout(r, 5000));
    video = await openai.videos.retrieve(video.id);
    console.log(`  ${video.status}...`);
  }

  if (video.status !== 'completed') {
    throw new Error(`Video generation failed: ${video.status}`);
  }

  const localPath = `./output/${baseName}.mp4`;
  if (video.url) {
    await downloadToFile(video.url, localPath);
  } else {
    const content = await openai.videos.downloadContent(video.id);
    const buf = Buffer.from(await content.arrayBuffer());
    writeFileSync(localPath, buf);
  }
  console.log(`Saved local: ${localPath}`);

  console.log('Uploading to Cloudinary...');
  const upload = await uploadMedia(localPath, {
    folder: `generated/videos/${dateSlug.slice(0, 7)}`,
    publicId: baseName,
    tags: TAGS,
    source: `sora:${SLUG}`,
  });

  console.log('\n=== Video ready ===');
  console.log(JSON.stringify(upload, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });

#!/usr/bin/env node
// 万劫问仙 · 美术素材 API 生成管线
// 用法：
//   node scripts/gen_assets.mjs [--kind textures|portraits|beasts|items|runes|ui|all]
//                               [--key sky_dawn] [--dry-run]
// 读取 assets/prompts.json，调用可配置的图像生成服务，保存到 public/assets/gen/<key>.png，
// 并写入 public/assets/gen/manifest.json（key、kind、prompt、model、size、file、generatedAt）。
// 环境变量（可写进 .env.local）：
//   VITE_IMAGE_API_BASE   例：https://api.example.com/v1
//   VITE_IMAGE_API_KEY    图像服务密钥（也兼容 VITE_AI_API_KEY）
//   VITE_IMAGE_MODEL      例：gpt-image-1 / doubao-seedream / flux
// 说明：当前会话使用 OpenCode Go（/zen/go/v1）只提供 chat/completions，无 /images/generations，
//       故真实出图需另配图像服务；未配置密钥时本脚本只生成 manifest 清单与占位 PNG 表示缺口。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { paintProcedural, hasPainter, encodePng as encodeProcPng } from './procgen.mjs';
import { paintSprite, hasSpritePainter } from './procgen-sprites.mjs';

const root = process.cwd();
const genDir = path.join(root, 'public', 'assets', 'gen');
const promptsFile = path.join(root, 'assets', 'prompts.json');
const manifestFile = path.join(genDir, 'manifest.json');

function loadEnvFile() {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}
loadEnvFile();

function parseArgs(argv) {
  const opts = { kind: 'all', key: null, dryRun: false, source: 'auto' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--kind') opts.kind = argv[++i] ?? 'all';
    else if (a === '--key') opts.key = argv[++i] ?? null;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--source') opts.source = argv[++i] ?? 'auto';
    else if (a === '--force') opts.force = true;
    else if (a === '--help' || a === '-h') {
      console.log('用法: node scripts/gen_assets.mjs [--kind textures|portraits|beasts|items|runes|ui|all] [--key KEY] [--source auto|procedural|api] [--force] [--dry-run]');
      process.exit(0);
    }
  }
  return opts;
}

/** 生成一张最小有效 PNG（纯色占位） */
function makePlaceholderPng(width, height, rgb = [70, 110, 130]) {
  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td), 0);
    return Buffer.concat([len, td, crc]);
  };
  const w = Math.max(1, Math.min(width, 256));
  const h = Math.max(1, Math.min(height, 256));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = rgb[0];
      raw[o + 1] = rgb[1];
      raw[o + 2] = rgb[2];
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function generateImage({ prompt, negative, size, model, baseUrl, apiKey }) {
  const [w, h] = size.split('x').map(Number);
  const url = `${baseUrl.replace(/\/$/, '')}/images/generations`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, prompt: negative ? `${prompt}。避免：${negative}` : prompt, n: 1, size }),
    signal: AbortSignal.timeout(120000),
  });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    throw new Error(`HTTP ${res.status} ${text}`);
  }
  const data = await res.json();
  const item = data?.data?.[0] ?? data?.output?.[0] ?? data?.[0];
  if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (item?.url) {
    const imgRes = await fetch(item.url);
    if (!imgRes.ok) throw new Error(`图片下载失败 HTTP ${imgRes.status}`);
    return Buffer.from(await imgRes.arrayBuffer());
  }
  throw new Error('响应中没有 b64_json 或 url');
}

const opts = parseArgs(process.argv.slice(2));
const catalog = JSON.parse(fs.readFileSync(promptsFile, 'utf8'));
const baseUrl = process.env.VITE_IMAGE_API_BASE || '';
const apiKey = process.env.VITE_IMAGE_API_KEY || '';
const model = process.env.VITE_IMAGE_MODEL || '';
const canGenerate = Boolean(baseUrl && apiKey && model);
const wantProcedural = opts.source === 'procedural' || (opts.source === 'auto' && !canGenerate);

/** 用本地程序化画家绘制一张真图（天空/地表/水面法线/立绘/灵兽/图标/符纹/UI 共 25 项） */
function makeProceduralPng(key, width, height) {
  if (hasSpritePainter(key)) {
    const R = paintSprite(key, width, height);
    return encodeProcPng(R);
  }
  if (hasPainter(key)) {
    const R = paintProcedural(key, width, height);
    return encodeProcPng(R);
  }
  return null;
}

fs.mkdirSync(genDir, { recursive: true });
let manifest = {};
if (fs.existsSync(manifestFile)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    // 兼容旧版清单：只取 assets 映射，并过滤掉非对象条目（防止 updatedAt/style 等字段混入）
    const raw = parsed && typeof parsed === 'object' && parsed.assets && typeof parsed.assets === 'object' ? parsed.assets : parsed;
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw)) {
        if (v && typeof v === 'object' && !Array.isArray(v)) manifest[k] = v;
      }
    }
  } catch {
    manifest = {};
  }
}

const selected = catalog.assets.filter((a) => {
  if (opts.key) return a.key === opts.key;
  return opts.kind === 'all' || a.kind === opts.kind;
});

if (selected.length === 0) {
  console.error('没有匹配的素材项（检查 --kind / --key）');
  process.exit(1);
}

let generated = 0;
let skipped = 0;
for (const asset of selected) {
  const file = path.join(genDir, `${asset.key}.png`);
  const rel = `assets/gen/${asset.key}.png`;
  const prompt = `${catalog.style}。${asset.prompt}`;
  if (opts.dryRun) {
    console.log(`[dry-run] ${asset.key} (${asset.kind}, ${asset.size}) → ${rel}`);
    continue;
  }
  const procBuf = (wantProcedural && !opts.dryRun) ? makeProceduralPng(asset.key, ...asset.size.split('x').map(Number)) : null;
  if (wantProcedural) {
    if (fs.existsSync(file) && manifest[asset.key]?.source === 'procedural' && manifest[asset.key]?.size === asset.size && !opts.force && !process.env.FORCE_ASSETS) {
      skipped += 1;
      continue;
    }
    if (procBuf) {
      fs.writeFileSync(file, procBuf);
      manifest[asset.key] = {
        key: asset.key,
        kind: asset.kind,
        prompt,
        model: 'procedural',
        size: asset.size,
        file: rel,
        source: 'procedural',
        generatedAt: new Date().toISOString(),
      };
      generated += 1;
      console.log(`✓ ${asset.key} → ${rel} (程序化, ${(procBuf.length / 1024).toFixed(0)} KB)`);
    } else {
      console.error(`✗ ${asset.key} 无程序化画家`);
    }
    continue;
  }
  if (canGenerate) {
    if (fs.existsSync(file) && manifest[asset.key]?.prompt === prompt && !process.env.FORCE_ASSETS) {
      skipped += 1;
      continue;
    }
    try {
      const buf = await generateImage({ prompt, negative: catalog.negative, size: asset.size, model, baseUrl, apiKey });
      fs.writeFileSync(file, buf);
      manifest[asset.key] = {
        key: asset.key,
        kind: asset.kind,
        prompt,
        model,
        size: asset.size,
        file: rel,
        source: 'api',
        generatedAt: new Date().toISOString(),
      };
      generated += 1;
      console.log(`✓ ${asset.key} → ${rel} (${(buf.length / 1024).toFixed(0)} KB)`);
    } catch (err) {
      console.error(`✗ ${asset.key} 生成失败：${err.message}`);
    }
  } else {
    // 未配置图像服务：写出占位图并标注缺口
    if (!fs.existsSync(file)) {
      const [w, h] = asset.size.split('x').map(Number);
      fs.writeFileSync(file, makePlaceholderPng(w, h));
    }
    manifest[asset.key] = {
      key: asset.key,
      kind: asset.kind,
      prompt,
      model: model || 'placeholder',
      size: asset.size,
      file: rel,
      source: 'placeholder',
      generatedAt: new Date().toISOString(),
    };
    generated += 1;
    console.log(`· ${asset.key} 占位图（未配置 VITE_IMAGE_API_*，待真实出图）→ ${rel}`);
  }
}

fs.writeFileSync(manifestFile, JSON.stringify({ updatedAt: new Date().toISOString(), style: catalog.style, assets: manifest }, null, 2) + '\n');
console.log(`完成：${generated} 张写入，${skipped} 张已存在跳过，产出 ${manifestFile}`);
if (!canGenerate && !opts.dryRun) {
  console.log('未配置 VITE_IMAGE_API_*：本轮已用本地程序化画家出图（source: procedural）；配置后可加 --source api 走真实图像 API。');
}

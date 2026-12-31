// 万劫问仙 · 真实 AI API 冒烟脚本
// 从环境变量或 .env.local 读取 VITE_AI_API_KEY，向 OpenCode Go（或自定义）端点发一条最小请求并校验 JSON。
// 用法：node scripts/ai-smoke.mjs [prompt]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseEnvFile(path) {
  const out = {};
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

const env = { ...parseEnvFile(resolve(root, '.env.local')), ...process.env };
const apiKey = env.VITE_AI_API_KEY || env.OPENCODE_API_KEY || '';
if (!apiKey) {
  console.error('缺少密钥：请在 .env.local 里设置 VITE_AI_API_KEY=...');
  process.exit(1);
}
const baseUrl = (env.AI_BASE_URL || 'https://opencode.ai/zen/go/v1').replace(/\/+$/, '');
const model = env.AI_MODEL || 'deepseek-v4.1-flash';
const prompt = process.argv[2] || '用一句仙侠风格的景物描写打招呼（不超过 30 字）。';

const started = Date.now();
const res = await fetch(`${baseUrl}/chat/completions`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
    'x-opencode-session': `wjxx-smoke-${Date.now().toString(36)}`,
  },
  body: JSON.stringify({
    model,
    messages: [
      { role: 'system', content: '你只返回一个 JSON 对象，不要额外解释。' },
      { role: 'user', content: `${prompt}\n输出 JSON：{"ok": true, "text": "..."}` },
    ],
    temperature: 0.7,
    max_tokens: 200,
    stream: false,
  }),
});

const raw = await res.text();
const ms = Date.now() - started;
if (!res.ok) {
  console.error(`HTTP ${res.status} (${ms}ms): ${raw.slice(0, 500)}`);
  process.exit(1);
}
let body;
try {
  body = JSON.parse(raw);
} catch {
  console.error('响应不是 JSON：', raw.slice(0, 500));
  process.exit(1);
}
const content = body?.choices?.[0]?.message?.content ?? '';
console.log(`HTTP 200 · ${ms}ms · model=${body?.model ?? model}`);
if (body?.usage) {
  const u = body.usage;
  console.log(
    `tokens：prompt=${u.prompt_tokens ?? '?'} completion=${u.completion_tokens ?? '?'} total=${u.total_tokens ?? '?'}`,
  );
}
console.log('内容：', content);
const m = content.match(/\{[\s\S]*\}/);
if (!m) {
  console.error('模型输出里没有 JSON 对象');
  process.exit(1);
}
try {
  const parsed = JSON.parse(m[0]);
  if (parsed.ok !== true) {
    console.error('JSON 校验失败：ok 不是 true', parsed);
    process.exit(1);
  }
  console.log('AI 冒烟通过：', parsed);
} catch (e) {
  console.error('JSON 解析失败：', e.message);
  process.exit(1);
}

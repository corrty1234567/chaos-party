import { cp, mkdir, writeFile } from 'node:fs/promises';

const raw = process.env.PUBLIC_WS_URL?.trim();
if (process.env.VERCEL && !raw) {
  throw new Error('請在 Vercel 設定 PUBLIC_WS_URL，例如 wss://your-backend.onrender.com/ws');
}
let websocket = '';
if (raw) {
  const url = new URL(raw);
  if (!['ws:', 'wss:'].includes(url.protocol) || (process.env.VERCEL && url.protocol !== 'wss:')) {
    throw new Error('PUBLIC_WS_URL 必須是 WebSocket 網址，公開部署請使用 wss://');
  }
  websocket = url.href;
}
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await writeFile('dist/config.js', `export const websocket = ${JSON.stringify(websocket)};\n`);

#!/usr/bin/env node
/* tools/extract-wipe.cjs — 从 官方网页/过渡页.html 里抽出内嵌的过渡动画 webm。
 *
 *   node tools/extract-wipe.cjs ["D:\path\to\过渡页.html"]
 *
 * 产出 assets/scene/wipe.msc.gz（1920x1080 / 2s / 无音轨的官方 loadingscreen 视频，
 * 只是 gzip 了一下）。走**既有的** /dsh-mls-scene/<name>.msc 路由：宿主解压后原样
 * 返回，客户端把字节包成 Blob(video/webm) 交给 <video>。这样不需要给宿主加新的
 * 路由类型，老版本宿主（只认 .msc）也能直接播。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'scene', 'wipe.msc.gz');
const SRC = process.argv[2] || 'D:\\PythonCode\\ma\\官方网页\\过渡页.html';

if (!fs.existsSync(SRC)) {
  console.error('[wipe] not found: ' + SRC);
  process.exit(1);
}
const html = fs.readFileSync(SRC, 'utf8');
const m = /src="data:video\/webm;base64,([^"]+)"/.exec(html);
if (!m) {
  console.error('[wipe] no embedded data:video/webm in ' + SRC);
  process.exit(1);
}
const buf = Buffer.from(m[1], 'base64');
if (buf.length < 100000) {
  console.error('[wipe] extracted video looks too small (' + buf.length + ' bytes)');
  process.exit(1);
}
const gz = zlib.gzipSync(buf, { level: 9 });
fs.writeFileSync(OUT, gz);
console.log('[wipe] wrote ' + path.relative(ROOT, OUT) + ' (' +
  (buf.length / 1024 / 1024).toFixed(2) + ' MB video -> ' +
  (gz.length / 1024 / 1024).toFixed(2) + ' MB gzip)');

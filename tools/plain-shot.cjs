#!/usr/bin/env node
/* tools/plain-shot.cjs — 给任意页面拍一张图（零依赖 CDP，和 scene-shot 同一套壳）
 *
 *   node tools/plain-shot.cjs <url> <out.png> [waitMs] [w] [h]
 *
 * 只用于本机开发期对拍（过渡页 / 设置页截图），不随插件发布。
 */
'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = process.argv[2];
const out = process.argv[3] || path.join(os.tmpdir(), 'shot.png');
const waitMs = Number(process.argv[4] || 2000);
const W = Number(process.argv[5] || 1600);
const H = Number(process.argv[6] || 1000);
const PORT = 9511 + Math.floor(Math.random() * 200);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'plain-shot-'));

const chrome = spawn(CHROME, [
  '--headless=new',
  '--enable-unsafe-swiftshader',
  '--hide-scrollbars',
  '--disable-extensions',
  '--no-first-run',
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--window-size=' + W + ',' + H,
  url,
], { stdio: 'ignore' });

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function main() {
  let page = null;
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    try {
      const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
      page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) break;
    } catch (e) { /* not up yet */ }
  }
  if (!page) throw new Error('chrome devtools did not come up');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let seq = 0;
  const waiting = new Map();
  const logs = [];
  ws.addEventListener('message', (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.method === 'Runtime.consoleAPICalled') {
      logs.push(msg.params.type + ': ' + (msg.params.args || [])
        .map((a) => (a.value !== undefined ? String(a.value) : (a.description || a.type))).join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION: ' + JSON.stringify(msg.params.exceptionDetails &&
        (msg.params.exceptionDetails.exception || msg.params.exceptionDetails.text)));
    }
    if (msg.id && waiting.has(msg.id)) {
      const { resolve, reject } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  function send(method, params) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  await send('Page.enable');
  await send('Runtime.enable');
  await sleep(waitMs);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('[plain-shot] ' + out + '  ' + fs.statSync(out).size + ' bytes');
  if (logs.length) console.log('[plain-shot] console:\n  ' + logs.slice(-40).join('\n  '));
  ws.close();
}

main()
  .then(() => { chrome.kill(); setTimeout(() => process.exit(0), 100); })
  .catch((err) => {
    console.error('[plain-shot] ' + (err && err.message));
    chrome.kill();
    setTimeout(() => process.exit(1), 100);
  });

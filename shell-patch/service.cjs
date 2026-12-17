/* service.cjs — the Host side of "重新安装 / 修复启动动画" (settings button).
 *
 * A settings page cannot rewrite the Desktop's app.asar itself, and the Host
 * process must not block its event loop while the archive is extracted and
 * repacked. This module therefore:
 *
 *   1. answers `GET /dsh-mls-shell/state` by probing the installed shell
 *      through target.cjs (a few header reads, no extraction);
 *   2. answers `POST /dsh-mls-shell/repair` by spawning repair-run.cjs in a
 *      child process and waiting for its JSON report;
 *   3. refuses requests that are not same-origin loopback, using the same fence
 *      as the billing route.
 *
 * The route is registered only when this plugin runs *inside* the Desktop
 * installation (target.resolveApp().insideApp). A `dsh web` session on a machine
 * that also has DSH Desktop installed must never rewrite the Desktop's archive.
 */
'use strict';

const path = require('node:path');
const { spawn } = require('node:child_process');
const target = require('./target.cjs');

const ROUTE_PREFIX = '/dsh-mls-shell';
/** Long enough for a full extract + repack; an apply that hangs must not linger forever. */
const REPAIR_TIMEOUT_MS = 4 * 60 * 1000;
const MAX_CAPTURE = 256 * 1024;

function isLoopbackHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[/u, '').replace(/\]$/u, '');
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host === '::1') return true;
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/u.exec(host);
  if (!match) return false;
  if (Number(match[1]) !== 127) return false;
  return [match[2], match[3], match[4]].every((part) => Number(part) <= 255);
}

/**
 * Same-origin/loopback fence, copied from billing/host.mjs so the two local
 * endpoints cannot drift in which origins they trust.
 * @returns {number|null} null = allowed, otherwise the HTTP status to send.
 */
function fence(req, write = false) {
  try {
    const headers = (req && req.headers) || {};
    let url = null;
    try {
      url = new URL('http://' + String(headers.host || ''));
    } catch {
      return 403;
    }
    const trusted = String(process.env.DSH_MLS_BILLING_TRUSTED_HOSTS || '')
      .split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean);
    const authority = url.host.toLowerCase();
    const hostname = url.hostname.toLowerCase();
    const listed = trusted.some((entry) => (entry.includes(':') ? entry === authority : entry === hostname));
    if (!isLoopbackHostname(hostname)) {
      if (!listed) return 403;
      if (write) return 403;
    }
    const site = String(headers['sec-fetch-site'] || '').toLowerCase();
    if (site === 'cross-site') return 403;
    const origin = headers.origin;
    if (typeof origin === 'string' && origin && origin !== 'null') {
      let originUrl = null;
      try {
        originUrl = new URL(origin);
      } catch {
        return 403;
      }
      if (originUrl.host.toLowerCase() !== authority) return 403;
    }
    return null;
  } catch {
    return 403;
  }
}

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text),
  });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 65536) {
        req.destroy();
        resolve('');
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });
}

/** Public state snapshot consumed by the settings page. Never throws. */
function inspectShell() {
  let found;
  try {
    found = target.resolveApp({});
  } catch (error) {
    return { available: false, code: 'resolve-failed', error: String((error && error.message) || error) };
  }
  if (found.app === null) {
    return {
      available: false,
      code: found.reason !== undefined ? 'explicit-miss' : 'not-found',
      error: found.reason !== undefined ? String(found.reason) : '未找到 DeepSeek Harness 桌面安装',
    };
  }
  if (found.insideApp !== true) {
    return {
      available: false,
      code: 'not-inside-app',
      error: '当前进程不是从 DeepSeek Harness 桌面安装运行的',
    };
  }
  try {
    const probe = target.probeShell(found.app);
    return {
      available: true,
      state: probe.state,
      files: probe.files,
      revision: probe.revision,
      backup: probe.backup !== null,
      app: found.app,
      archive: probe.archive,
    };
  } catch (error) {
    return { available: false, code: 'probe-failed', error: String((error && error.message) || error) };
  }
}

/** Parse the single JSON document auto.cjs prints under `--json`. */
function parseReport(stdout) {
  const text = String(stdout || '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

function tail(text, limit = 1200) {
  const value = String(text || '').trim();
  return value.length <= limit ? value : value.slice(value.length - limit);
}

function reasonFor(before, after, code, report, stderr) {
  if (report && typeof report.reason === 'string' && report.reason) return report.reason;
  const exit = report && Number.isInteger(report.exit) ? report.exit : code;
  if (exit === 2) return '另一个修复进程正在运行，请稍后再试。';
  if (exit === 3) return '未找到可用的 DeepSeek Harness 桌面安装。';
  if (exit === 4) {
    if (before.state === 'stale' || before.state === 'mixed') {
      return '检测到旧版壳补丁，但当前安装与 pristine 备份不一致，无法安全自动回滚。请更新插件后重试，或手工运行 node shell-patch/auto.cjs --repair。';
    }
    if (before.state === 'unreadable' || after.state === 'unreadable') {
      return '无法读取当前 DSH 安装的壳文件（可能已更新为补丁尚未适配的结构）。本插件需要先适配新版本。';
    }
    return '当前 DSH 安装不满足自动修复条件，未写入任何文件。';
  }
  if (stderr && stderr.trim()) return tail(stderr);
  return `修复未完成（退出码 ${String(exit)}，状态 ${String(after.state || before.state)}）。`;
}

function spawnRepair(before) {
  return new Promise((resolve) => {
    const runner = path.join(__dirname, 'repair-run.cjs');
    const env = { ...process.env, DSH_THEME_AUTO_REPAIR: '1' };
    // This is an explicit human action, not the automatic hook: the auto-patch
    // kill switch (DSH_THEME_AUTO_PATCH=0) must not turn it into a no-op, and
    // the insideApp gate above already decided whether the target is allowed.
    delete env.DSH_THEME_AUTO_HOOK;
    delete env.DSH_THEME_AUTO_PATCH;
    delete env.DSH_THEME_REPAIR_FORCE;

    let child = null;
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer = null;

    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      resolve(value);
    };

    try {
      child = spawn(process.execPath, [runner], {
        cwd: __dirname,
        env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      finish({
        ok: false,
        available: true,
        before,
        after: before,
        reason: '无法启动修复进程：' + String((error && error.message) || error),
      });
      return;
    }

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_CAPTURE) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_CAPTURE) stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      finish({
        ok: false,
        available: true,
        before,
        after: before,
        reason: '修复进程启动失败：' + String((error && error.message) || error),
      });
    });
    timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      finish({
        ok: false,
        available: true,
        before,
        after: inspectShell(),
        timeout: true,
        reason: '修复超时，已终止修复进程。请稍后重新检查状态。',
      });
    }, REPAIR_TIMEOUT_MS);

    child.on('close', (code) => {
      if (settled) return;
      const report = parseReport(stdout);
      const after = inspectShell();
      const ok = code === 0 && after.available === true && after.state === 'current';
      finish({
        ok,
        available: true,
        code,
        exit: report && Number.isInteger(report.exit) ? report.exit : code,
        action: report && typeof report.action === 'string' ? report.action : null,
        before,
        after,
        reason: ok ? null : reasonFor(before, after, code, report, stderr || stdout),
        detail: tail(stderr || stdout, 800),
      });
    });
  });
}

let inFlight = null;

/** Run one repair, coalescing clicks while one is in flight. Never rejects. */
function repairShell() {
  if (inFlight !== null) return inFlight;
  const task = (async () => {
    const before = inspectShell();
    if (before.available !== true) {
      return {
        ok: false,
        available: false,
        before,
        after: before,
        reason: before.error || '当前不是从 DeepSeek Harness 桌面端运行的',
      };
    }
    if (before.state === 'current') {
      return { ok: true, available: true, already: true, action: 'none', before, after: before };
    }
    return spawnRepair(before);
  })().finally(() => {
    if (inFlight === task) inFlight = null;
  });
  inFlight = task;
  return task;
}

function createHandler(log) {
  return async (req, res) => {
    let url = null;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      sendJson(res, 400, { ok: false, error: 'bad url' });
      return;
    }
    const sub = url.pathname.slice(ROUTE_PREFIX.length) || '/';
    const method = String(req.method || 'GET').toUpperCase();
    const rejected = fence(req, method !== 'GET' && method !== 'HEAD');
    if (rejected !== null) {
      sendJson(res, rejected, { ok: false, error: 'forbidden' });
      return;
    }
    try {
      if ((method === 'GET' || method === 'HEAD') && (sub === '/state' || sub === '/')) {
        const snapshot = inspectShell();
        sendJson(res, 200, { ok: true, ...snapshot });
        return;
      }
      if (method === 'POST' && sub === '/repair') {
        await readBody(req);
        const result = await repairShell();
        try {
          if (typeof log === 'function') {
            log(`shell repair: ok=${String(result.ok)} action=${String(result.action || 'none')} ` +
              `state=${String(result.before && result.before.state)}→${String(result.after && result.after.state)}`);
          }
        } catch { /* logging must not affect the response */ }
        sendJson(res, result.ok ? 200 : (result.available === false ? 409 : 500), result);
        return;
      }
      sendJson(res, 404, { ok: false, error: 'not found' });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: String((error && error.message) || error) });
    }
  };
}

/**
 * Register the route on the Host's web server when available.
 * @param {object} ctx - plugin host context
 * @param {(text:string)=>void} [log]
 */
function registerShellRepair(ctx, log) {
  try {
    ctx.inject(['webServer'], (wsCtx) => {
      const dispose = wsCtx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        handler: createHandler(log),
      });
      if (typeof dispose === 'function') {
        wsCtx.on('dispose', () => {
          try { dispose(); } catch { /* unload must not throw */ }
        });
      }
    });
  } catch (error) {
    if (typeof log === 'function') {
      log('shell repair: route unavailable (' + String((error && error.message) || error) + ')');
    }
  }
}

module.exports = {
  ROUTE_PREFIX,
  fence,
  inspectShell,
  parseReport,
  repairShell,
  createHandler,
  registerShellRepair,
};

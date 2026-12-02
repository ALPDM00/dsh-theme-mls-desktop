/* pristine-match.cjs — 证明"当前 app.asar 除本插件的补丁文件外与 pristine 备份一致"。
 *
 * 用途：`auto.cjs` 的 STALE 安全自动修复。--repair 会先用 pristine 备份覆盖整个
 * asar，再重新打补丁；如果用户（或别的插件）在这个 asar 里还改过别的文件，那些
 * 改动会一起丢掉。所以自动修复前必须先证明：除了本插件自己会改的那几个文件，
 * 当前归档与备份逐字节一致。证明不了就退回人工 --repair。
 *
 * 比较方式：读两个归档的 Pickle 头 → 按路径建表 → 对每个"非补丁文件"比较
 * 大小 + SHA-256（分块读，不把 200MB 整个读进内存）。unpacked 条目位于
 * app.asar.unpacked，不在归档字节里，只比较 unpacked 标志与大小。
 *
 * 返回 { ok, reason, detail? }。任何读取失败都按"不匹配"处理（fail closed）。
 */
'use strict';

const crypto = require('node:crypto');
const fs = require('./real-fs.cjs');
const { readHeader } = require('./asar.cjs');

/** 把 asar 头里的目录树展开成 Map<path, { offset, size, unpacked }>。 */
function collectFiles(node, prefix, out) {
  const files = (node && node.files) || {};
  for (const name of Object.keys(files)) {
    const entry = files[name];
    const rel = prefix === '' ? name : prefix + '/' + name;
    if (entry && entry.files !== undefined) {
      collectFiles(entry, rel, out);
      continue;
    }
    if (!entry || typeof entry.offset === 'undefined') continue;   // symlink 等
    out.set(rel, {
      offset: Number(entry.offset),
      size: Number(entry.size) || 0,
      unpacked: entry.unpacked === true,
    });
  }
}

function hashRange(fd, start, size) {
  const hash = crypto.createHash('sha256');
  if (size <= 0) return hash.digest('hex');
  const chunk = Buffer.allocUnsafe(Math.min(1024 * 1024, size));
  let position = start;
  let left = size;
  while (left > 0) {
    const want = Math.min(chunk.length, left);
    const got = fs.readSync(fd, chunk, 0, want, position);
    if (got <= 0) throw new Error('short read at ' + position);
    hash.update(chunk.subarray(0, got));
    position += got;
    left -= got;
  }
  return hash.digest('hex');
}

/**
 * @param {string} archive - 当前 app.asar
 * @param {string} backup - pristine 备份（app.asar.dsh-theme-marathon.bak）
 * @param {string[]} targetFiles - 本插件会修改的归档内路径
 * @returns {{ok: boolean, reason: string}}
 */
function matchesPristine(archive, backup, targetFiles) {
  let aHeader, bHeader;
  try {
    aHeader = readHeader(archive);
    bHeader = readHeader(backup);
  } catch (error) {
    return { ok: false, reason: 'cannot read the archive header: ' + (error && error.message ? error.message : error) };
  }
  const current = new Map();
  const pristine = new Map();
  collectFiles(aHeader.header, '', current);
  collectFiles(bHeader.header, '', pristine);
  const targets = new Set(targetFiles || []);

  let fdA, fdB;
  try {
    fdA = fs.openSync(archive, 'r');
    fdB = fs.openSync(backup, 'r');
  } catch (error) {
    if (fdA !== undefined) { try { fs.closeSync(fdA); } catch {} }
    return { ok: false, reason: 'cannot open the archives: ' + (error && error.message ? error.message : error) };
  }

  try {
    for (const [rel, entry] of current) {
      if (targets.has(rel)) continue;
      const base = pristine.get(rel);
      if (!base) return { ok: false, reason: 'the archive holds a file the pristine backup does not: ' + rel };
      if (entry.unpacked !== base.unpacked) return { ok: false, reason: 'unpacked flag changed: ' + rel };
      if (entry.size !== base.size) return { ok: false, reason: 'size changed: ' + rel };
      if (entry.unpacked) continue;   // 内容在 app.asar.unpacked，两边大小相同已足够
      let aHash, bHash;
      try {
        aHash = hashRange(fdA, aHeader.contentOffset + entry.offset, entry.size);
        bHash = hashRange(fdB, bHeader.contentOffset + base.offset, base.size);
      } catch (error) {
        return { ok: false, reason: 'cannot hash ' + rel + ': ' + (error && error.message ? error.message : error) };
      }
      if (aHash !== bHash) return { ok: false, reason: 'content changed: ' + rel };
    }
    for (const rel of pristine.keys()) {
      if (!targets.has(rel) && !current.has(rel)) {
        return { ok: false, reason: 'the pristine backup holds a file the archive lost: ' + rel };
      }
    }
    return { ok: true, reason: 'identical outside the ' + targets.size + ' patched file(s)' };
  } finally {
    try { fs.closeSync(fdA); } catch {}
    try { fs.closeSync(fdB); } catch {}
  }
}

module.exports = { matchesPristine };

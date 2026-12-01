#!/usr/bin/env node
/* tools/build-paths.cjs — 官方 runner_paths / uesc_troop_paths JSON -> assets/scene/PATHS.json
 *
 *   node tools/build-paths.cjs [--src "D:\...\官方网页\_mirror\cdn"]
 *
 * 官方地图上会动的是「跑者」和「UESC 部队」图标：它们沿着这两份路径 JSON 里的
 * 曲线移动（原站有一个 50ms 的 tick 模拟）。背景层不需要战斗逻辑，只需要**会动
 * 的图标** —— 所以这里把路径抽出来、等距抽稀到每条曲线 ≤ 80 点，运行期让几个
 * 图标沿折线匀速滑行、走完循环。
 *
 * 输出：
 *   { "outpost": { "runner": [[[x,y,z],...], ...], "uesc": [...] }, ... }
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'scene', 'PATHS.json');
const DEFAULT_SRC = 'D:\\PythonCode\\ma\\官方网页\\_mirror\\cdn';

const MAPS = {
  perimeter: { runner: '50f772e8-d7db-4d21-98f2-0b3d823e0ef5.json', uesc: '6d42c717-eaaf-462f-9ebe-02fbd131169e.json' },
  diremarsh: { runner: 'a35b1412-621f-432e-a103-c32a7ad5ceaa.json', uesc: '034dfe95-a822-45de-a847-dd36500cee3c.json' },
  outpost: { runner: 'b6781a0e-b441-4098-bcf1-de44ebfd5d6a.json', uesc: '4464168b-dc3b-411c-8276-fe487c28484d.json' }
};

const MAX_POINTS = 80;

function num(v) { return Math.round(Number(v) * 1000) / 1000; }

/** 一条曲线抽稀到 MAX_POINTS：等步长取点，末尾保留。 */
function thin(points) {
  const n = points.length;
  if (n <= MAX_POINTS) {
    return points.map((p) => [num(p[0]), num(p[1]), num(p[2])]);
  }
  const step = (n - 1) / (MAX_POINTS - 1);
  const out = [];
  for (let i = 0; i < MAX_POINTS; i++) {
    const p = points[Math.round(i * step)];
    out.push([num(p[0]), num(p[1]), num(p[2])]);
  }
  return out;
}

function loadCurves(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const curves = Array.isArray(j.curves) ? j.curves : [];
  return curves
    .map((c) => (Array.isArray(c.positions) ? c.positions : []))
    .filter((pts) => Array.isArray(pts) && pts.length >= 2)
    .map(thin);
}

function main() {
  const argSrc = process.argv.indexOf('--src');
  const src = argSrc >= 0 && process.argv[argSrc + 1]
    ? path.resolve(process.argv[argSrc + 1]) : DEFAULT_SRC;
  const out = {};
  for (const key of Object.keys(MAPS)) {
    const entry = MAPS[key];
    const runner = loadCurves(path.join(src, entry.runner));
    const uesc = loadCurves(path.join(src, entry.uesc));
    out[key] = { runner, uesc };
    console.log('[paths] ' + key.padEnd(10) +
      ' runner curves=' + runner.length + ' (' + runner.reduce((n, c) => n + c.length, 0) + ' pts)' +
      ' uesc curves=' + uesc.length + ' (' + uesc.reduce((n, c) => n + c.length, 0) + ' pts)');
  }
  const body = JSON.stringify(out) + '\n';
  fs.writeFileSync(OUT, body);
  console.log('[paths] wrote ' + path.relative(ROOT, OUT) + ' (' + (body.length / 1024).toFixed(0) + ' KB)');
}

main();

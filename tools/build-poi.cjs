#!/usr/bin/env node
/* tools/build-poi.cjs — official explorer_config.json -> assets/scene/POI.json
 *
 *   node tools/build-poi.cjs [--src "D:\path\to\官方网页\pages\explorer_config.json"]
 *
 * 数据来源：官方 `pages/explorer_config.json`（本地镜像里抓到的那份）。每个地点的
 * exfils / landmarks / lore_points / uesc_troops / runner_spawn_points 是 POI，
 * regions 是子区域文字标签（官方把它们画成躺在地图上的白色小字）。
 *
 * 输出（紧凑、供客户端内联进 SCENE_PAYLOAD.poi）：
 *   {
 *     "perimeter": {
 *       "pois":    [{"t":"lore","x":..,"y":..,"z":..}, ...],
 *       "regions": [{"x":..,"y":..,"z":..,"n":"STATION"}, ...]
 *     }, ...
 *   }
 *
 * 坐标是**官方世界单位**（同一份配置里的地图几何也是这个单位）。引擎会把它们乘
 * WORLD(=2) 再投影，见 src/scene/engine-scene.js。名字映射见 code 常量。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'scene', 'POI.json');
const DEFAULT_SRC = 'D:\\PythonCode\\ma\\官方网页\\pages\\explorer_config.json';

// 官方 location.name -> 引擎里的场景键
const MAPS = { 'Perimeter': 'perimeter', 'Dire Marsh': 'diremarsh', 'Outpost': 'outpost' };

function num(v) { return Math.round(Number(v) * 1000) / 1000; }

function point(item, type) {
  return { t: type, x: num(item.x), y: num(item.y || 0), z: num(item.z) };
}

function main() {
  const argSrc = process.argv.indexOf('--src');
  const src = argSrc >= 0 && process.argv[argSrc + 1]
    ? path.resolve(process.argv[argSrc + 1]) : DEFAULT_SRC;
  if (!fs.existsSync(src)) {
    console.error('[poi] config not found: ' + src);
    process.exit(1);
  }
  const config = JSON.parse(fs.readFileSync(src, 'utf8'));
  const locations = Array.isArray(config.locations) ? config.locations : [];
  const out = {};
  for (const loc of locations) {
    const key = MAPS[loc.name];
    if (!key) continue;
    const pois = [];
    const push = (list, type) => {
      if (!Array.isArray(list)) return;
      for (const item of list) {
        if (!item || typeof item.x !== 'number' || typeof item.z !== 'number') continue;
        pois.push(point(item, type));
      }
    };
    push(loc.exfils, 'exfil');
    push(loc.landmarks, 'landmark');
    push(loc.lore_points, 'lore');
    push(loc.uesc_troops, 'uesc');
    push(loc.runner_spawn_points, 'runner');
    const regions = (loc.regions || []).filter((r) => r && typeof r.x === 'number' && typeof r.z === 'number')
      .map((r) => ({ x: num(r.x), y: num(r.y || 0), z: num(r.z), n: String(r.name || '').toUpperCase() }));
    out[key] = { pois, regions };
    const byType = {};
    for (const p of pois) byType[p.t] = (byType[p.t] || 0) + 1;
    console.log('[poi] ' + key.padEnd(10) + ' pois=' + String(pois.length).padStart(3) +
      ' (' + Object.keys(byType).map((t) => t + ':' + byType[t]).join(' ') + ')' +
      ' regions=' + regions.length);
  }
  const body = JSON.stringify(out) + '\n';
  fs.writeFileSync(OUT, body);
  console.log('[poi] wrote ' + path.relative(ROOT, OUT) + ' (' + body.length + ' bytes)');
}

main();

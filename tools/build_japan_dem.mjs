// 国土地理院の標高タイル(DEM10B, dem_png)から、日本全土の地形データ assets/data/japan_dem.png を作る。
// 出典: 国土地理院「地理院タイル(標高タイル)」を加工して作成。 使い方: node tools/build_japan_dem.mjs
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const Z = 7;
const STEP = 2;
const BOUNDS = { west: 122.8, east: 146.2, north: 45.7, south: 24.0 };
const px = (lon) => ((lon + 180) / 360) * 2 ** Z * 256;
const py = (lat) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** Z * 256;
};
const x0 = Math.floor(px(BOUNDS.west));
const y0 = Math.floor(py(BOUNDS.north));
const width = Math.ceil((px(BOUNDS.east) - x0) / STEP);
const height = Math.ceil((py(BOUNDS.south) - y0) / STEP);
const sum = new Float64Array(width * height);
const count = new Uint8Array(width * height);
let tiles = 0;
for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + height * STEP) / 256); ty++) {
  for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + width * STEP) / 256); tx++) {
    const res = await fetch(`https://cyberjapandata.gsi.go.jp/xyz/dem_png/${Z}/${tx}/${ty}.png`);
    if (res.status === 404) continue; // 海だけのタイル
    if (!res.ok) throw new Error(`tile ${tx}/${ty}: ${res.status}`);
    const raw = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { input: Buffer.from(await res.arrayBuffer()), maxBuffer: 1 << 24 }).stdout;
    tiles++;
    for (let j = 0; j < 256; j++) {
      for (let i = 0; i < 256; i++) {
        const o = (j * 256 + i) * 3;
        const v = raw[o] * 65536 + raw[o + 1] * 256 + raw[o + 2];
        if (v === 1 << 23) continue;
        const gx = Math.floor((tx * 256 + i - x0) / STEP);
        const gy = Math.floor((ty * 256 + j - y0) / STEP);
        if (gx < 0 || gy < 0 || gx >= width || gy >= height) continue;
        sum[gy * width + gx] += (v < 1 << 23 ? v : v - (1 << 24)) * 0.01;
        count[gy * width + gx]++;
      }
    }
  }
}
// R,G = 標高(m)+1000 を16bitで。海は0。
const out = Buffer.alloc(width * height * 3);
let land = 0;
for (let i = 0; i < width * height; i++) {
  if (!count[i]) continue;
  const v = Math.max(1, Math.min(65535, Math.round(sum[i] / count[i]) + 1000));
  out[i * 3] = v >> 8;
  out[i * 3 + 1] = v & 255;
  land++;
}
const enc = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', 'pipe:0', '-compression_level', '9', '-pred', 'mixed', 'assets/data/japan_dem.png'], { input: out, maxBuffer: 1 << 26 });
if (enc.status) throw new Error(String(enc.stderr));
writeFileSync('js/v12japandata.js', `// tools/build_japan_dem.mjs の生成物\nexport const DEM = ${JSON.stringify({ z: Z, step: STEP, x0, y0, width, height })};\n`);
console.log({ tiles, width, height, land });

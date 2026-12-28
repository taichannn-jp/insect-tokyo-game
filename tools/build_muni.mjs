// 国土地理院の市区町村コード表(muni.js)を、ゲームで使う JSON にする。
import { writeFileSync } from 'node:fs';
const src = await (await fetch('https://maps.gsi.go.jp/js/muni.js')).text();
const out = {};
for (const m of src.matchAll(/GSI\.MUNI_ARRAY\["(\d+)"\]\s*=\s*'([^']+)'/g)) {
  const [, pref, , muni] = m[2].split(',');
  out[String(Number(m[1]))] = `${pref}${muni.replace(/\s|　/g, '')}`;
}
writeFileSync('assets/data/muni.json', JSON.stringify(out));
console.log(Object.keys(out).length, out['13113'], out['1101']);

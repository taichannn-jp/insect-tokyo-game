// macOS の say で台詞を読み上げ、js/audio/full/<id>.js (base64 の mp3) を作る。
// 使い方: node tools/build_voices_mac.mjs js/v12lines.js [ほかの台詞ファイル...]
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

// 日本語で自然に読めるのは Kyoko だけなので、男性の役は音程を下げて作る
const CAST = { caster: [190, 1], caller: [215, 1.08], pm: [165, 0.76], minister: [185, 0.84], officer: [195, 0.72] };
const out = 'js/audio/full';
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'voice-'));
let made = 0;
for (const file of process.argv.slice(2)) {
  const { LINES } = await import(pathToFileURL(resolve(file)));
  for (const [id, [who, text]] of Object.entries(LINES)) {
    const tag = createHash('sha1').update(`${who}:${text}`).digest('hex').slice(0, 10);
    const dest = join(out, `${id}.js`);
    if (existsSync(dest) && readFileSync(dest, 'utf8').includes(`// ${tag}`)) continue;
    const [rate, pitch] = CAST[who];
    const aiff = join(tmp, `${id}.aiff`);
    const mp3 = join(tmp, `${id}.mp3`);
    execFileSync('say', ['-v', 'Kyoko', '-r', String(rate), '-o', aiff, text]);
    const filter = pitch === 1 ? 'anull' : `asetrate=22050*${pitch},aresample=22050,atempo=${(1 / pitch).toFixed(3)}`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-ar', '22050', '-af', filter, '-ac', '1', '-b:a', '40k', mp3]);
    writeFileSync(dest, `export default "${readFileSync(mp3).toString('base64')}"; // ${tag}\n`);
    made++;
  }
}
rmSync(tmp, { recursive: true, force: true });
console.log(`made ${made}`);

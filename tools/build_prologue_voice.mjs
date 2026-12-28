// オープニング映像に、字幕を読む声を混ぜて js/prologueVideoData1-5.js を作り直す。
// VOICEVOX ENGINE を起動してから node tools/build_prologue_voice.mjs
// 元の映像は声を入れる前のコミットから取るので、何度実行しても声は重ならない。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROLOGUE_CUES } from '../js/prologueMovie.js';

const SOURCE_REV = '0a8cd25';
const ENGINE = process.env.VOICEVOX_URL || 'http://127.0.0.1:50021';
const SPEAKER = 14; // 冥鳴ひまり
const tmp = mkdtempSync(join(tmpdir(), 'prologue-'));
const git = (path) => execFileSync('git', ['show', `${SOURCE_REV}:${path}`], { maxBuffer: 1 << 28 }).toString();

const chunks = [1, 2, 3, 4, 5].map((i) => git(`js/prologueVideoData${i}.js`));
const base64 = chunks.map((src) => [...src.matchAll(/'([A-Za-z0-9+/=]+)'/g)].map((m) => m[1]).join('')).join('');
const src = join(tmp, 'src.mp4');
writeFileSync(src, Buffer.from(base64, 'base64'));
const total = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src]).toString());

const voices = [];
for (const [i, cue] of PROLOGUE_CUES.entries()) {
  const room = (PROLOGUE_CUES[i + 1]?.at ?? total) - cue.at - 0.4;
  const text = cue.subtitle.replace(/――/g, '。');
  let speed = 1.05;
  for (;;) {
    const q = await (await fetch(`${ENGINE}/audio_query?speaker=${SPEAKER}&text=${encodeURIComponent(text)}`, { method: 'POST' })).json();
    Object.assign(q, { speedScale: speed, prePhonemeLength: 0.05, postPhonemeLength: 0.05 });
    const wav = join(tmp, `${i}.wav`);
    writeFileSync(wav, Buffer.from(await (await fetch(`${ENGINE}/synthesis?speaker=${SPEAKER}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) })).arrayBuffer()));
    const len = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav]).toString());
    if (len <= room || speed >= 1.5) {
      console.log(`cue ${i + 1}: ${len.toFixed(2)}s / ${room.toFixed(2)}s speed ${speed.toFixed(2)}`);
      voices.push({ wav, at: cue.at + 0.2 });
      break;
    }
    speed += 0.05;
  }
}

// 声が鳴っている間は元の音を下げて混ぜる
const inputs = voices.flatMap((v) => ['-i', v.wav]);
const delayed = voices.map((v, i) => `[${i + 1}:a]aresample=48000,adelay=${Math.round(v.at * 1000)}:all=1[v${i}]`).join(';');
const filter = `${delayed};${voices.map((_, i) => `[v${i}]`).join('')}amix=inputs=${voices.length}:normalize=0,apad,atrim=0:${total},asplit[key][say];[0:a]aresample=48000,volume=0.8[bg];[bg][key]sidechaincompress=threshold=0.02:ratio=6:attack=40:release=400[duck];[duck][say]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.89[out]`;
const out = join(tmp, 'out.mp4');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, ...inputs, '-filter_complex', filter, '-map', '0:v', '-map', '[out]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);

const data = readFileSync(out).toString('base64');
const size = Math.ceil(data.length / 5 / 128) * 128;
for (let i = 0; i < 5; i++) {
  const head = chunks[i].slice(0, chunks[i].indexOf("=\n") + 2);
  const part = data.slice(i * size, (i + 1) * size);
  const lines = part.match(/.{1,128}/g).map((l) => `  '${l}'`).join(' +\n');
  writeFileSync(`js/prologueVideoData${i + 1}.js`, `${head}${lines};\n`);
}
rmSync(tmp, { recursive: true, force: true });
console.log(`mp4 ${(data.length * 0.75 / 1e6).toFixed(2)} MB`);

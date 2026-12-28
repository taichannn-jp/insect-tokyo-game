// VOICEVOX でニュース、全画面の台詞、語りを読み上げ、js/audio/<news|full|story>/<id>.js (base64 の mp3) を作る。
// 使い方: VOICEVOX ENGINE を 127.0.0.1:50021 で起動してから node tools/build_voices.mjs
//   --kana を付けると音声は作らず、読み方を書き出す。
// クレジット表記が必要(index.html / js/v12credit.js)。声の担当を変えたら表記も直す。
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { PATTERNS } from '../js/v10patterns.js';
import { LINES } from '../js/v12lines.js';
import { storySentences } from './story_sentences.mjs';
import { clipId } from '../js/v12narration.js';

const ENGINE = process.env.VOICEVOX_URL || 'http://127.0.0.1:50021';
// 役 → [style id, 速さ, 高さ, 抑揚]
const CAST = {
  caster: [14, 1.12, 0, 1.1], // 冥鳴ひまり
  reporter: [11, 1.15, 0, 1.15], // 玄野武宏
  caller: [41, 1.2, 0.03, 1.4], // 玄野武宏(悲しみ)
  pm: [53, 0.98, 0, 1.1], // 麒ヶ島宗麟
  minister: [52, 1.08, 0, 1.15], // 雀松朱司
  officer: [11, 1.08, -0.04, 0.9], // 玄野武宏
  narrator: [14, 1.05, 0, 1.05] // 冥鳴ひまり
};
// 読み間違える語だけ、音声用の文字を差し替える(画面の字幕は変えない)
const YOMI = [['灯り', 'あかり'], ['の主と', 'のぬしと'], ['池の主', '池のぬし'], ['大ガマ', 'オオガマ'], ['蔵人', 'クラビト'], ['笹かま', 'ササカマ'], ['米農家', 'こめ農家'], ['三線', 'さんしん'], ['人がいなく', 'ひとがいなく'],
  ['葵', 'あおい'], ['隼', 'はやと'], ['比嘉', 'ひが'], ['雪灯', 'ゆきあかり'], ['米蔵', 'こめぐら'], ['角打ち', 'かくうち'], ['角の先', 'つのの先'], ['川風', 'かわかぜ'], ['案内人', '案内にん'], ['三晩', 'みばん']];

const jobs = [];
for (const p of PATTERNS.values()) {
  jobs.push({ dir: 'news', id: p.id, who: 'caster', text: p.anchor });
  jobs.push({ dir: 'news', id: `${p.id}_f`, who: 'reporter', text: p.field });
}
for (const [id, [who, text]] of Object.entries(LINES)) jobs.push({ dir: 'full', id, who, text });
for (const text of storySentences()) jobs.push({ dir: 'story', id: clipId(text), who: 'narrator', text });
// 昆虫名の（）書きは読まない
const spoken = (text) => YOMI.reduce((s, [from, to]) => s.replaceAll(from, to), text.replaceAll('アリ（クロオオアリ）', 'クロオオアリ').replace(/（[^）]*）/g, ''));

async function call(path, body) {
  const res = await fetch(ENGINE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path} ${res.status} ${await res.text()}`);
  return res;
}
const query = async (job) => (await call(`/audio_query?speaker=${CAST[job.who][0]}&text=${encodeURIComponent(spoken(job.text))}`)).json();

if (process.argv.includes('--kana')) {
  for (const job of jobs) console.log(`${job.id}\t${(await query(job)).kana.replace(/['_]/g, '')}`);
  process.exit(0);
}

mkdirSync('js/audio/story', { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'voice-'));
let made = 0;
for (const job of jobs) {
  const [speaker, speed, pitch, intonation] = CAST[job.who];
  const tag = createHash('sha1').update(`vv:${CAST[job.who]}:${spoken(job.text)}`).digest('hex').slice(0, 10);
  const dest = join('js/audio', job.dir, `${job.id}.js`);
  if (existsSync(dest) && readFileSync(dest, 'utf8').includes(`// ${tag}`)) continue;
  const q = await query(job);
  Object.assign(q, { speedScale: speed, pitchScale: pitch, intonationScale: intonation, prePhonemeLength: 0.08, postPhonemeLength: 0.12, outputSamplingRate: 24000, outputStereo: false });
  const wav = join(tmp, 'a.wav');
  const mp3 = join(tmp, 'a.mp3');
  writeFileSync(wav, Buffer.from(await (await call(`/synthesis?speaker=${speaker}`, q)).arrayBuffer()));
  // 音量のピークを -2dB にそろえる
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(spawnSync('ffmpeg', ['-i', wav, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)?.[1] ?? -2);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', `volume=${(-2 - peak).toFixed(1)}dB`, '-ar', '24000', '-ac', '1', '-b:a', '40k', mp3]);
  writeFileSync(dest, `export default "${readFileSync(mp3).toString('base64')}"; // ${tag}\n`);
  if (++made % 100 === 0) console.log(`made ${made}`);
}
rmSync(tmp, { recursive: true, force: true });
console.log(`made ${made} / ${jobs.length}`);

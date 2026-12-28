// ゲーム内の語りに出てくる文を、組み合わせ元のデータからすべて書き出す。build_voices.mjs が使う。
import { readFileSync } from 'node:fs';
import { sentences } from '../js/v12narration.js';
import { CHILD, WORK, LAST_PLAN, lifeStory, specialStory, during } from '../js/v10story.js';
import { TOWNS, SUR, GIVEN, PASTS } from '../js/v9people.js';
import { INSECT_SPECIES } from '../js/constants.js';

// three を読み込むモジュールは node で import できないので、定義の文字だけを取り出す
const literal = (file, name) => {
  const src = readFileSync(file, 'utf8');
  const m = new RegExp(`const ${name} = ([\\[{][\\s\\S]*?[\\]}]);\\n`).exec(src);
  if (!m) throw new Error(`${file} に ${name} が無い`);
  return new Function(`return ${m[1]}`)();
};

export function storySentences() {
  const out = new Set();
  const add = (text) => sentences(text).forEach((s) => out.add(s));
  const insects = Object.values(INSECT_SPECIES).map((s) => s.name);
  const abroad = 'js/v10overseas.js';
  const evacuees = ['避難してきた会社員', '避難してきた学生', '避難してきた店主'];
  const jobs = new Set([...TOWNS.flatMap((t) => t.jobs), ...literal('js/v9life.js', 'PASSERBY_JOBS'), ...Object.values(literal('js/v9life.js', 'STREET_JOBS')), ...evacuees]);
  const pasts = [...PASTS, ...literal(abroad, 'PASTS')];

  // 人生の章(文の形は lifeStory から取る)
  const base = { name: '佐藤健', age: 40, job: '会社員', town: 'この町', past: PASTS[0], seed: 1, friend: { name: '鈴木翔' }, relation: '同僚', doing: '' };
  for (const c of lifeStory({ ...base, bugLover: true })) if (c.scene !== 'end' && c.scene !== 'last' && c.scene !== 'recent') add(c.say || c.text);
  add(lifeStory({ ...base, age: 10 }).find((c) => c.scene === 'school').text);
  CHILD.concat(WORK, LAST_PLAN, pasts).forEach((t) => add(`${t}。`));

  // その日していたこと
  const doings = ['いつもの道を歩いていた', '夜勤の合間に自販機の前にいる', '家で眠っている', 'ベンチで一息ついている', '夕飯の買い物', '家路についている', '夕方の通りを歩いていた'];
  for (const job of jobs) doings.push(`${job}の仕事へ向かう`, `${job}として外を回っている`, `${job}の午後の仕事`);
  for (const shop of TOWNS.flatMap((t) => t.shops)) doings.push(`${shop}で仕込みと接客`, `${shop}で昼食`);
  doings.forEach((d) => add(during(d)));

  // 名前と年
  for (const a of SUR) for (const b of GIVEN) add(`${a}${b}さん。`);
  for (const a of literal(abroad, 'FIRST')) for (const b of literal(abroad, 'LAST')) add(`${a}・${b}さん。`);
  for (let age = 6; age <= 95; age++) add(`享年${age}。`);

  // 町の住人の紹介(仕事と近況)
  jobs.forEach((j) => add(`${j}。`));

  for (const insect of insects) {
    add(`${insect}に出会った。`);
    add(`${insect}が、目の前に現れた。`);
    add(`${insect}は、海へ踏み出した。`);
  }

  // 特殊個体の生涯
  for (const s of Object.values(literal('js/v8zukan.js', 'SPECIALS'))) {
    for (const c of specialStory(s, '', { insect: insects[0] })) if (c.scene !== 'last') add(c.text);
  }

  // 画面に直接書いた語り
  for (const file of ['js/v9crisis.js', 'js/v9life.js', 'js/v10overseas.js', 'js/v12films.js']) {
    for (const m of readFileSync(file, 'utf8').matchAll(/narrate: (?:line \? undefined : )?'([^']+)'/g)) add(m[1]);
  }
  add('駅へ急ぐ人、屋上へ上る人。');
  for (const p of [35, 70, 100]) add(`人口の${p}%が、街を離れた。`);
  add('渋谷にも、丸の内にも、誰もいない。');
  add('通りに残ったのは、脱げた靴だけ。');
  add('人の声が、しなくなった。');
  return [...out];
}

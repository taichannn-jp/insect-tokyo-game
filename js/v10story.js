// V10 追記: 画面を持たない部分。二度と出ない記録・人生の振り返り・土地と避難と情勢・放送局。
import { pick } from './v9people.js';

const KEY = 'insectWorldGoneV10';

/** 食べられた人と特殊個体の記録。一度入ったら二度と登場させない */
export class Memory {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.names = new Set();
    this.bosses = new Set();
    this.people = [];
    this.load();
  }

  load() {
    try {
      const d = JSON.parse(this.storage?.getItem(KEY) || '{}');
      this.names = new Set(d.names || []);
      this.bosses = new Set(d.bosses || []);
      this.people = d.people || [];
    } catch {
      /* 壊れていたら空から */
    }
  }

  save() {
    try {
      this.storage?.setItem(KEY, JSON.stringify({ names: [...this.names], bosses: [...this.bosses], people: this.people.slice(-60) }));
    } catch {
      /* 保存できなければ今回のプレイ中だけ */
    }
  }

  clear() {
    this.names.clear();
    this.bosses.clear();
    this.people = [];
    this.save();
  }

  gone(name) {
    return this.names.has(name);
  }

  record(p, place) {
    if (this.names.has(p.name)) return;
    this.names.add(p.name);
    this.people.push({ name: p.name, age: p.age, job: p.job, town: p.town, place });
    this.save();
  }

  recordBoss(id) {
    this.bosses.add(id);
    this.save();
  }
}

/** used と食べられた人に無い名前の人を作る。make(seed) → persona */
export function uniquePersona(make, seed, used, memory) {
  let p = make(seed);
  for (let i = 1; i < 400 && (used.has(p.name) || memory.gone(p.name)); i++) p = make(seed + i * 977);
  used.add(p.name);
  return p;
}

export const CHILD = ['近所の川でザリガニを追いかけて育った', '祖母の畑を手伝うのが好きだった', '引っ越しが多く、転校を三度経験した', '合唱部でソロを任されたことがある', '泳げるようになるまで毎日プールに通った', '図書室の図鑑を端から端まで読んだ', '弟の世話をしながら大きくなった', '運動会のリレーで一度だけ一番になった'];
export const WORK = ['先輩の背中を見て、この道を選んだ', '最初の三年は失敗ばかりだった', '一度は辞めようと思ったが、客の一言で残った', '家業を継ぐかどうかで父と大げんかした', '遠回りして、ようやくこの仕事にたどり着いた', '初めての給料で母に靴を贈った'];
export const LAST_PLAN = ['帰りに豆腐を買う約束をしていた', '週末に旧友と会う予定だった', '来月の旅行の切符を、もう買っていた', '返事を書きかけた手紙が机に残った', '夕飯は好物のはずだった', '明日こそ早く寝ると言っていた'];

/** 「〜するところで」と「〜の途中で」を使い分ける */
export const during = (doing) => (/[るう]$/.test(doing) ? `${doing}ところで、` : `${doing}の途中で、`);

/** 名前のある人の人生。最後の章が「この昆虫に食べられた日」 */
export function lifeStory(p, { year = 2026, hour = 12, place = '', insect = '虫', size = '' } = {}) {
  const born = year - p.age;
  const seed = p.seed || p.age * 31;
  const when = hour < 5 ? '真夜中' : hour < 11 ? '朝' : hour < 16 ? '昼' : hour < 19 ? '夕方' : '夜';
  const out = [{ scene: 'child', year: born, title: `${born}年　${p.town}の近くで生まれる`, text: p.bugLover ? '虫かごを手放さない子どもだった。' : `${pick(CHILD, seed + 5)}。` }];
  if (p.age >= 18) out.push({ scene: 'work', year: born + 18, title: `${born + Math.min(p.age, 19 + (seed % 6))}年　${p.job.replace('避難してきた', '')}になる`, text: `${pick(WORK, seed + 9)}。` });
  else out.push({ scene: 'school', year: born + 7, title: `${born + 7}年　学校に通い始める`, text: '新しいランドセルを、なかなか下ろそうとしなかった。' });
  if (p.friend) out.push({ scene: 'friend', title: `${p.relation}の${p.friend.name}`, text: `長い時間を一緒に過ごした。${p.name.split('（')[0]}の癖を、いちばん知っている人。`, say: '長い時間を一緒に過ごした。その人の癖を、いちばん知っている人。' });
  out.push({ scene: 'recent', title: 'このごろ', text: `${p.past}。${pick(LAST_PLAN, seed + 13)}。` });
  out.push({ scene: 'last', title: `その日の${when}`, text: `${during(p.doing || 'いつもの道を歩いていた')}${size}の${insect}に出会った。`, say: `${during(p.doing || 'いつもの道を歩いていた')}${insect}に出会った。` });
  out.push({ scene: 'end', title: `${p.name}　享年${p.age}`, text: `${place || p.town}にて。同じ人は、もう現れない。` });
  return out;
}

/** 特殊個体の生涯(v8zukan の SPECIALS を章にする) */
export function specialStory(s, name, { insect = '虫', size = '' } = {}) {
  const sentences = (t) => t.split('。').filter(Boolean).map((x) => `${x}。`);
  const [w1, ...w2] = sentences(s.why);
  const [h1, ...h2] = sentences(s.what);
  return [
    { scene: 'child', title: `${name}のはじまり`, text: w1 },
    { scene: 'work', title: '生き抜いた日々', text: w2.join('') || s.lines[1] },
    { scene: 'friend', title: 'その姿', text: h1 },
    { scene: 'recent', title: '守っていたもの', text: h2.join('') || s.lines[2] },
    { scene: 'last', title: 'その日', text: `${size}の${insect}が、目の前に現れた。`, say: `${insect}が、目の前に現れた。` },
    { scene: 'end', title: name, text: '同じ個体は、二度と現れない。' }
  ];
}

/* ── 土地・避難・情勢 ── */
export const EVAC_AT = [10, 25, 50];
export const POPULATION = [1, 0.65, 0.3, 0];
export const NEIGHBORS = { hokkaido: ['tohoku'], tohoku: ['hokkaido', 'kanto', 'chubu'], kanto: ['tohoku', 'chubu'], chubu: ['kanto', 'kansai'], kansai: ['chubu', 'chugoku', 'shikoku'], chugoku: ['kansai', 'shikoku', 'kyushu'], shikoku: ['kansai', 'chugoku'], kyushu: ['chugoku', 'okinawa'], okinawa: ['kyushu'] };

export class Nation {
  constructor() {
    this.regions = {};
    for (const id of Object.keys(NEIGHBORS)) this.regions[id] = { visited: id === 'kanto', eaten: 0, collapsed: 0, evac: 0, crowded: 0 };
    this.eaten = 0;
    this.collapsed = 0;
    this.current = 'kanto';
    this.enteredAt = -1e9;
    this.situation = new Set();
  }

  /** 土地を移った時の出来事。news=false の間(まだ報道される規模でない)は未訪問のまま残す */
  enter(id, now, news) {
    const r = this.regions[id];
    if (!r || id === this.current) return [];
    const from = this.current;
    this.current = id;
    this.enteredAt = now;
    if (!news) return [];
    if (r.visited) {
      // 関東は開始地点で訪問済み扱い。報道規模になって戻ってきた時に「関東にも出現」を出す
      if (id === 'kanto' && !this.kantoArriveAired) {
        this.kantoArriveAired = true;
        return ['region.arrive.kanto', ...(NEIGHBORS.kanto.includes(from) ? [] : ['region.rapid.kanto'])];
      }
      return [`region.again.${id}`];
    }
    r.visited = true;
    return [`region.arrive.${id}`, ...(from === 'kanto' ? [`region.rapid.${id}`] : [])];
  }

  /** 捕食・倒壊を数える。避難が進んだら {region, level, keys} を返す */
  harm(id, { eaten = 0, collapsed = 0 }) {
    const r = this.regions[id];
    if (!r) return null;
    r.eaten += eaten;
    r.collapsed += collapsed;
    this.eaten += eaten;
    this.collapsed += collapsed;
    const score = r.eaten * 3 + r.collapsed * 2;
    const level = EVAC_AT.filter((v) => score >= v).length;
    if (level <= r.evac) return null;
    r.evac = level;
    for (const n of NEIGHBORS[id]) this.regions[n].crowded = Math.max(this.regions[n].crowded, level);
    const keys = [`region.evac${level}.${id}`];
    if (id === 'kanto' && level === 2) keys.push('life.tokyo_exodus', 'life.shelter');
    if (id === 'kanto' && level === 3) keys.push('life.tokyo_empty', 'life.capital');
    if (level >= 2) keys.push('life.crowd', 'life.traffic');
    return { region: id, level, keys };
  }

  /** 全国の被害の大きさから情勢を進める。新しく起きたものの key を返す */
  advance() {
    const score = this.eaten * 3 + this.collapsed * 2;
    const steps = [[6, 'life.rumor'], [12, 'life.curfew'], [18, 'life.alert_far'], [24, 'life.volunteer'], [30, 'life.school'], [38, 'life.stocks'], [46, 'life.food'], [55, 'life.work'], [65, 'life.fans'], [75, 'life.blackout'], [90, 'life.fuel'], [105, 'life.trains'], [120, 'life.aid'], [140, 'life.worship'], [160, 'space.world'], [200, 'war.foreign']];
    const out = [];
    for (const [at, key] of steps) {
      if (score >= at && !this.situation.has(key)) {
        this.situation.add(key);
        out.push(key);
      }
    }
    return out;
  }
}

/* ── 放送局 ── */
export const STATIONS = [
  { id: 'st_tokyo', name: '関東中央放送', region: 'kanto', x: -62, z: 108 },
  { id: 'st_sapporo', name: '北の大地テレビ', region: 'hokkaido', x: 800, z: -1500 },
  { id: 'st_sendai', name: '杜の都放送', region: 'tohoku', x: 660, z: -790 },
  { id: 'st_nagoya', name: '中部しゃちテレビ', region: 'chubu', x: -915, z: 330 },
  { id: 'st_osaka', name: '浪花テレビ', region: 'kansai', x: -1500, z: 455 },
  { id: 'st_hiroshima', name: '瀬戸内放送局', region: 'chugoku', x: -2105, z: 515 },
  { id: 'st_takamatsu', name: '四国うみテレビ', region: 'shikoku', x: -1830, z: 790 },
  { id: 'st_fukuoka', name: '九州ひかり放送', region: 'kyushu', x: -2720, z: 800 },
  { id: 'st_naha', name: '南風テレビ', region: 'okinawa', x: -2715, z: 2135 }
];
export const FOREIGN_STATIONS = ['ワールド・ニュース・ネットワーク（ロンドン）', 'パシフィック24（ホノルル）', 'アジア衛星放送（シンガポール）'];

/** 今の場所に一番近い残っている局。全滅なら海外局 */
export function pickStation(dead, x, z, foreignIndex = 0) {
  const alive = STATIONS.filter((s) => !dead.has(s.id));
  if (!alive.length) return { id: 'foreign', name: FOREIGN_STATIONS[foreignIndex % FOREIGN_STATIONS.length], foreign: true };
  return alive.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
}

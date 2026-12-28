// セーブと読み込み。サーバーは使わない。
// ・引き継ぎコード: 進み具合を圧縮した文字列。コピーして持っておけば、別の端末でも読み込める
// ・合言葉: 自分で決めた言葉で、この端末の中に残す
const HEAD = 'MUSHI1.';
const SLOTS = 'insectWorldSaveWordsV13';
const ZUKAN = 'insectWorldZukanV1';

const toBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const sum = (text) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
};

export async function encodeSave(data) {
  const packed = typeof CompressionStream === 'function';
  const raw = new TextEncoder().encode(JSON.stringify(data));
  const body = (packed ? 'z' : 'r') + toBase64(packed ? await through(raw, new CompressionStream('deflate-raw')) : raw);
  return `${HEAD}${body}.${sum(body)}`;
}

export async function decodeSave(code) {
  const text = String(code).replace(/\s+/g, '');
  if (!text.startsWith(HEAD)) throw new Error('これは引き継ぎコードではありません');
  const [body, check] = text.slice(HEAD.length).split('.');
  if (!body || sum(body) !== check) throw new Error('コードが途中で切れているか、書き換わっています');
  let bytes = fromBase64(body.slice(1));
  if (body[0] === 'z') bytes = await through(bytes, new DecompressionStream('deflate-raw'));
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function collect(game) {
  const p = game.player;
  const v9 = game.v9;
  const d = v9.director;
  const c = v9.crisis;
  return {
    v: 1,
    at: Date.now(),
    species: p.speciesId,
    gp: Math.round(p.gp),
    level: p.level || 1,
    hp: Math.max(0.05, p.hp / p.maxHp),
    energy: Math.round(p.energy),
    evo: p.evolutionCounts,
    bosses: p.defeatedBosses,
    territories: p.capturedTerritories,
    pos: [Math.round(p.position.x * 10) / 10, Math.round(p.position.z * 10) / 10],
    geo: game.worldManager.geo?.where?.(p.position) || null,
    hour: Math.round(game.gameHour * 100) / 100,
    crisis: { level: c.level, seen: c.seen, lost: [...c.lost], eaten: c.eaten, cars: c.cars, buildings: c.buildings },
    nation: { regions: d.nation.regions, eaten: d.nation.eaten, collapsed: d.nation.collapsed, situation: [...d.nation.situation] },
    counts: d.counts,
    memory: { names: [...d.memory.names], bosses: [...d.memory.bosses], people: d.memory.people.slice(-60) },
    zukan: game.zukan?.records || {},
    firstEat: game.firstEat?.seen || {},
    areas: v9.life.seen || {}
  };
}

export function apply(game, s) {
  if (s?.v !== 1 || !s.species) throw new Error('対応していないセーブです');
  game.startGame(s.species);
  const p = game.player;
  const v9 = game.v9;
  const d = v9.director;
  const c = v9.crisis;
  p.gp = Number(s.gp) || 0;
  p.updateGrowth();
  p.level = s.level || 1;
  p.pendingLevelUps = 0;
  for (const [id, n] of Object.entries(s.evo || {})) for (let i = 0; i < n; i++) p.applyEvolutionUpgrade(id);
  p.hp = p.maxHp * (s.hp || 1);
  p.energy = s.energy ?? p.maxEnergy;
  p.defeatedBosses = s.bosses || [];
  p.capturedTerritories = s.territories || [];
  game.gameHour = s.hour ?? game.gameHour;
  Object.assign(c, { level: s.crisis?.level || 0, seen: s.crisis?.seen || {}, lost: new Set(s.crisis?.lost || []), eaten: s.crisis?.eaten || 0, cars: s.crisis?.cars || 0, buildings: s.crisis?.buildings || 0 });
  c.emergency = c.level >= 4;
  if (s.nation) Object.assign(d.nation, { regions: s.nation.regions, eaten: s.nation.eaten, collapsed: s.nation.collapsed, situation: new Set(s.nation.situation) });
  Object.assign(d.counts, s.counts || {});
  d.memory.names = new Set(s.memory?.names || []);
  d.memory.bosses = new Set(s.memory?.bosses || []);
  d.memory.people = s.memory?.people || [];
  d.memory.save();
  if (game.zukan) {
    for (const [id, level] of Object.entries(s.zukan || {})) game.zukan.records[id] = Math.max(game.zukan.records[id] || 0, level);
    try { localStorage.setItem(ZUKAN, JSON.stringify(game.zukan.records)); } catch { /* 今回のプレイ中だけ */ }
  }
  if (game.firstEat) Object.assign(game.firstEat.seen, s.firstEat || {});
  Object.assign(v9.life.seen ||= {}, s.areas || {});
  if (s.geo && game.worldManager.geo) game.worldManager.geo.travel(s.geo.lat, s.geo.lon);
  else if (s.pos && !game.worldManager.isGeo) {
    p.position.set(s.pos[0], 0, s.pos[1]);
    game.worldManager.primeChunksAt(p.position.x, p.position.z, p.worldScale, p.stageObj.stage);
  }
  game.preyManager?.resetSafeStart?.(6);
  game._lastHudPreyStage = -1;
  game._updateCamera(1);
  game._updateHUD();
}

const slots = () => {
  try { return JSON.parse(localStorage.getItem(SLOTS) || '{}') || {}; } catch { return {}; }
};

export class SavePanel {
  constructor(game) {
    this.game = game;
    const el = document.createElement('div');
    el.id = 'v13-save';
    el.className = 'hidden';
    el.innerHTML = `<div class="sv-box" role="dialog" aria-label="セーブと読み込み">
      <div class="sv-head"><b>セーブと読み込み</b><button type="button" data-sv="close">閉じる</button></div>
      <section class="sv-save">
        <h3>今の進み具合を残す</h3>
        <div class="sv-row"><input class="sv-word-save" maxlength="30" placeholder="合言葉を決める（例: くろあり）" autocomplete="off"><button type="button" data-sv="word-save">合言葉で保存</button></div>
        <div class="sv-row"><button type="button" data-sv="make">引き継ぎコードを作る</button><button type="button" data-sv="copy">コピー</button></div>
        <textarea class="sv-code" readonly rows="4" aria-label="引き継ぎコード"></textarea>
      </section>
      <section>
        <h3>続きから遊ぶ</h3>
        <div class="sv-row"><input class="sv-word-load" maxlength="30" placeholder="合言葉を入れる" autocomplete="off"><button type="button" data-sv="word-load">合言葉で読み込む</button></div>
        <textarea class="sv-paste" rows="3" placeholder="引き継ぎコードを貼り付ける" aria-label="読み込むコード"></textarea>
        <div class="sv-row"><button type="button" data-sv="code-load">コードで読み込む</button></div>
      </section>
      <p class="sv-msg" role="status"></p>
      <p class="sv-note">合言葉はこの端末の中だけで使えます。別の端末に移す時は、引き継ぎコードをコピーしてください。</p>
    </div>`;
    document.body.appendChild(el);
    this.el = el;
    const q = (s) => el.querySelector(s);
    this.ui = { save: q('.sv-save'), code: q('.sv-code'), paste: q('.sv-paste'), wordSave: q('.sv-word-save'), wordLoad: q('.sv-word-load'), msg: q('.sv-msg') };
    el.addEventListener('click', (e) => {
      if (e.target === el) return this.close();
      const act = e.target.closest('[data-sv]')?.dataset.sv;
      if (act) this._act(act).catch((err) => this._say(err.message || '失敗しました', true));
    });
    // 入力中のキーは、ゲームの操作に渡さない
    for (const type of ['keydown', 'keyup']) el.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'keydown' && e.code === 'Escape') this.close();
    });
  }

  get active() {
    return !this.el.classList.contains('hidden');
  }

  open() {
    const playing = this.game.isPlaying && !this.game.isGameOver;
    this.ui.save.classList.toggle('hidden', !playing);
    this.ui.code.value = '';
    this._say('');
    this.game._resetMovementInput?.();
    this.el.classList.remove('hidden');
  }

  close() {
    this.el.classList.add('hidden');
  }

  _say(text, bad = false) {
    this.ui.msg.textContent = text;
    this.ui.msg.classList.toggle('bad', bad);
  }

  async _act(act) {
    const ui = this.ui;
    if (act === 'close') return this.close();
    if (act === 'make') {
      ui.code.value = await encodeSave(collect(this.game));
      return this._say(`コードができました（${ui.code.value.length}文字）。コピーして、メモなどに貼ってください`);
    }
    if (act === 'copy') {
      if (!ui.code.value) ui.code.value = await encodeSave(collect(this.game));
      try {
        await navigator.clipboard.writeText(ui.code.value);
      } catch {
        ui.code.select();
        if (!document.execCommand('copy')) return this._say('コピーできませんでした。枠の中を長押しして選んでください', true);
      }
      return this._say('コピーしました');
    }
    if (act === 'word-save') {
      const word = ui.wordSave.value.trim();
      if (!word) return this._say('合言葉を入れてください', true);
      const all = slots();
      all[word] = await encodeSave(collect(this.game));
      localStorage.setItem(SLOTS, JSON.stringify(all));
      return this._say(`「${word}」で保存しました`);
    }
    const code = act === 'word-load' ? slots()[ui.wordLoad.value.trim()] : ui.paste.value;
    if (!code) return this._say(act === 'word-load' ? 'その合言葉の記録は、この端末にはありません' : 'コードを貼り付けてください', true);
    const data = await decodeSave(code);
    this.close();
    apply(this.game, data);
    this.game.showEventBanner('セーブした所から再開しました');
    return undefined;
  }
}

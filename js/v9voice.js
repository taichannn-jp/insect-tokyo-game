// V9 追記4・7: 声の欄。読める速さで最大2件だけ小さく出し、全部は履歴で読み返せる。
const MIN_GAP = 2.4; // 次の行が出るまで(秒)
const LIFE = 7; // 1行が残る秒数
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class VoiceFeed {
  constructor() {
    this.queue = [];
    this.shown = [];
    this.history = [];
    this.people = new Map();
    this.time = 0;
    this.nextAt = 0;
    this.open = false;
    this.tab = 'log';
    const box = (this.box = document.createElement('div'));
    box.id = 'voice-feed';
    const btn = (this.btn = document.createElement('button'));
    btn.id = 'voice-log-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', '声の記録');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/></svg>';
    const panel = (this.panel = document.createElement('div'));
    panel.id = 'voice-panel';
    panel.className = 'hidden';
    document.body.append(box, btn, panel);
    btn.addEventListener('click', () => this.toggle());
    panel.addEventListener('click', (e) => {
      const t = e.target.closest('[data-vtab]')?.dataset.vtab;
      if (t) {
        this.tab = t;
        this.render();
      } else if (e.target.closest('[data-vclose]')) this.toggle(false);
    });
  }

  /** who: 話し手 / pri: 2=自分への反応・放送(割り込む) 1=会話 */
  push(who, text, pri = 1) {
    if (!text || this.history[0]?.text === text) return;
    const line = { who, text, pri };
    this.history.unshift(line);
    if (this.history.length > 80) this.history.pop();
    if (pri >= 2) this.queue.unshift(line);
    else this.queue.push(line);
    // 溜まった雑談は捨てる(履歴には残る)
    while (this.queue.length > 4) this.queue.pop();
  }

  /** 場所が変わった時、表示中と待ちの声を消す(履歴には残る) */
  hush() {
    this.queue = [];
    this.shown = [];
    this.box.innerHTML = '';
  }

  meet(p) {
    if (p) this.people.set(p.id, p);
  }

  update(dt) {
    this.time += dt;
    let dirty = false;
    if (this.queue.length && this.time >= this.nextAt) {
      this.shown.push({ ...this.queue.shift(), until: this.time + LIFE });
      this.nextAt = this.time + MIN_GAP;
      while (this.shown.length > 2) this.shown.shift();
      dirty = true;
    }
    const n = this.shown.length;
    this.shown = this.shown.filter((l) => l.until > this.time);
    if (dirty || n !== this.shown.length) {
      this.box.innerHTML = this.shown.map((l) => `<p class="v${l.pri}">${l.who ? `<b>${esc(l.who)}</b>` : ''}${esc(l.text)}</p>`).join('');
    }
  }

  toggle(force) {
    this.open = force ?? !this.open;
    this.panel.classList.toggle('hidden', !this.open);
    if (this.open) this.render();
  }

  render() {
    const body = this.tab === 'log'
      ? this.history.map((l) => `<p>${l.who ? `<b>${esc(l.who)}</b>` : ''}${esc(l.text)}</p>`).join('') || '<p>まだ何も聞こえていない。</p>'
      : [...this.people.values()].map((p) => `<article><h4>${esc(p.name)}<small>${p.age}歳・${esc(p.job)}・${esc(p.town)}</small></h4><p>${esc(p.story)}</p><p class="now">${p.dead ? '……もう、この町にはいない。' : `いま: ${esc(p.doing || '歩いている')}`}${p.friend ? `／${esc(p.relation)}: ${esc(p.friend.name)}` : ''}</p></article>`).join('') || '<p>まだ誰にも会っていない。</p>';
    this.panel.innerHTML = `<div class="vp-head"><button type="button" data-vtab="log" class="${this.tab === 'log' ? 'on' : ''}">聞こえた声</button><button type="button" data-vtab="people" class="${this.tab === 'people' ? 'on' : ''}">出会った人 ${this.people.size}</button><button type="button" data-vclose>閉じる</button></div><div class="vp-body">${body}</div>`;
  }

  reset() {
    this.queue = [];
    this.shown = [];
    this.history = [];
    this.people.clear();
    this.box.innerHTML = '';
    this.toggle(false);
  }
}

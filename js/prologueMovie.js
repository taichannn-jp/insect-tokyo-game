// js/prologueMovie.js
// プロローグムービー（動画生成クリップ編集版、約29秒）。
// 構成: 日常の東京（上野公園の朝、人々、スカイツリー）
//   → 暗転・点滅で視点が昆虫スケールへ落ちる
//   → 草むらでアリが捕食し、巨大化の予感
//   → 暗転 → 夕方の商店街に巨大カブトムシ、逃げる人々、駆除隊到着
//   → タイトル → 種選択。
// 映像は動画生成モデルで生成した3クリップを暗転つなぎで編集したもの
// （assets/prologue.mp4 / js/prologueVideoData1-5.js、生成プロンプトはBUILD_LOG）。
// UIはHUD再設計と同じ標本ラベル／フィールドノートの質感
// （墨色の黒帯・骨色の文字・細い罫・明朝の字幕）に合わせる。
// スキップ: Space / Esc / Enter / タップ・クリック / スキップボタン。
// 一度見たら localStorage に記録し、次回からは自動再生せず
// 種選択画面の「プロローグを見る」ボタンから再生できる。

export const PROLOGUE_SEEN_KEY = 'insectWorldPrologueSeenV1';

export function hasSeenPrologue() {
  try {
    return window.localStorage.getItem(PROLOGUE_SEEN_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function markPrologueSeen() {
  try {
    window.localStorage.setItem(PROLOGUE_SEEN_KEY, '1');
  } catch (_) {
    /* プライベートモード等では記録できなくても再生自体は成立させる */
  }
}

// 字幕キュー（秒）。映像の暗転位置（約9.4秒・約18.8秒）に合わせている。
export const PROLOGUE_CUES = [
  { at: 0.0, label: '記録 No.001 ― 東京', subtitle: '東京。千四百万人が暮らす、いつもの朝。' },
  { at: 4.6, label: '記録 No.001 ― 東京', subtitle: 'だが足もとの草むらでは、別の時間が流れている。' },
  { at: 9.8, label: '体長 8 mm', subtitle: '食うか、食われるか。この小ささに、逃げ場はない。' },
  { at: 14.4, label: '捕食 ― 成長', subtitle: '食べれば、大きくなる。大きくなるほど、食べられるものが増える。' },
  { at: 19.2, label: '記録 No.002 ― 目撃情報', subtitle: 'やがてその姿は、人の目に触れる。通報。警戒。そして――' },
  { at: 23.8, label: '', subtitle: '駆除隊が来る。逃げ延びて、東京を食べ尽くせ。', title: '昆虫ワールド' }
];

export class PrologueMovie {
  /**
   * @param {object} deps { onFinish }（旧カメラワーク版と呼び出し互換のため
   *   scene/camera 等が渡されても無視する）
   */
  constructor({ onFinish } = {}) {
    this.onFinish = onFinish;
    this.active = false;
    this.video = null;
    this._blobUrl = null;
    this._cueIndex = -1;

    this.el = document.getElementById('prologue-movie');
    this.labelEl = document.getElementById('prologue-label');
    this.subtitleEl = document.getElementById('prologue-subtitle');
    this.titleEl = document.getElementById('prologue-title');
    this.progressEl = document.getElementById('prologue-progress-fill');

    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (['Space', 'Escape', 'Enter'].includes(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        this.finish(true);
      }
    };
    this._onPointerDown = (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.finish(true);
    };
  }

  async _loadVideoUrl() {
    // 6MB級のbase64を初期ロードに含めないよう、再生時にだけ読み込む。
    // push-filesのサイズ上限（413）回避のため5チャンクに分割保持している。
    const parts = await Promise.all([
      import('./prologueVideoData1.js'),
      import('./prologueVideoData2.js'),
      import('./prologueVideoData3.js'),
      import('./prologueVideoData4.js'),
      import('./prologueVideoData5.js')
    ]);
    const PROLOGUE_VIDEO_BASE64 = parts
      .map((m, i) => m[`PROLOGUE_VIDEO_BASE64_PART${i + 1}`])
      .join('');
    const bin = atob(PROLOGUE_VIDEO_BASE64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'video/mp4' });
    this._blobUrl = URL.createObjectURL(blob);
    return this._blobUrl;
  }

  async start() {
    if (this.active) return;
    this.active = true;
    this._cueIndex = -1;
    document.getElementById('selection-screen')?.classList.add('hidden');
    document.getElementById('hud-overlay')?.classList.add('hidden');
    this.el?.classList.remove('hidden');
    this._applyCue(0);
    window.addEventListener('keydown', this._onKeyDown, true);
    this.el?.addEventListener('pointerdown', this._onPointerDown);

    try {
      const url = await this._loadVideoUrl();
      if (!this.active) return; // 読み込み中にスキップされた
      const video = document.createElement('video');
      video.className = 'prologue-video';
      video.src = url;
      video.playsInline = true;
      video.preload = 'auto';
      // 本体の描画ループがまだ無くても字幕と進捗が進むようにする
      video.addEventListener('timeupdate', () => this.update());
      video.addEventListener('ended', () => this.finish(false));
      video.addEventListener('error', () => this.finish(false));
      this.el?.prepend(video);
      this.video = video;
      try {
        await video.play();
      } catch (_) {
        // 初回訪問はユーザー操作前で音声付き自動再生が止められるため、
        // ミュートで再生する（リプレイ時はボタン操作後なので音が出る）
        video.muted = true;
        await video.play();
      }
    } catch (_) {
      // 映像が読めない環境では種選択へ進める（ゲーム開始を塞がない）
      this.finish(false);
    }
  }

  finish(skipped = false, notify = true) {
    if (!this.active) return;
    this.active = false;
    markPrologueSeen();
    window.removeEventListener('keydown', this._onKeyDown, true);
    this.el?.removeEventListener('pointerdown', this._onPointerDown);
    if (this.video) {
      this.video.pause();
      this.video.remove();
      this.video = null;
    }
    if (this._blobUrl) {
      const url = this._blobUrl;
      this._blobUrl = null;
      // 要素除去直後のrevokeは読み込み失敗として観測されるため少し遅らせる
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    this.el?.classList.add('hidden');
    if (notify && this.onFinish) this.onFinish(skipped);
  }

  _applyCue(index) {
    this._cueIndex = index;
    const cue = PROLOGUE_CUES[index];
    if (!cue) return;
    if (this.labelEl) this.labelEl.textContent = cue.label || '';
    if (this.subtitleEl) {
      this.subtitleEl.textContent = cue.subtitle || '';
      this.subtitleEl.classList.remove('prologue-fade');
      void this.subtitleEl.offsetWidth;
      this.subtitleEl.classList.add('prologue-fade');
    }
    if (this.titleEl) {
      this.titleEl.textContent = cue.title || '';
      this.titleEl.classList.toggle('hidden', !cue.title);
    }
  }

  /** メインループから毎フレーム呼ぶ。字幕と進捗を映像時刻に同期する。 */
  update() {
    if (!this.active || !this.video) return;
    const t = this.video.currentTime || 0;
    const dur = this.video.duration || 0;
    if (this.progressEl && dur > 0) {
      this.progressEl.style.width = `${Math.min(100, (t / dur) * 100)}%`;
    }
    let idx = 0;
    for (let i = 0; i < PROLOGUE_CUES.length; i++) {
      if (t >= PROLOGUE_CUES[i].at) idx = i;
    }
    if (idx !== this._cueIndex) this._applyCue(idx);
  }
}

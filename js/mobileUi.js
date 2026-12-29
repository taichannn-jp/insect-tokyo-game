// js/mobileUi.js
// スマホ専用HUD・バーチャルスティック・単色線画円形アクションボタン・3パターン指使い制御・設定/ステータス画面

import * as THREE from 'three';
import { EVOLUTION_UPGRADES, INSECT_SPECIES, MOVEMENT_MODES, NAMED_DISTRICT_BOSSES, PREY_UNLOCK_LIST, SURVIVAL_CONFIG, formatBodyLength } from './constants.js';

// 単色線画SVGアイコン定義（絵文字・イラスト調禁止、stroke="currentColor" 単色ラインのみ）
const LINE_ICONS = {
  // 固有能力（種別ごと）
  dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h11"/><path d="M11 7l5 5-5 5"/><path d="M4 7h5"/><path d="M4 17h7"/></svg>',
  venom_sting: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M9 12l3 9 3-9"/><circle cx="12" cy="6" r="2.2"/></svg>',
  mandible_slash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 19c1-7 5-12 12-14"/><path d="M18 5c-2 6-5 10-12 14"/><path d="M8 8l8 8"/></svg>',
  swarm_rush: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h10l-3-3"/><path d="M4 12h15l-3-3"/><path d="M4 16h12l-3 3"/></svg>',
  leaf_cleave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 5c-7 0-12 4-14 14 10-2 14-7 14-14z"/><path d="M5 19l9-9"/></svg>',
  parasite_sting: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l3 5-3 13-3-13 3-5z"/><path d="M5 9c2-2 5-2 7 0 2-2 5-2 7 0"/></svg>',
  horn_charge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18c0-6 2-10 5-14 3 4 5 8 5 14"/><path d="M9 6l-3-3"/><path d="M15 6l3-3"/></svg>',
  scythe_slash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19C6 10 11 5 20 4"/><path d="M11 13l7 6"/></svg>',
  aerial_hover: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12c-3-5-8-6-9-2 1 3 5 4 9 2z"/><path d="M12 12c3-5 8-6 9-2-1 3-5 4-9 2z"/><path d="M12 8v12"/></svg>',
  web_trap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/></svg>',
  // 共通アクションアイコン
  pounce: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14l5-5 5 5"/><path d="M7 19l5-5 5 5"/></svg>',
  pace_normal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M5 12h3M16 12h3"/></svg>',
  pace_sneak: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16c4-3 12-3 16 0"/><path d="M7 11c3-2 7-2 10 0"/></svg>',
  pace_sprint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17l5-5-5-5"/><path d="M13 17l5-5-5-5"/></svg>',
  context_cruise: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16"/><path d="M6 10l6-6 6 6"/></svg>',
  context_drag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="11" width="12" height="7" rx="1"/><path d="M12 4v7M9 7l3-3 3 3"/></svg>',
  context_rest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 16c2-5 12-5 14 0"/><path d="M12 6v4"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  radar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 12l4-4"/><circle cx="12" cy="12" r="1.5"/></svg>',
  // V6 進化アップグレード用単色線画SVG
  evo_range: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/></svg>',
  evo_bite: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17c2-6 6-10 14-12"/><path d="M19 5c-2 7-6 10-14 12"/></svg>',
  evo_speed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h12"/><path d="M12 7l5 5-5 5"/><path d="M4 7h6"/><path d="M4 17h8"/></svg>',
  evo_jump: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15l5-6 5 6"/><path d="M7 20l5-6 5 6"/></svg>',
  evo_aura: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12,3 15,9 21,9 16,13 18,20 12,16 6,20 8,13 3,9 9,9"/></svg>',
  evo_growth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M7 10l5-5 5 5"/></svg>',
  evo_hp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  evo_ability: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/></svg>',
  evo_stealth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/></svg>'
};

export function getEvolutionSvgIcon(iconType) {
  return LINE_ICONS[`evo_${iconType}`] || LINE_ICONS.evo_growth;
}

export const TOUCH_PATTERNS = {
  pattern_a: {
    id: 'pattern_a',
    name: 'パターンA：固定スティック＋右半面視点',
    desc: '左下に固定円スティック、右半面の空き領域ドラッグで視点操作、右下弧にアクション円ボタンを配置。横持ちの標準配置。'
  },
  pattern_b: {
    id: 'pattern_b',
    name: 'パターンB：フローティングスティック＋追従強化',
    desc: '左半面の触れた位置にスティックが出現し離すと消灯。視界を最大限に広げつつ、自動視点追従を強めた片手親指寄り配置。'
  },
  pattern_c: {
    id: 'pattern_c',
    name: 'パターンC：右下視点パッド優先＋ボタン上寄せ',
    desc: '右下に広い視点操作専用スペースを確保し、アクション円ボタンを右中央寄りに配置。激しい視点操作や飛行時の誤操作を防止。'
  }
};

export class MobileUIController {
  constructor(game) {
    this.game = game;
    this.pattern = this._loadPref('insectWorldTouchPatternV5', 'pattern_a');
    this.camSensitivity = Number(this._loadPref('insectWorldCamSensV5', '1.0')) || 1.0;
    this.autoCenter = this._loadPref('insectWorldAutoCenterV5', '1') !== '0';
    this.showRadar = this._loadPref('insectWorldMobRadarV5', '0') === '1';

    this.joyActive = false;
    this.joyPointerId = null;
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyVecX = 0;
    this.joyVecY = 0;

    this.camPointerId = null;
    this.camLastX = 0;
    this.camLastY = 0;

    this._lastPreyStage = -1;
    this._bindDom();
    this.syncModeClass();
  }

  _loadPref(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v !== null ? v : fallback;
    } catch {
      return fallback;
    }
  }

  _savePref(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // ignore storage quota errors
    }
  }

  isMobileViewport() {
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return window.innerWidth <= 940 || window.innerHeight <= 520 || coarse;
  }

  syncModeClass() {
    const mobile = this.isMobileViewport();
    const landscape = window.innerWidth > window.innerHeight;
    document.body.classList.toggle('is-mobile-ui', mobile);
    document.body.classList.toggle('is-mobile-landscape', mobile && landscape);
    document.body.classList.toggle('is-mobile-portrait', mobile && !landscape);

    const hudEl = document.getElementById('mobile-hud');
    if (hudEl) {
      hudEl.dataset.pattern = this.pattern;
      hudEl.classList.toggle('radar-open', this.showRadar);
    }

    // パターンBはフローティングのため非操作時に非表示
    const stickBase = document.getElementById('mob-joystick-base');
    if (stickBase && !this.joyActive) {
      stickBase.classList.toggle('floating-idle', this.pattern === 'pattern_b');
    }

    // ミニマップ（共通Canvas）の配置先をモバイルレーダー/デスクトップ枠で切り替え
    this._relocateMinimapCanvas(mobile);
  }

  _relocateMinimapCanvas(isMobile) {
    const canvas = document.getElementById('minimap-canvas');
    const desktopWrap = document.querySelector('.minimap-wrap');
    const mobSlot = document.getElementById('mob-radar-slot');
    if (!canvas || !desktopWrap || !mobSlot) return;
    if (isMobile) {
      if (canvas.parentElement !== mobSlot) {
        mobSlot.appendChild(canvas);
      }
    } else if (canvas.parentElement !== desktopWrap) {
      desktopWrap.appendChild(canvas);
    }
  }

  _bindDom() {
    // リサイズ・画面回転に即応
    window.addEventListener('resize', () => this.syncModeClass());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.syncModeClass(), 80);
    });

    // 1. 左親指バーチャルスティック
    const joyZone = document.getElementById('mob-joystick-zone');
    const joyBase = document.getElementById('mob-joystick-base');
    const joyKnob = document.getElementById('mob-joystick-knob');
    const maxKnobRadius = 40;
    const effectiveInputRadius = 32;
    const deadzonePx = 3.5;

    const resetStick = () => {
      this.joyActive = false;
      this.joyPointerId = null;
      this.joyVecX = 0;
      this.joyVecY = 0;
      this.game.setTouchMoveVector?.(0, 0);
      if (joyKnob) joyKnob.style.transform = 'translate(-50%, -50%)';
      if (joyBase) {
        joyBase.classList.remove('active');
        if (this.pattern === 'pattern_b') {
          joyBase.classList.add('floating-idle');
        } else {
          joyBase.style.left = '';
          joyBase.style.top = '';
        }
      }
    };

    const updateStickFromPoint = (clientX, clientY) => {
      const dx = clientX - this.joyOriginX;
      const dy = clientY - this.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const knobClamped = Math.min(maxKnobRadius, dist);
      let nx = 0;
      let ny = 0;
      if (dist > deadzonePx) {
        const rawNorm = Math.min(1, (dist - deadzonePx) / Math.max(1, effectiveInputRadius - deadzonePx));
        const mag = Math.pow(rawNorm, 0.78);
        nx = (dx / dist) * mag;
        ny = (dy / dist) * mag;
      }
      this.joyVecX = nx;
      this.joyVecY = ny;
      // 前進(+forward)は画面上方向(dy < 0)なので -ny
      this.game.setTouchMoveVector?.(nx, -ny);
      if (joyKnob) {
        const kx = (dist > 0.1 ? (dx / dist) * knobClamped : 0);
        const ky = (dist > 0.1 ? (dy / dist) * knobClamped : 0);
        joyKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
      }
    };

    if (joyZone && joyBase) {
      joyZone.addEventListener('pointerdown', (e) => {
        if (!this.game.isPlaying || this.game.isGameOver) return;
        e.preventDefault();
        joyZone.setPointerCapture?.(e.pointerId);
        this.joyActive = true;
        this.joyPointerId = e.pointerId;
        if (this.pattern === 'pattern_b') {
          const rect = joyZone.getBoundingClientRect();
          const lx = THREE.MathUtils.clamp(e.clientX - rect.left, 56, rect.width - 56);
          const ly = THREE.MathUtils.clamp(e.clientY - rect.top, 56, rect.height - 56);
          joyBase.style.left = `${lx}px`;
          joyBase.style.top = `${ly}px`;
          joyBase.classList.remove('floating-idle');
          this.joyOriginX = rect.left + lx;
          this.joyOriginY = rect.top + ly;
        } else {
          const baseRect = joyBase.getBoundingClientRect();
          this.joyOriginX = baseRect.left + baseRect.width * 0.5;
          this.joyOriginY = baseRect.top + baseRect.height * 0.5;
        }
        joyBase.classList.add('active');
        updateStickFromPoint(e.clientX, e.clientY);
      });

      joyZone.addEventListener('pointermove', (e) => {
        if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        updateStickFromPoint(e.clientX, e.clientY);
      });

      const endStick = (e) => {
        if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        resetStick();
      };
      joyZone.addEventListener('pointerup', endStick);
      joyZone.addEventListener('pointercancel', endStick);
    }

    // 2. 右親指カメラ視点ドラッグ領域
    const camZone = document.getElementById('mob-camera-zone');
    if (camZone) {
      camZone.addEventListener('pointerdown', (e) => {
        if (!this.game.isPlaying || this.game.isGameOver) return;
        if (e.target.closest('button')) return;
        e.preventDefault();
        camZone.setPointerCapture?.(e.pointerId);
        this.camPointerId = e.pointerId;
        this.camLastX = e.clientX;
        this.camLastY = e.clientY;
        this.game.isPointerDragging = true;
      });

      camZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.camPointerId) return;
        e.preventDefault();
        const dx = e.clientX - this.camLastX;
        const dy = e.clientY - this.camLastY;
        this.camLastX = e.clientX;
        this.camLastY = e.clientY;
        const sens = 0.0068 * this.camSensitivity;
        this.game.cameraYaw -= dx * sens;
        this.game.cameraPitch = THREE.MathUtils.clamp(this.game.cameraPitch + dy * (0.0046 * this.camSensitivity), 0.14, 1.15);
      });

      const endCam = (e) => {
        if (e.pointerId !== this.camPointerId) return;
        this.camPointerId = null;
        this.game.isPointerDragging = false;
      };
      camZone.addEventListener('pointerup', endCam);
      camZone.addEventListener('pointercancel', endCam);
    }

    // 3. 右親指 円形アクションボタン（半透明円＋単色線画アイコン）
    const abilityBtn = document.getElementById('mob-btn-ability');
    if (abilityBtn) {
      abilityBtn.addEventListener('pointerdown', (e) => {
        if (!this.game.isPlaying || this.game.isGameOver) return;
        e.preventDefault();
        e.stopPropagation();
        this.game.input.abilityHold = true;
        this.game.player?.activateAbility(
          this.game.preyManager,
          (msg, stageUp) => this.game.showEventBanner(msg, stageUp),
          this.game.soundManager,
          this.game.worldManager,
          this.game.juiceManager
        );
      });
      const releaseAb = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.game.input.abilityHold = false;
        this.game.player?.releaseChargeAbility(this.game.soundManager, this.game.juiceManager);
      };
      abilityBtn.addEventListener('pointerup', releaseAb);
      abilityBtn.addEventListener('pointercancel', releaseAb);
    }

    const pounceBtn = document.getElementById('mob-btn-pounce');
    if (pounceBtn) {
      pounceBtn.addEventListener('pointerdown', (e) => {
        if (!this.game.isPlaying || this.game.isGameOver) return;
        e.preventDefault();
        e.stopPropagation();
        if (this.game.player?.canPounce?.()) {
          this.game.player.triggerPounce(this.game.soundManager, (msg) => this.game.showEventBanner(msg));
        }
      });
    }

    const paceBtn = document.getElementById('mob-btn-pace');
    if (paceBtn) {
      paceBtn.addEventListener('pointerdown', (e) => {
        if (!this.game.isPlaying || this.game.isGameOver || !this.game.player) return;
        e.preventDefault();
        e.stopPropagation();
        const order = ['normal', 'sprint', 'sneak'];
        const cur = this.game.player.movementMode || 'normal';
        const next = order[(order.indexOf(cur) + 1) % order.length];
        this.game.player.setMovementMode(next, (msg) => this.game.showEventBanner(msg));
      });
    }

    const ctxBtn = document.getElementById('mob-btn-context');
    if (ctxBtn) {
      ctxBtn.addEventListener('pointerdown', (e) => {
        if (!this.game.isPlaying || this.game.isGameOver || !this.game.player) return;
        e.preventDefault();
        e.stopPropagation();
        const mode = ctxBtn.dataset.ctxMode || 'drag';
        if (mode === 'cruise') {
          this.game.player.toggleHighAltitudeCruise(
            this.game.worldManager,
            (msg) => this.game.showEventBanner(msg),
            this.game.soundManager
          );
        } else if (mode === 'rest') {
          this.game.input.restHold = !this.game.input.restHold;
        } else {
          this.game.player.toggleDragEntity(this.game.preyManager, (msg) => this.game.showEventBanner(msg));
        }
      });
    }

    // 4. 上部円形ボタン（小型レーダー切替・設定/ステータス画面）
    const radarBtn = document.getElementById('mob-radar-btn');
    if (radarBtn) {
      radarBtn.innerHTML = LINE_ICONS.radar;
      radarBtn.addEventListener('click', () => {
        this.showRadar = !this.showRadar;
        this._savePref('insectWorldMobRadarV5', this.showRadar ? '1' : '0');
        this.syncModeClass();
      });
    }

    const settingsBtn = document.getElementById('mob-settings-btn');
    const settingsModal = document.getElementById('mob-settings-modal');
    const settingsClose = document.getElementById('mob-settings-close');
    if (settingsBtn && settingsModal) {
      settingsBtn.innerHTML = LINE_ICONS.settings;
      settingsBtn.addEventListener('click', () => {
        this.openSettingsModal(true);
      });
      settingsClose?.addEventListener('click', () => {
        this.openSettingsModal(false);
      });
    }

    // 設定画面内タブ切替
    document.querySelectorAll('.mob-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tabId = btn.dataset.mobTab;
        document.querySelectorAll('.mob-tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.mob-tab-panel').forEach((p) => {
          p.classList.toggle('active', p.dataset.mobPanel === tabId);
        });
      });
    });

    // 3パターン指使い切替
    document.querySelectorAll('.pattern-option-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.patternId;
        if (TOUCH_PATTERNS[pid]) {
          this.setPattern(pid);
        }
      });
    });

    // 視点感度・追従・レーダー設定
    const sensSlider = document.getElementById('mob-sens-slider');
    if (sensSlider) {
      sensSlider.value = String(this.camSensitivity);
      sensSlider.addEventListener('input', () => {
        this.camSensitivity = Number(sensSlider.value) || 1.0;
        this._savePref('insectWorldCamSensV5', this.camSensitivity);
        const valEl = document.getElementById('mob-sens-value');
        if (valEl) valEl.textContent = `${this.camSensitivity.toFixed(1)}x`;
      });
    }

    const autoCenterChk = document.getElementById('mob-autocenter-toggle');
    if (autoCenterChk) {
      autoCenterChk.checked = this.autoCenter;
      autoCenterChk.addEventListener('change', () => {
        this.autoCenter = autoCenterChk.checked;
        this._savePref('insectWorldAutoCenterV5', this.autoCenter ? '1' : '0');
      });
    }

    const radarChk = document.getElementById('mob-radar-toggle');
    if (radarChk) {
      radarChk.checked = this.showRadar;
      radarChk.addEventListener('change', () => {
        this.showRadar = radarChk.checked;
        this._savePref('insectWorldMobRadarV5', this.showRadar ? '1' : '0');
        this.syncModeClass();
      });
    }

    document.getElementById('mob-reselect-btn')?.addEventListener('click', () => {
      this.game.askReturnToTitle();
    });
  }

  setPattern(patternId) {
    if (!TOUCH_PATTERNS[patternId]) return;
    this.pattern = patternId;
    this._savePref('insectWorldTouchPatternV5', patternId);
    this.syncModeClass();
    this._refreshPatternCards();
  }

  _refreshPatternCards() {
    document.querySelectorAll('.pattern-option-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.patternId === this.pattern);
    });
    const descEl = document.getElementById('mob-pattern-active-desc');
    if (descEl && TOUCH_PATTERNS[this.pattern]) {
      descEl.textContent = TOUCH_PATTERNS[this.pattern].desc;
    }
  }

  openSettingsModal(open) {
    const modal = document.getElementById('mob-settings-modal');
    if (!modal) return;
    modal.classList.toggle('hidden', !open);
    if (open) {
      this._refreshPatternCards();
      this.updateSettingsContent();
    }
  }

  updateForSpecies(speciesId) {
    const spec = INSECT_SPECIES[speciesId] || INSECT_SPECIES.ant;
    const abType = spec.ability?.type || speciesId;
    const abIconEl = document.getElementById('mob-ability-icon');
    if (abIconEl) {
      abIconEl.innerHTML = LINE_ICONS[abType] || LINE_ICONS.dash;
    }
  }

  updateHud(player, game) {
    if (!player || !this.isMobileViewport()) return;

    // 左上極細バーの更新（常時文字・数値パネルを出さない）
    const hpBar = document.getElementById('mob-hp-bar');
    const enBar = document.getElementById('mob-energy-bar');
    const gpBar = document.getElementById('mob-gp-bar');
    const miniTag = document.getElementById('mob-mini-tag');
    const dangerLine = document.getElementById('mob-danger-line');

    if (hpBar) hpBar.style.width = `${Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100))}%`;
    if (enBar) enBar.style.width = `${Math.max(0, Math.min(100, (player.energy / player.maxEnergy) * 100))}%`;

    const st = player.stageObj;
    const gpPct = st.stage < 7 ? ((player.gp - st.minGp) / Math.max(1, st.nextGp - st.minGp)) * 100 : 100;
    if (gpBar) gpBar.style.width = `${Math.max(0, Math.min(100, gpPct))}%`;
    if (miniTag) {
      miniTag.textContent = `${formatBodyLength(player.bodyLength)} · S${st.stage}`;
    }

    if (dangerLine) {
      const soc = game.societyManager?.getHudSnapshot?.()?.wantedScore || 0;
      const alertVal = Math.max(player.alertMeter || 0, soc);
      dangerLine.style.width = `${Math.min(100, alertVal)}%`;
      dangerLine.classList.toggle('visible', alertVal > 12);
      dangerLine.classList.toggle('high', alertVal >= 60);
    }

    // 右下アクションボタン状態（単色線画アイコン＋円周ゲージのみ、文字・PCキーなし）
    const abBtn = document.getElementById('mob-btn-ability');
    const abRing = document.getElementById('mob-ability-ring');
    if (abBtn && abRing) {
      let ratio = 1;
      abBtn.classList.remove('is-active', 'is-cooldown');
      if (!player.canLandEarly?.()) abBtn.classList.remove('can-land');
      if (player.abilityActiveTimer > 0) {
        abBtn.classList.add('is-active');
        abBtn.classList.toggle('can-land', Boolean(player.canLandEarly?.()));
        ratio = Math.min(1, player.abilityActiveTimer / Math.max(0.2, player.spec.ability.duration));
      } else if (player.abilityCooldownTimer > 0) {
        abBtn.classList.add('is-cooldown');
        const cd = player.spec.ability.cooldown * (st.stage >= 7 ? 0.2 : 1);
        ratio = Math.max(0, 1 - player.abilityCooldownTimer / Math.max(0.2, cd));
      }
      const circ = 163.36; // 2 * PI * 26
      abRing.style.strokeDashoffset = String(circ * (1 - ratio));
    }

    const pounceBtn = document.getElementById('mob-btn-pounce');
    if (pounceBtn) {
      if (!pounceBtn.dataset.iconInit) {
        pounceBtn.innerHTML = LINE_ICONS.pounce;
        pounceBtn.dataset.iconInit = '1';
      }
      const canUse = st.stage >= 3 || (player.getEvolutionCount?.('jump_power') || 0) > 0;
      pounceBtn.classList.toggle('hidden', !canUse);
      pounceBtn.classList.toggle('is-cooldown', canUse && player.pounceCooldown > 0);
    }

    const paceBtn = document.getElementById('mob-btn-pace');
    if (paceBtn) {
      const m = player.activeMovementModeId || player.movementMode || 'normal';
      if (paceBtn.dataset.lastMode !== m) {
        paceBtn.dataset.lastMode = m;
        paceBtn.innerHTML = m === 'sneak' ? LINE_ICONS.pace_sneak : m === 'sprint' ? LINE_ICONS.pace_sprint : LINE_ICONS.pace_normal;
      }
      paceBtn.classList.toggle('is-active', m !== 'normal');
    }

    const ctxBtn = document.getElementById('mob-btn-context');
    if (ctxBtn) {
      const canCruise = st.stage >= 2 && (player.spec.hasWings || player.speciesId === 'spider');
      const canRest = player.safeZoneState?.isSafe && (player.hasAnyInjury?.() || player.hp < player.maxHp * 0.9);
      const nearDraggable = Boolean(player.draggingEntity) || Boolean(
        game.preyManager?.entities?.some(
          (e) =>
            e.alive &&
            (e.huntState === 'dead' || (player.spec.categoryGroup === 'ant' && (e.huntState === 'wounded' || e.huntState === 'cornered'))) &&
            Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z) <= Math.max(3.5, player.worldScale * 3.2)
        )
      );
      let nextMode = '';
      if (nearDraggable) nextMode = 'drag';
      else if (canRest) nextMode = 'rest';
      else if (canCruise) nextMode = 'cruise';

      ctxBtn.classList.toggle('hidden', !nextMode);
      if (nextMode && ctxBtn.dataset.ctxMode !== nextMode) {
        ctxBtn.dataset.ctxMode = nextMode;
        ctxBtn.innerHTML =
          nextMode === 'drag' ? LINE_ICONS.context_drag : nextMode === 'rest' ? LINE_ICONS.context_rest : LINE_ICONS.context_cruise;
      }
      ctxBtn.classList.toggle('is-active', Boolean(player.draggingEntity || player.isHighAltitudeCruising || player.isResting));
    }

    // 設定画面が開いている間だけ詳細数値をライブ更新
    const modal = document.getElementById('mob-settings-modal');
    if (modal && !modal.classList.contains('hidden')) {
      this.updateSettingsContent();
    }
  }

  updateSettingsContent() {
    const player = this.game.player;
    if (!player) return;

    const spec = player.spec;
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    set('mob-st-species', spec.name);
    set('mob-st-length', `${formatBodyLength(player.bodyLength)}（Stage ${player.stageObj.stage}: ${player.stageObj.name}）`);
    set('mob-st-gp', player.stageObj.stage < 7 ? `${player.gp} / ${player.stageObj.nextGp} GP` : `${player.gp} GP`);
    set('mob-st-hp', `${Math.ceil(player.hp)} / ${player.maxHp}`);
    set('mob-st-energy', `${Math.ceil(player.energy)} / ${player.maxEnergy}`);
    set('mob-st-alert', `${player.alertStateLabel || '未検知'} (${player.alertMeter || 0}%)`);

    const socSnap = this.game.societyManager?.getHudSnapshot?.();
    set('mob-st-wanted', socSnap ? `${socSnap.wantedScore}%（${socSnap.lastReasonText}）` : '平穏 0%');
    set('mob-st-stealth', player.stealthState?.isStealthed ? `隠蔽中（${player.stealthState.reason}）` : '露出中');

    const zone = this.game.worldManager?.getCurrentZone?.(player.position);
    set('mob-st-zone', zone ? `${zone.name} — ${zone.description || ''}` : '東京');
    const modeCfg = MOVEMENT_MODES[player.activeMovementModeId || 'normal'] || MOVEMENT_MODES.normal;
    set('mob-st-surface', `${modeCfg.name} / ${player.surfaceMaterial?.name || '草むら'} / 足音 ${player.currentNoiseLevel || 0}%`);

    const inj = player.getActiveInjuryList?.() || [];
    set('mob-st-injury', inj.length ? inj.map((i) => i.name).join('・') : '正常');

    const evoListEl = document.getElementById('mob-evolution-list');
    if (evoListEl) {
      const counts = player.evolutionCounts || {};
      const entries = EVOLUTION_UPGRADES.filter((u) => (counts[u.id] || 0) > 0);
      if (entries.length === 0) {
        evoListEl.innerHTML = '<li class="lock"><span>まだ進化を選んでいません</span><span>—</span></li>';
      } else {
        evoListEl.innerHTML = entries
          .map((u) => {
            const c = counts[u.id];
            const totalPct = u.stepPct * c;
            return `<li class="ok"><span>${u.shortLabel} (${c}回)</span><span>+${totalPct}%</span></li>`;
          })
          .join('');
      }
    }

    const v7 = this.game.worldManager?.v7;
    if (evoListEl && v7) {
      evoListEl.insertAdjacentHTML('beforeend', `<li class="ok"><span>発見 ${v7.foundCount()} / ${v7.total}</span><span>屋上 ${v7.state.roofs.size}</span></li>` + (v7.remaining?.() || []).map((p) => `<li><span>未発見: ${p.hint}</span><span>+${p.gp}GP</span></li>`).join(''));
    }

    const bossListEl = document.getElementById('mob-boss-list');
    if (bossListEl) {
      const bosses = player.defeatedBosses || [];
      set('mob-boss-count', `${bosses.length} / ${NAMED_DISTRICT_BOSSES.length} 体`);
      if (bosses.length === 0) {
        bossListEl.innerHTML = '<li class="lock"><span>まだ強敵を倒していません</span><span>—</span></li>';
      } else {
        bossListEl.innerHTML = bosses
          .map((b) => `<li class="ok"><span>${b.name}</span><span>${b.districtName}</span></li>`)
          .join('');
      }
    }

    set('mob-sp-handling', spec.handlingSummary || `${spec.legs}本脚 / ${spec.hasWings ? '翅あり' : '翅なし'}`);
    set('mob-sp-ecology', spec.ecology || '');
    set('mob-sp-ability', `${spec.ability.name}：${spec.ability.description}`);
    set('mob-sp-weakness', spec.weakness || '');

    const preyList = document.getElementById('mob-st-prey-list');
    if (preyList && this._lastPreyStage !== player.stageObj.stage) {
      this._lastPreyStage = player.stageObj.stage;
      preyList.innerHTML = PREY_UNLOCK_LIST.map((item) => {
        const ok = player.stageObj.stage >= item.requiredStage;
        return `<li class="${ok ? 'ok' : 'lock'}"><span>${item.label}</span><span>${ok ? '捕食可' : item.requiredStageName}</span></li>`;
      }).join('');
    }
  }
}

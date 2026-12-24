// js/selectionUI.js
// 昆虫選択画面とプロローグの起動だけを担当する軽量モジュール。three.js に依存させないこと。
// 重い本体（main.js）の読み込みと初期化を待たずに、カード・生態表示・出発ボタンを使えるようにする。

import { INSECT_SPECIES, formatBodyLength } from './constants.js';
import { PrologueMovie } from './prologueMovie.js';

export const selection = {
  speciesId: 'ant',
  filter: 'all',
  startRequested: false,
  onSelect: null, // 本体が起動したら差し込む
  onStart: null
};

export function setStartButtonState(state) {
  const btn = document.getElementById('start-game-btn');
  if (!btn) return;
  btn.dataset.ready = state === 'ready' ? '1' : '0';
  if (state === 'loading') {
    btn.textContent = '読み込み中…押すと準備でき次第出発する';
  } else if (state === 'queued') {
    btn.textContent = '準備でき次第出発する…';
  } else if (state === 'error') {
    btn.textContent = '読み込みに失敗した。タップして再読み込み';
  } else {
    btn.textContent = 'この昆虫でワールドに出発する ▶';
  }
}

let prologue = null;
export function getPrologue() {
  if (!prologue) {
    prologue = new PrologueMovie({
      onFinish: () => {
        document.documentElement.classList.remove('prologue-pending');
        if (!window.insectGame?.isPlaying) {
          document.getElementById('selection-screen')?.classList.remove('hidden');
        }
      }
    });
  }
  return prologue;
}

function renderSpeciesCards() {
  const cardsContainer = document.getElementById('insect-cards');
  if (!cardsContainer) return;
  cardsContainer.innerHTML = '';

  const filtered = Object.values(INSECT_SPECIES).filter((spec) => {
    if (selection.filter === 'ant') return spec.categoryGroup === 'ant';
    if (selection.filter === 'other') return spec.categoryGroup !== 'ant';
    return true;
  });

  filtered.forEach((spec) => {
    const card = document.createElement('div');
    card.className = `insect-card ${spec.id === selection.speciesId ? 'selected' : ''}`;
    card.dataset.species = spec.id;

    const wingLabel = spec.hasWings ? '翅あり' : '翅なし';
    card.innerHTML = `
      <div class="card-header">
        <span class="insect-title">${spec.shortName}</span>
        <span class="insect-badge">${spec.legs}本脚・${wingLabel}</span>
      </div>
      <div class="insect-fullname">${spec.name}</div>
      <div class="insect-ability-box">
        <div class="ability-title">固有能力: ${spec.ability.name}</div>
        <div class="ability-desc">${spec.ability.description}</div>
      </div>
      <div class="insect-dossier-mini">
        <div><span class="mini-k">生態</span> ${spec.ecology || ''}</div>
        <div><span class="mini-k weak">弱点</span> ${spec.weakness || ''}</div>
      </div>
      <div class="insect-meta">
        <span>初期体長: <strong>${formatBodyLength(spec.initialBodyLength)}</strong></span>
        <span>初期HP: <strong>${spec.maxHp}</strong></span>
      </div>
    `;

    card.addEventListener('click', () => {
      selection.speciesId = spec.id;
      document.querySelectorAll('.insect-card').forEach((el) => {
        el.classList.toggle('selected', el.dataset.species === spec.id);
      });
      updateSelectedDetailPanel(spec);
      selection.onSelect?.(spec);
    });

    cardsContainer.appendChild(card);
  });
}

function updateSelectedDetailPanel(spec) {
  const titleEl = document.getElementById('preview-species-name');
  const subEl = document.getElementById('preview-species-sub');
  const ecoEl = document.getElementById('preview-species-ecology');
  const abEl = document.getElementById('preview-species-ability');
  const wkEl = document.getElementById('preview-species-weakness');
  if (titleEl) titleEl.textContent = spec.name;
  if (subEl) {
    subEl.textContent = spec.handlingSummary || `${spec.legs}本脚 / ${spec.hasWings ? '翅あり' : '翅なし'}`;
  }
  if (ecoEl) ecoEl.textContent = spec.ecology || '';
  if (abEl) abEl.textContent = `${spec.ability.name} — ${spec.ability.description}`;
  if (wkEl) wkEl.textContent = spec.weakness || '';
}

let initialized = false;
export function initSelectionUI() {
  if (initialized) return;
  initialized = true;

  document.querySelectorAll('#species-filter-tabs .filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      selection.filter = tab.dataset.filter || 'all';
      document.querySelectorAll('#species-filter-tabs .filter-tab').forEach((t) => {
        t.classList.toggle('active', t === tab);
      });
      renderSpeciesCards();
    });
  });

  renderSpeciesCards();
  updateSelectedDetailPanel(INSECT_SPECIES[selection.speciesId]);

  document.getElementById('start-game-btn')?.addEventListener('click', () => {
    if (selection.onStart) {
      selection.onStart();
    } else if (window.__insectBootStage !== 'error') {
      selection.startRequested = true;
      setStartButtonState('queued');
    }
  });
  document.getElementById('prologue-replay-btn')?.addEventListener('click', () => {
    getPrologue().start();
  });
}

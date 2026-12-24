// 小さい起動口。重い本体の読み込み失敗を画面に出し、無反応のままにしない。
import { initSelectionUI, getPrologue, setStartButtonState } from './selectionUI.js';
import { hasSeenPrologue } from './prologueMovie.js';

window.__insectBootStage = 'loading';

function showBootError(err) {
  window.__insectBootStage = 'error';
  const btn = document.getElementById('start-game-btn');
  if (btn) {
    btn.textContent = '読み込みに失敗した。タップして再読み込み';
    btn.onclick = () => window.location.reload();
  }
  const status = document.getElementById('boot-status');
  if (status) {
    const message = err && err.message ? err.message : String(err || 'unknown error');
    status.textContent = `読み込みで止まった: ${message}`.slice(0, 240);
    status.classList.remove('hidden');
  }
  console.error('[insect boot]', err);
}

window.addEventListener('error', (event) => {
  if (!window.insectGame) showBootError(event.error || event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  if (!window.insectGame) showBootError(event.reason);
});

// 本体より先に選択画面を使えるようにする
initSelectionUI();
setStartButtonState('loading');

const mainModule = import('./main.js');
// 初回は本体を待たずにプロローグを始める（黒画面を出さない。スキップ先の選択画面は操作できる）
if (!hasSeenPrologue()) getPrologue().start();

mainModule
  .then(() => {
    window.__insectBootStage = 'loaded';
  })
  .catch(showBootError);

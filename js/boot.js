// 小さい起動口。重い本体の読み込み失敗を画面に出し、無反応のままにしない。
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

import('./main.js')
  .then(() => {
    window.__insectBootStage = 'loaded';
  })
  .catch(showBootError);

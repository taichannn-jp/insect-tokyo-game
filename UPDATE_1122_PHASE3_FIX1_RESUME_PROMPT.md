# UPDATE_1122 Phase 3 FIX1 レジュームプロンプト（既存テスト完走＋ハーネス実プレイ＋最終報告のみ）

## 最初に読むもの（順番に全部）
1. ~/workspace/insect-game/AGENTS.md
2. ~/workspace/insect-game/GAME_DESIGN_PLAYBOOK.md（特に第10章の進め方と完成判定チェックリスト）
3. ~/workspace/insect-game/UPDATE_1122_SPEC.md の §1〜§6（受け入れ条件の確認用）
4. ~/workspace/insect-game/UPDATE_1122_LOG.md（Phase 3 FIX1 の到達点を必ず読むこと）

## 現在の到達点（回帰修正と Phase QA は完了。やり直さないこと）
- 先行ジョブ（insect-update-1122-p3-fix1）は 20:32 頃の VM 再起動でサイレント死したが、以下が完了している。
  - 回帰2件の修正完了：(a) 地下出口ポータル、(c) 排水溝グレーチング入場
  - Phase 1 QA 5/5 PASSED（`recordings/update_1122/update_1122_phase1_report.json` 19:33、コンソールエラー0）
  - Phase 2 QA 4/4 PASSED（`recordings/update_1122/update_1122_phase2_report.json` 19:52、コンソールエラー0）
  - Phase 3 QA 再実行 PASSED（`recordings/update_1122/update_1122_phase3_report.json` 20:17、コンソールエラー0、全9地域・ランドマーク29件・地下11系統・森林内車両0台・訪問地域6/9・関東→中部/中部→関西横断・北海道雪原・鳴門海流ライド・沖縄珊瑚砂浜・Stage 7 首里城ダメージすべて合格。性能：4800×4400m、全2112チャンク、DrawCalls 114、フレームタイム p50=1400ms / p95=2400ms / p99=2583.2ms / max=2633.3ms）
  - 関西地下進入を阻んでいた歩行者スポーンの重なりも修正済み（`js/prey.js` 通天閣・新世界の歩行者を (-1562, 492) へ移動）
- 残課題：既存テスト全7本の完走（Batch 1: `playtest_qa`、`weakness_fix_qa`、`core_phase1_qa`、`reward_growth_qa` を実行中に中断。録画・メトリクスは 20:30 まで生成済み）＋ game-harness playtest ＋最終報告。

## 今回やること（既存テスト完走＋ハーネス実プレイ＋最終報告のみ。実装のやり直しはしない）
1. 既存テスト（`tests/` の全本）を1本ずつ同期実行し、全緑を確認する。Batch 1 から再開し、途中で止まっていた本があればそこから続ける。
2. ~/workspace/game-harness/playtest.mjs をローカル配信に対して実行し、結果を記録する（console error / pageerror / 失敗リクエスト 0、playing 到達）。
3. 最後に UPDATE_1122_LOG.md に UPDATE_1122 全体（Phase 1・2・3＋FIX1）の最終報告（テスト結果・検証方法・変更ファイル一覧・未検証の点）を記録してから終わること。途中で止まる場合は、完了分と残りをログに残してから止まる。

## 注意
- モデルはラッパーが選ぶ（Argon は 2026-11-28 まで枯渇、Sonnet/Opus は 2026-11-23 14:53 JST まで枯渇中）。ラッパーの切り替えを自分でいじらないこと。
- GitHub へ push しない（公開は Muse が行う）。
- 推測で埋めない。分からない点はログに「未確認」と書いて残す。

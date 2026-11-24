# UPDATE_1122 Phase 3 レジューム2 プロンプト（ミニ日本全土の構築・区切り2以降）

## 最初に読むもの（順番に全部）
1. ~/workspace/insect-game/AGENTS.md
2. ~/workspace/insect-game/GAME_DESIGN_PLAYBOOK.md（特に第10章の進め方と完成判定チェックリスト）
3. ~/workspace/insect-game/UPDATE_1122_SPEC.md の §6（今回の範囲はここだけ）
4. ~/workspace/insect-game/UPDATE_1122_LOG.md（Phase 1・Phase 2 の到達点＋Phase 3 設計・着手前監査メモ＋区切り1の記録を必ず読むこと）
5. ~/workspace/insect-game/UPDATE_1122_PHASE3_PROMPT.md（Phase 3 の元の仕様・受け入れ条件）

## 現在の到達点（先行ジョブの成果。やり直さないこと）
- 先行ジョブ（insect-update-1122-p3-r3）は 15:43 頃にサイレント死したが、**区切り1が完了**している。まず以下を確認してから続きを始めること。
  - `js/constants.js`：全9地域定義の監査＋全9地域の地下空間11系統を統合済み（15:41）
  - `js/world.js`：`getJapanRegionAt` / `getNearestJapanLandmark` を実装済み（15:42）
  - `UPDATE_1122_LOG.md`：[15:40] に区切り1の記録あり
- 残課題：区切り2以降の実装（地域地形・ランドマーク配置・地域生態・移動手段・性能計測）＋QA＋最終報告。テスト・録画・QA メトリクスはまだない。

## 今回やること
- 上記の到達点を検証し（定義と関数が仕様通りか、既存テストが通るか）、そこから Phase 3 の残りを §6 通りに実装する。
- 進め方は元の Phase 3 プロンプト通り：小さく区切り、各区切りでテスト＋実プレイ確認。変更は1件ずつ UPDATE_1122_LOG.md へ即記録する。既存テストは全て通し続ける（1本ずつ同期実行、並行実行禁止）。
- QA は実プレイ操作で行う（内部 API 直叩きの合格は証拠にしない）。受け入れ録画：各地域への実移動（最低3地域）＋ランドマーク目視（最低5つ）＋ミニマップ全土表示。録画とスクショを recordings/update_1122/ に置く。
- 最終受け入れとして ~/workspace/game-harness/playtest.mjs をローカル配信に対して実行し、結果を記録する（console error / pageerror / 失敗リクエスト 0、playing 到達）。
- コンソールエラー0 を確認する。数値報告：ワールド寸法、チャンク数、DrawCalls、フレームタイム分布（p50/p95/p99、最悪フレーム、getStreamingStats() から取得。ゲーム内 FPS 表示は証拠にしない）。
- 最後に UPDATE_1122_LOG.md に Phase 3 最終報告（テスト結果・検証方法・変更ファイル一覧・未検証の点）を記録してから終わること。途中で止まる場合は、完了分と残りをログに残してから止まる。

## 注意
- モデルはラッパーが選ぶ（Argon は 2026-11-28 まで枯渇、Sonnet/Opus は 2026-11-23 14:53 JST まで枯渇中）。ラッパーの切り替えを自分でいじらないこと。
- GitHub へ push しない（公開は Muse が行う）。
- 推測で埋めない。分からない点はログに「未確認」と書いて残す。

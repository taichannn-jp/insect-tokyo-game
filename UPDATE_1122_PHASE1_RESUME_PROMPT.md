# UPDATE_1122 Phase 1 レジュームプロンプト（QA完走＋最終報告）

## 最初に読むもの（順番に全部）
1. ~/workspace/insect-game/AGENTS.md
2. ~/workspace/insect-game/GAME_DESIGN_PLAYBOOK.md（特に第10章）
3. ~/workspace/insect-game/UPDATE_1122_SPEC.md の §1〜§4（Phase 1 の範囲）
4. ~/workspace/insect-game/UPDATE_1122_LOG.md（先行ジョブの到達点。区切り1・区切り2・微修正・フレーム時間計測改善まで完了済み）

## 状況
- 先行ジョブ（insect-update-1122-p1）は 2026-11-22 11:24 頃の VM 再起動でサイレント死した。実装自体はほぼ完了している。残っているのは Phase 1 受け入れ QA の完走と最終報告だけ。
- **実装をやり直さない**。UPDATE_1122_LOG.md を監査し、不足があれば最小限の補完だけする。

## やること
1. 現行ビルドで Phase 1 QA スクリプト `tests/update_1122_phase1_qa.mjs` を完走させる。受け入れ項目 (a) 地下の出入りと壁衝突で排出されない (b) ビル真下の地下で強制浮上しない (c) 排水溝から地下ネットワークへ入れる (d) 森に車両が存在しない (e) 森で仕様距離から人間に検知されない。実プレイ操作での確認を必須とし、録画・スクショを `recordings/update_1122/` に置く。
2. 既存テスト（tests/ の全本）を1本ずつ同期実行し、全緑を確認する。失敗があれば修正して再実行する。
3. 最終受け入れとして ~/workspace/game-harness/playtest.mjs をローカル配信に対して実行し、結果を記録する（console error / pageerror / 失敗リクエスト 0、playing 到達）。
4. コンソールエラー0を確認し、DrawCalls とフレームタイム分布（p50/p95/p99・最悪フレーム、getStreamingStats() から取得）を数字で報告する（ゲーム内 FPS 表示は証拠にしない）。
5. 結果を UPDATE_1122_LOG.md に最終報告として書き、完了したら `[agy-run]` の完了行を残す。未検証の点は正直に「未検証」と書く。

## 禁止・注意
- GitHub へ push しない（公開は Muse が行う）。
- §5（ゲーム性刷新）と §6（ミニ日本全土）は今回実装しない。
- テストは1本ずつ同期実行する（並行実行禁止）。
